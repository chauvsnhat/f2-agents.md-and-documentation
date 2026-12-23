import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Condition, RunRecord } from "./types.ts";

export interface FailureSummaryRow {
  runIndex: number;
  condition: Condition;
  taskId: string;
  finishReason: string;
  passedTests: number;
  failedTests: number;
  generatedFiles: string[];
  reason: string;
}

/** Loads all recorded run JSON files in deterministic order (runIndex, condition, taskId). */
export function loadRunRecords(runsDir: string): RunRecord[] {
  if (!existsSync(runsDir)) {
    throw new Error(`Runs directory not found: ${runsDir}`);
  }

  const runDirs = readdirSync(runsDir)
    .filter((d) => /^run-\d+$/.test(d))
    .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));

  const records: RunRecord[] = [];
  for (const runDir of runDirs) {
    for (const condition of ["baseline", "treatment"] as const) {
      const condDir = join(runsDir, runDir, condition);
      if (!existsSync(condDir)) continue;

      const taskFiles = readdirSync(condDir)
        .filter((f) => f.endsWith(".json"))
        .sort();

      for (const file of taskFiles) {
        const raw = JSON.parse(readFileSync(join(condDir, file), "utf8")) as RunRecord;
        records.push(raw);
      }
    }
  }
  return records;
}

/** Classifies why a failed RunRecord did not pass its Vitest suite. */
export function classifyFailure(record: RunRecord): string {
  if (record.finishReason === "MAX_TOKENS") {
    return "Truncated at MAX_TOKENS";
  }
  if (record.parseError) {
    return `JSON parse error: ${record.parseError}`;
  }

  const appFile =
    record.generatedFiles.find((f) => f.path === "src/server/app.ts")?.content ?? "";

  if (
    record.testResult.numPassedTests === 0 &&
    record.testResult.numFailedTests === 0 &&
    (record.testResult.errorSummary?.includes("Failed to resolve") ||
      /from\s+["'](lib|schemas|store|middleware)\//.test(appFile))
  ) {
    return "Module resolution error (bare import path)";
  }

  if (
    record.taskId === "task-01" &&
    (!appFile.includes("requireSession") ||
      record.testResult.errorSummary?.includes("requires session header"))
  ) {
    return "Missing requireSession auth middleware on POST /api/coupons";
  }

  if (record.taskId === "task-03" && !appFile.includes("VALIDATION_ERROR")) {
    const codes = [
      ...appFile.matchAll(/fail\(\s*c\s*,\s*400\s*,\s*["']([^"']+)["']/g),
    ].map((m) => m[1]);
    if (codes.length > 0) {
      return `Non-standard 400 error code (${[...new Set(codes)].join(", ")}) instead of VALIDATION_ERROR`;
    }
    return "Missing VALIDATION_ERROR code on invalid query";
  }

  if (record.testResult.errorSummary) {
    return record.testResult.errorSummary.slice(0, 120);
  }
  return "Test assertion failed";
}

/** Filters failed records and formats them as summary rows. */
export function collectFailures(records: RunRecord[]): FailureSummaryRow[] {
  return records
    .filter((r) => !r.testResult.passed)
    .map((r) => ({
      runIndex: r.runIndex,
      condition: r.condition,
      taskId: r.taskId,
      finishReason: r.finishReason ?? "unknown",
      passedTests: r.testResult.numPassedTests,
      failedTests: r.testResult.numFailedTests,
      generatedFiles: r.generatedFiles.map((f) => f.path),
      reason: classifyFailure(r),
    }));
}

interface CliFlags {
  condition: Condition | null;
  taskId: string | null;
  json: boolean;
}

function parseFlags(argv: string[]): CliFlags {
  let condition: Condition | null = null;
  let taskId: string | null = null;
  let json = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--json") {
      json = true;
    } else if (arg === "--condition" && (next === "baseline" || next === "treatment")) {
      condition = next;
      i++;
    } else if (arg === "--task" && next) {
      taskId = next;
      i++;
    }
  }
  return { condition, taskId, json };
}

function main(): void {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  const rootDir = resolve(__dirname, "..");
  const runsDir = join(rootDir, "results", "runs");
  const flags = parseFlags(process.argv.slice(2));

  const records = loadRunRecords(runsDir);
  let failures = collectFailures(records);
  if (flags.condition) {
    failures = failures.filter((f) => f.condition === flags.condition);
  }
  if (flags.taskId) {
    failures = failures.filter((f) => f.taskId === flags.taskId);
  }

  if (flags.json) {
    console.log(JSON.stringify({ totalRecords: records.length, failures }, null, 2));
    return;
  }

  const baselineCount = failures.filter((f) => f.condition === "baseline").length;
  const treatmentCount = failures.filter((f) => f.condition === "treatment").length;
  console.log(
    `Inspected ${records.length} recorded run(s): ${failures.length} failure(s) (${baselineCount} baseline, ${treatmentCount} treatment).`
  );

  if (failures.length > 0) {
    console.table(
      failures.map((f) => ({
        run: f.runIndex,
        condition: f.condition,
        task: f.taskId,
        finish: f.finishReason,
        tests: `${f.passedTests}/${f.passedTests + f.failedTests}`,
        files: f.generatedFiles.join(", "),
        reason: f.reason,
      }))
    );
  }
}

const isMain =
  process.argv[1] &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main();
}
