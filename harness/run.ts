import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  callGeminiSingleTurn,
  DEFAULT_MAX_OUTPUT_TOKENS,
  parseGeminiFilesJson,
  THINKING_LEVELS,
  type ThinkingLevelName,
} from "./gemini.ts";
import { buildTaskPrompt } from "./prompt.ts";
import { runTaskInSandbox } from "./sandbox.ts";
import { computeSpread, round2 } from "./stats.ts";
import type {
  Condition,
  RunAggregate,
  RunRecord,
  SummaryReport,
  TaskSpec,
} from "./types.ts";

interface CliOptions {
  mode: "live" | "replay";
  runs: number;
  model: string;
  temperature: number;
  maxOutputTokens: number;
  thinkingLevel: ThinkingLevelName | null;
  delayMs: number;
  maxCalls: number;
  resume: boolean;
  help: boolean;
  taskFilter: Set<string> | null;
}

function printHelp(): void {
  console.log(`
Usage: tsx harness/run.ts [options]

Options:
  --mode <replay|live>   Execution mode (default: replay)
  --runs <number>        Number of independent runs per condition (default: 5)
  --model <id>           Gemini model ID (default: env GEMINI_MODEL or gemini-3.8-flash)
  --temperature <num>    Sampling temperature (default: 0.2)
  --max-output-tokens <n>
                         Output token cap incl. thinking tokens (default: env GEMINI_MAX_OUTPUT_TOKENS or ${DEFAULT_MAX_OUTPUT_TOKENS})
  --thinking-level <lvl> ${THINKING_LEVELS.join(" | ")} | default
                         Fixed thinking level for both conditions (default: env GEMINI_THINKING_LEVEL or model default)
  --delay-ms <ms>        Delay between live API calls in ms (default: 1200)
  --max-calls <number>   Hard safety cap on live API calls (default: 120)
  --tasks <ids|all>      Comma-separated task IDs, e.g. task-01,task-04 (default: all)
  --resume               In live mode, skip tasks that already have valid JSON logs in results/runs/
  -h, --help             Show this help message
`);
}

function parseArgs(argv: string[]): CliOptions {
  let mode: "live" | "replay" = "replay";
  let runs = 5;
  let model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  let temperature = 0.2;
  let maxOutputTokens = parsePositiveInt(
    process.env.GEMINI_MAX_OUTPUT_TOKENS,
    DEFAULT_MAX_OUTPUT_TOKENS
  );
  let thinkingLevel = parseThinkingLevel(process.env.GEMINI_THINKING_LEVEL);
  let delayMs = 1200;
  let maxCalls = 120;
  let resume = false;
  let help = false;
  let taskFilter: Set<string> | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--resume") {
      resume = true;
    } else if (arg === "--mode" && (next === "live" || next === "replay")) {
      mode = next;
      i++;
    } else if (arg === "--runs" && next) {
      runs = Math.max(1, Number.parseInt(next, 10));
      i++;
    } else if (arg === "--model" && next) {
      model = next;
      i++;
    } else if (arg === "--temperature" && next) {
      temperature = Number.parseFloat(next);
      i++;
    } else if (arg === "--max-output-tokens" && next) {
      maxOutputTokens = parsePositiveInt(next, DEFAULT_MAX_OUTPUT_TOKENS);
      i++;
    } else if (arg === "--thinking-level" && next) {
      thinkingLevel = parseThinkingLevel(next);
      i++;
    } else if (arg === "--delay-ms" && next) {
      delayMs = Math.max(0, Number.parseInt(next, 10));
      i++;
    } else if (arg === "--max-calls" && next) {
      maxCalls = Math.max(1, Number.parseInt(next, 10));
      i++;
    } else if (arg === "--tasks" && next && next !== "all") {
      taskFilter = new Set(next.split(",").map((s) => s.trim()).filter(Boolean));
      i++;
    }
  }

  return {
    mode,
    runs,
    model,
    temperature,
    maxOutputTokens,
    thinkingLevel,
    delayMs,
    maxCalls,
    resume,
    help,
    taskFilter,
  };
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const n = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseThinkingLevel(raw: string | undefined): ThinkingLevelName | null {
  const v = raw?.trim().toUpperCase();
  if (!v || v === "DEFAULT") return null;
  if ((THINKING_LEVELS as readonly string[]).includes(v)) {
    return v as ThinkingLevelName;
  }
  throw new Error(
    `Invalid thinking level "${raw}". Use one of: ${THINKING_LEVELS.join(", ")}, default.`
  );
}

