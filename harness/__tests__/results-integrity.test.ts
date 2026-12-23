import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { collectFailures, loadRunRecords } from "../inspect-failures.ts";
import { buildSummary } from "../run.ts";
import type { SummaryReport, TaskSpec } from "../types.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..", "..");
const runsDir = join(rootDir, "results", "runs");
const tasks = JSON.parse(
  readFileSync(join(rootDir, "tasks", "tasks.json"), "utf8")
) as TaskSpec[];

describe("recorded results integrity", () => {
  const records = loadRunRecords(runsDir);

  it("contains 100 complete, untruncated logs with identical generation settings", () => {
    expect(records).toHaveLength(100);

    const baseline = records.filter((r) => r.condition === "baseline");
    const treatment = records.filter((r) => r.condition === "treatment");
    expect(baseline).toHaveLength(50);
    expect(treatment).toHaveLength(50);

    const models = new Set(records.map((r) => r.model));
    const temps = new Set(records.map((r) => r.temperature));
    const caps = new Set(records.map((r) => r.maxOutputTokens));
    const thinking = new Set(records.map((r) => r.thinkingLevel));

    expect(models.size).toBe(1);
    expect(temps.size).toBe(1);
    expect(caps.size).toBe(1);
    expect(thinking.size).toBe(1);

    for (const rec of records) {
      expect(rec.schemaVersion).toBe(1);
      expect(rec.finishReason).toBe("STOP");
    }
  });

  it("includes AGENTS.md only in treatment logs with a matching SHA-256", () => {
    const agentsRaw = readFileSync(join(rootDir, "benchmark-app", "AGENTS.md"), "utf8");
    const agentsShaRaw = createHash("sha256").update(agentsRaw).digest("hex");
    const agentsShaCrlf = createHash("sha256")
      .update(agentsRaw.replace(/\r?\n/g, "\r\n"))
      .digest("hex");

    const baseline = records.filter((r) => r.condition === "baseline");
    const treatment = records.filter((r) => r.condition === "treatment");

    for (const rec of baseline) {
      expect(rec.agentsMdIncluded).toBe(false);
      expect(rec.agentsMdSha256).toBeNull();
    }

    const treatmentHashes = new Set(treatment.map((r) => r.agentsMdSha256));
    expect(treatmentHashes.size).toBe(1);
    const [recordedHash] = [...treatmentHashes];
    expect(recordedHash).toMatch(/^[a-f0-9]{64}$/);
    expect([agentsShaRaw, agentsShaCrlf]).toContain(recordedHash);

    for (const rec of treatment) {
      expect(rec.agentsMdIncluded).toBe(true);
    }
  });

  it("reproduces results/summary.json metrics from the recorded raw logs", () => {
    const committedSummary = JSON.parse(
      readFileSync(join(rootDir, "results", "summary.json"), "utf8")
    ) as SummaryReport;
    const recomputed = buildSummary(records, tasks, "replay", records[0].model);

    expect(recomputed.model).toBe(committedSummary.model);
    expect(recomputed.runsCount).toBe(committedSummary.runsCount);
    expect(recomputed.tasksCount).toBe(committedSummary.tasksCount);
    expect(recomputed.baseline).toEqual(committedSummary.baseline);
    expect(recomputed.treatment).toEqual(committedSummary.treatment);
    expect(recomputed.delta).toEqual(committedSummary.delta);
    expect(recomputed.perTask).toEqual(committedSummary.perTask);
  });
});

describe("failure inspector", () => {
  it("identifies all 10 failures and classifies their root causes", () => {
    const records = loadRunRecords(runsDir);
    const failures = collectFailures(records);

    expect(failures).toHaveLength(10);

    const baselineFailures = failures.filter((f) => f.condition === "baseline");
    const treatmentFailures = failures.filter((f) => f.condition === "treatment");

    expect(baselineFailures).toHaveLength(9);
    expect(baselineFailures.filter((f) => f.taskId === "task-01")).toHaveLength(5);
    expect(baselineFailures.filter((f) => f.taskId === "task-03")).toHaveLength(4);

    for (const f of baselineFailures.filter((x) => x.taskId === "task-01")) {
      expect(f.reason).toContain("requireSession");
    }
    for (const f of baselineFailures.filter((x) => x.taskId === "task-03")) {
      expect(f.reason).toContain("VALIDATION_ERROR");
    }

    expect(treatmentFailures).toHaveLength(1);
    expect(treatmentFailures[0].runIndex).toBe(4);
    expect(treatmentFailures[0].taskId).toBe("task-03");
    expect(treatmentFailures[0].reason).toContain("Module resolution error");
  });
});