function loadDotEnvIfPresent(rootDir: string): void {
  const envPath = join(rootDir, ".env");
  if (!existsSync(envPath)) return;
  const lines = readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function isTruncated(rec: RunRecord): boolean {
  return rec.finishReason === "MAX_TOKENS";
}

function summarizeConditionRuns(
  records: RunRecord[],
  condition: Condition,
  tasksCount: number
): RunAggregate[] {
  const byRun = new Map<number, RunRecord[]>();
  for (const rec of records) {
    if (rec.condition !== condition) continue;
    const list = byRun.get(rec.runIndex) ?? [];
    list.push(rec);
    byRun.set(rec.runIndex, list);
  }

  const runIndices = [...byRun.keys()].sort((a, b) => a - b);
  return runIndices.map((runIndex) => {
    const items = byRun.get(runIndex)!;
    const passedTasks = items.filter((r) => r.testResult.passed).length;
    const totalInputTokens = items.reduce(
      (sum, r) => sum + r.usageMetadata.promptTokenCount,
      0
    );
    const totalOutputTokens = items.reduce(
      (sum, r) => sum + r.usageMetadata.candidatesTokenCount,
      0
    );
    const totalThoughtsTokens = items.reduce(
      (sum, r) => sum + (r.usageMetadata.thoughtsTokenCount ?? 0),
      0
    );
    const truncatedResponses = items.filter(isTruncated).length;
    const denom = items.length || tasksCount;
    return {
      runIndex,
      condition,
      passedTasks,
      totalTasks: denom,
      passRatePct: round2((passedTasks / denom) * 100),
      meanInputTokens: round2(totalInputTokens / denom),
      totalInputTokens,
      totalOutputTokens,
      totalThoughtsTokens,
      truncatedResponses,
    };
  });
}

export function buildSummary(
  records: RunRecord[],
  tasks: TaskSpec[],
  mode: "live" | "replay",
  fallbackModel: string
): SummaryReport {
  const model = records[0]?.model ?? fallbackModel;
  const baselineRuns = summarizeConditionRuns(records, "baseline", tasks.length);
  const treatmentRuns = summarizeConditionRuns(records, "treatment", tasks.length);

  const baselinePass = computeSpread(baselineRuns.map((r) => r.passRatePct));
  const treatmentPass = computeSpread(treatmentRuns.map((r) => r.passRatePct));
  const baselineTok = computeSpread(baselineRuns.map((r) => r.meanInputTokens));
  const treatmentTok = computeSpread(treatmentRuns.map((r) => r.meanInputTokens));

  const perTask = tasks.map((task) => {
    const baseRecs = records.filter(
      (r) => r.taskId === task.id && r.condition === "baseline"
    );
    const treatRecs = records.filter(
      (r) => r.taskId === task.id && r.condition === "treatment"
    );
    return {
      taskId: task.id,
      title: task.title,
      baselinePasses: baseRecs.filter((r) => r.testResult.passed).length,
      treatmentPasses: treatRecs.filter((r) => r.testResult.passed).length,
      baselineMedianInputTokens: computeSpread(
        baseRecs.map((r) => r.usageMetadata.promptTokenCount)
      ).median,
      treatmentMedianInputTokens: computeSpread(
        treatRecs.map((r) => r.usageMetadata.promptTokenCount)
      ).median,
      baselineTruncated: baseRecs.filter(isTruncated).length,
      treatmentTruncated: treatRecs.filter(isTruncated).length,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    mode,
    model,
    runsCount: Math.max(baselineRuns.length, treatmentRuns.length),
    tasksCount: tasks.length,
    baseline: {
      runs: baselineRuns,
      passRatePct: baselinePass,
      inputTokensPerTask: baselineTok,
    },
    treatment: {
      runs: treatmentRuns,
      passRatePct: treatmentPass,
      inputTokensPerTask: treatmentTok,
    },
    delta: {
      medianPassRatePctPoints: round2(treatmentPass.median - baselinePass.median),
      medianExtraInputTokensPerTask: round2(
        treatmentTok.median - baselineTok.median
      ),
    },
    perTask,
  };
}

function writeSummaryArtifacts(resultsDir: string, summary: SummaryReport): void {
  mkdirSync(resultsDir, { recursive: true });
  writeFileSync(
    join(resultsDir, "summary.json"),
    JSON.stringify(summary, null, 2),
    "utf8"
  );

  const csvLines = [
    "run,condition,passed_tasks,total_tasks,pass_rate_pct,mean_input_tokens,total_input_tokens,total_output_tokens,total_thoughts_tokens,truncated_responses",
    ...[...summary.baseline.runs, ...summary.treatment.runs].map((r) =>
      [
        r.runIndex,
        r.condition,
        r.passedTasks,
        r.totalTasks,
        r.passRatePct,
        r.meanInputTokens,
        r.totalInputTokens,
        r.totalOutputTokens,
        r.totalThoughtsTokens,
        r.truncatedResponses,
      ].join(",")
    ),
  ];
  writeFileSync(join(resultsDir, "summary.csv"), csvLines.join("\n") + "\n", "utf8");
}

function printSummary(summary: SummaryReport): void {
  console.log("\n=== F2 Measurement Summary ===");
  console.log(
    `Mode: ${summary.mode} | Model: ${summary.model} | Runs: ${summary.runsCount} | Tasks/run: ${summary.tasksCount}`
  );
  console.log("\nPer-run breakdown:");
  console.table(
    [...summary.baseline.runs, ...summary.treatment.runs].map((r) => ({
      run: r.runIndex,
      condition: r.condition,
      passed: `${r.passedTasks}/${r.totalTasks}`,
      passRatePct: r.passRatePct,
      meanInputTokens: r.meanInputTokens,
      totalOutputTokens: r.totalOutputTokens,
      thoughtsTokens: r.totalThoughtsTokens,
      truncated: r.truncatedResponses,
    }))
  );

  const truncatedTotal = [...summary.baseline.runs, ...summary.treatment.runs].reduce(
    (sum, r) => sum + r.truncatedResponses,
    0
  );
  if (truncatedTotal > 0) {
    console.warn(
      `[warn] ${truncatedTotal} response(s) hit MAX_TOKENS and were graded as failures. Check perTask *Truncated in summary.json; consider raising --max-output-tokens or fixing --thinking-level before reporting.`
    );
  }

  console.log("Aggregated across runs (Median [Min - Max], IQR):");
  console.table([
    {
      condition: "baseline (no AGENTS.md)",
      passRateMedianPct: summary.baseline.passRatePct.median,
      passRateSpread: `${summary.baseline.passRatePct.min} - ${summary.baseline.passRatePct.max} (IQR ${summary.baseline.passRatePct.iqr})`,
      inputTokMedian: summary.baseline.inputTokensPerTask.median,
      inputTokSpread: `${summary.baseline.inputTokensPerTask.min} - ${summary.baseline.inputTokensPerTask.max}`,
    },
    {
      condition: "treatment (with AGENTS.md)",
      passRateMedianPct: summary.treatment.passRatePct.median,
      passRateSpread: `${summary.treatment.passRatePct.min} - ${summary.treatment.passRatePct.max} (IQR ${summary.treatment.passRatePct.iqr})`,
      inputTokMedian: summary.treatment.inputTokensPerTask.median,
      inputTokSpread: `${summary.treatment.inputTokensPerTask.min} - ${summary.treatment.inputTokensPerTask.max}`,
    },
  ]);

  console.log(
    `Headline Delta: ${summary.delta.medianPassRatePctPoints >= 0 ? "+" : ""}${summary.delta.medianPassRatePctPoints} percentage points pass rate | ${summary.delta.medianExtraInputTokensPerTask >= 0 ? "+" : ""}${summary.delta.medianExtraInputTokensPerTask} extra input tokens/task`
  );
  console.log("Outputs written to results/summary.json and results/summary.csv\n");
}

async function evaluateTaskFiles(params: {
  rootDir: string;
  appDir: string;
  task: TaskSpec;
  generatedFiles: RunRecord["generatedFiles"];
  parseError?: string;
}) {
  if (params.parseError) {
    return {
      passed: false,
      exitCode: 1,
      numPassedTests: 0,
      numFailedTests: 1,
      durationMs: 0,
      errorSummary: `JSON parse error: ${params.parseError}`,
    };
  }
  return await runTaskInSandbox({
    rootDir: params.rootDir,
    appDir: params.appDir,
    taskId: params.task.id,
    testFilePath: join(params.rootDir, params.task.testFile),
    generatedFiles: params.generatedFiles,
  });
}

function tryLoadExistingRecord(
  filePath: string,
  runIndex: number,
  condition: Condition,
  taskId: string
): RunRecord | null {
  if (!existsSync(filePath)) return null;
  try {
    const rec = JSON.parse(readFileSync(filePath, "utf8")) as RunRecord;
    if (
      rec.schemaVersion === 1 &&
      rec.runIndex === runIndex &&
      rec.condition === condition &&
      rec.taskId === taskId &&
      typeof rec.rawResponseText === "string"
    ) {
      return rec;
    }
  } catch {
    return null;
  }
  return null;
}

/** Resumed logs must come from the same generation settings, or the conditions are no longer comparable. */
function assertSameSettings(rec: RunRecord, opts: CliOptions, filePath: string): void {
  const mismatches: string[] = [];
  if (rec.model !== opts.model) mismatches.push(`model ${rec.model} vs ${opts.model}`);
  if (rec.temperature !== opts.temperature) {
    mismatches.push(`temperature ${rec.temperature} vs ${opts.temperature}`);
  }
  if ((rec.maxOutputTokens ?? null) !== opts.maxOutputTokens) {
    mismatches.push(`maxOutputTokens ${rec.maxOutputTokens ?? "unrecorded"} vs ${opts.maxOutputTokens}`);
  }
  if ((rec.thinkingLevel ?? null) !== opts.thinkingLevel) {
    mismatches.push(`thinkingLevel ${rec.thinkingLevel ?? "default/unrecorded"} vs ${opts.thinkingLevel ?? "default"}`);
  }
  if (mismatches.length > 0) {
    throw new Error(
      `Cannot --resume: ${filePath} was recorded with different settings (${mismatches.join("; ")}). Move results/runs aside or rerun with the same flags.`
    );
  }
}

async function runLive(
  rootDir: string,
  appDir: string,
  tasks: TaskSpec[],
  opts: CliOptions
): Promise<RunRecord[]> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing GEMINI_API_KEY. Set GEMINI_API_KEY in environment or .env to run live mode, or run `pnpm measure` for replay mode."
    );
  }

  const totalSlots = opts.runs * 2 * tasks.length;
  let plannedNewCalls = 0;
  for (let runIndex = 1; runIndex <= opts.runs; runIndex++) {
    for (const condition of ["baseline", "treatment"] as const) {
      const outDir = join(rootDir, "results", "runs", `run-${runIndex}`, condition);
      for (const task of tasks) {
        const outFile = join(outDir, `${task.id}.json`);
        if (opts.resume) {
          const existing = tryLoadExistingRecord(outFile, runIndex, condition, task.id);
          if (existing) {
            assertSameSettings(existing, opts, outFile);
            continue;
          }
        }
        plannedNewCalls++;
      }
    }
  }

  if (plannedNewCalls > opts.maxCalls) {
    throw new Error(
      `Planned ${plannedNewCalls} API calls exceeds --max-calls=${opts.maxCalls}. Increase --max-calls explicitly if intended.`
    );
  }

  const records: RunRecord[] = [];
  let slotCounter = 0;
  let newCallsDone = 0;

  for (let runIndex = 1; runIndex <= opts.runs; runIndex++) {
    for (const condition of ["baseline", "treatment"] as const) {
      const includeAgentsMd = condition === "treatment";
      const outDir = join(rootDir, "results", "runs", `run-${runIndex}`, condition);
      mkdirSync(outDir, { recursive: true });

      for (const task of tasks) {
        slotCounter++;
        const outFile = join(outDir, `${task.id}.json`);
        if (opts.resume) {
          const existing = tryLoadExistingRecord(
            outFile,
            runIndex,
            condition,
            task.id
          );
          if (existing) {
            console.log(
              `[resume ${slotCounter}/${totalSlots}] skipping existing run=${runIndex} condition=${condition} task=${task.id}`
            );
            records.push(existing);
            continue;
          }
        }

        const built = buildTaskPrompt(appDir, task, includeAgentsMd);
        console.log(
          `[live ${slotCounter}/${totalSlots}] run=${runIndex} condition=${condition} task=${task.id}`
        );

        const geminiRes = await callGeminiSingleTurn({
          apiKey,
          model: opts.model,
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
          thinkingLevel: opts.thinkingLevel,
          systemInstruction: built.systemInstruction,
          prompt: built.prompt,
        });
        newCallsDone++;

        const testResult = await evaluateTaskFiles({
          rootDir,
          appDir,
          task,
          generatedFiles: geminiRes.generatedFiles,
          parseError: geminiRes.parseError,
        });

        const record: RunRecord = {
          schemaVersion: 1,
          runIndex,
          condition,
          taskId: task.id,
          model: opts.model,
          temperature: opts.temperature,
          maxOutputTokens: opts.maxOutputTokens,
          thinkingLevel: opts.thinkingLevel,
          ...(geminiRes.finishReason ? { finishReason: geminiRes.finishReason } : {}),
          agentsMdIncluded: built.agentsMdIncluded,
          agentsMdSha256: built.agentsMdSha256,
          systemInstruction: built.systemInstruction,
          prompt: built.prompt,
          rawResponseText: geminiRes.rawResponseText,
          usageMetadata: geminiRes.usageMetadata,
          generatedFiles: geminiRes.generatedFiles,
          ...(geminiRes.parseError ? { parseError: geminiRes.parseError } : {}),
          testResult,
          recordedAt: new Date().toISOString(),
        };

        writeFileSync(outFile, JSON.stringify(record, null, 2), "utf8");
        records.push(record);
        console.log(
          `  -> passed=${testResult.passed} finish=${record.finishReason ?? "?"} inputTokens=${record.usageMetadata.promptTokenCount} outputTokens=${record.usageMetadata.candidatesTokenCount} thoughtsTokens=${record.usageMetadata.thoughtsTokenCount ?? 0}`
        );
        if (isTruncated(record)) {
          console.warn(
            `  [warn] response truncated at maxOutputTokens=${opts.maxOutputTokens}; this attempt counts as a failure`
          );
        }

        if (opts.delayMs > 0 && newCallsDone < plannedNewCalls) {
          await sleep(opts.delayMs);
        }
      }
    }
  }

  return records;
}

function collectReplayFiles(runsDir: string, taskFilter: Set<string> | null): string[] {
  if (!existsSync(runsDir)) return [];
  const runDirs = readdirSync(runsDir)
    .filter((d) => /^run-\d+$/.test(d))
    .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));

  const files: string[] = [];
  for (const runDir of runDirs) {
    for (const cond of ["baseline", "treatment"] as const) {
      const condDir = join(runsDir, runDir, cond);
      if (!existsSync(condDir)) continue;
      const taskFiles = readdirSync(condDir)
        .filter((f) => f.endsWith(".json"))
        .sort();
      for (const f of taskFiles) {
        const taskId = f.replace(/\.json$/, "");
        if (taskFilter && !taskFilter.has(taskId)) continue;
        files.push(join(condDir, f));
      }
    }
  }
  return files;
}

async function runReplay(
  rootDir: string,
  appDir: string,
  tasks: TaskSpec[],
  opts: CliOptions
): Promise<RunRecord[]> {
  const runsDir = join(rootDir, "results", "runs");
  const files = collectReplayFiles(runsDir, opts.taskFilter);
  if (files.length === 0) {
    throw new Error(
      `No recorded run logs found under results/runs/. Run \`pnpm measure:live\` with GEMINI_API_KEY first to record real API responses.`
    );
  }

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const records: RunRecord[] = [];

  for (let i = 0; i < files.length; i++) {
    const raw = JSON.parse(readFileSync(files[i], "utf8")) as RunRecord;
    const task = taskMap.get(raw.taskId);
    if (!task) continue;

    console.log(
      `[replay ${i + 1}/${files.length}] run=${raw.runIndex} condition=${raw.condition} task=${raw.taskId}`
    );

    const reparsed = parseGeminiFilesJson(raw.rawResponseText);
    const verifiedTest = await evaluateTaskFiles({
      rootDir,
      appDir,
      task,
      generatedFiles: reparsed.generatedFiles,
      parseError: reparsed.parseError,
    });

    if (verifiedTest.passed !== raw.testResult.passed) {
      console.warn(
        `  [warn] Replay pass status (${verifiedTest.passed}) differs from recorded status (${raw.testResult.passed})`
      );
    }

    records.push({
      ...raw,
      generatedFiles: reparsed.generatedFiles,
      ...(reparsed.parseError ? { parseError: reparsed.parseError } : {}),
      testResult: verifiedTest,
    });
  }

  return records;
}

async function main() {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const rootDir = resolve(__dirname, "..");
  const appDir = join(rootDir, "benchmark-app");

  loadDotEnvIfPresent(rootDir);
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const allTasks = JSON.parse(
    readFileSync(join(rootDir, "tasks", "tasks.json"), "utf8")
  ) as TaskSpec[];
  const tasks = opts.taskFilter
    ? allTasks.filter((t) => opts.taskFilter!.has(t.id))
    : allTasks;

  const records =
    opts.mode === "live"
      ? await runLive(rootDir, appDir, tasks, opts)
      : await runReplay(rootDir, appDir, tasks, opts);

  const summary = buildSummary(records, tasks, opts.mode, opts.model);
  writeSummaryArtifacts(join(rootDir, "results"), summary);
  printSummary(summary);
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((err) => {
    console.error(`\n[error] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}

