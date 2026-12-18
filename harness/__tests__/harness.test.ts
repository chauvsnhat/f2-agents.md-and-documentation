import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildTaskPrompt } from "../prompt.ts";
import { buildSummary } from "../run.ts";
import { runTaskInSandbox } from "../sandbox.ts";
import { computeSpread } from "../stats.ts";
import type { Condition, RunRecord, TaskSpec } from "../types.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..", "..");
const appDir = join(rootDir, "benchmark-app");
const tasks = JSON.parse(
  readFileSync(join(rootDir, "tasks", "tasks.json"), "utf8")
) as TaskSpec[];

describe("harness stats", () => {
  it("computes median, quartiles, iqr, min, and max", () => {
    const spread = computeSpread([40, 60, 50, 80, 70]);
    expect(spread).toEqual({
      min: 40,
      q1: 50,
      median: 60,
      q3: 70,
      iqr: 20,
      max: 80,
      mean: 60,
    });
  });
});

describe("harness summary truncation accounting", () => {
  function fakeRecord(
    condition: Condition,
    taskId: string,
    passed: boolean,
    finishReason?: string,
    thoughtsTokenCount?: number
  ): RunRecord {
    return {
      schemaVersion: 1,
      runIndex: 1,
      condition,
      taskId,
      model: "test-model",
      temperature: 0.2,
      ...(finishReason ? { finishReason } : {}),
      agentsMdIncluded: condition === "treatment",
      agentsMdSha256: null,
      systemInstruction: "",
      prompt: "",
      rawResponseText: "",
      usageMetadata: {
        promptTokenCount: 100,
        candidatesTokenCount: 10,
        totalTokenCount: 110,
        cachedContentTokenCount: 0,
        ...(thoughtsTokenCount !== undefined ? { thoughtsTokenCount } : {}),
      },
      generatedFiles: [],
      testResult: { passed, exitCode: passed ? 0 : 1, numPassedTests: 0, numFailedTests: 0, durationMs: 0 },
      recordedAt: "2026-12-18T00:00:00.000Z",
    };
  }

  it("counts MAX_TOKENS responses and thinking tokens per run and per task, tolerating old logs", () => {
    const twoTasks = tasks.slice(0, 2);
    const summary = buildSummary(
      [
        fakeRecord("baseline", twoTasks[0].id, false, "MAX_TOKENS", 500),
        fakeRecord("baseline", twoTasks[1].id, true, "STOP", 300),
        // Older log format: no finishReason, no thoughtsTokenCount.
        fakeRecord("treatment", twoTasks[0].id, true),
        fakeRecord("treatment", twoTasks[1].id, true, "STOP", 200),
      ],
      twoTasks,
      "replay",
      "test-model"
    );

    expect(summary.baseline.runs[0].truncatedResponses).toBe(1);
    expect(summary.baseline.runs[0].totalThoughtsTokens).toBe(800);
    expect(summary.treatment.runs[0].truncatedResponses).toBe(0);
    expect(summary.treatment.runs[0].totalThoughtsTokens).toBe(200);
    expect(summary.perTask[0].baselineTruncated).toBe(1);
    expect(summary.perTask[0].treatmentTruncated).toBe(0);
  });
});

describe("harness prompt builder", () => {
  it("differs between baseline and treatment only by AGENTS.md", () => {
    const task = tasks[0];
    const baseline = buildTaskPrompt(appDir, task, false);
    const treatment = buildTaskPrompt(appDir, task, true);

    expect(baseline.agentsMdIncluded).toBe(false);
    expect(baseline.agentsMdSha256).toBeNull();
    expect(baseline.prompt).not.toContain("## Repository AGENTS.md");

    expect(treatment.agentsMdIncluded).toBe(true);
    expect(treatment.agentsMdSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(treatment.prompt).toContain("## Repository AGENTS.md");

    const stripAgents = (p: string) =>
      p.replace(/## Repository AGENTS\.md\n```markdown[\s\S]*?```\n\n/, "");
    expect(stripAgents(treatment.prompt)).toBe(baseline.prompt);
  });
});

describe("harness sandbox execution", () => {
  it("passes a valid solution and fails an invalid solution for task-04", async () => {
    const task4 = tasks.find((t) => t.id === "task-04")!;
    const validCart = `import { applyDiscountCents } from "./money.ts";
import type { CartCalculation } from "../types.ts";

export function calculateCartTotals(
  items: Array<{ priceCents: number; quantity: number }>,
  coupon?: { discountBps: number; active: boolean }
): CartCalculation {
  const subtotalCents = items.reduce(
    (sum, item) => sum + item.priceCents * item.quantity,
    0
  );
  const discountCents =
    coupon && coupon.active
      ? applyDiscountCents(subtotalCents, coupon.discountBps)
      : 0;
  const discounted = subtotalCents - discountCents;
  const shippingCents =
    items.length === 0 || discounted >= 5000 ? 0 : 500;
  return {
    subtotalCents,
    discountCents,
    shippingCents,
    totalCents: discounted + shippingCents,
  };
}
`;

    const passRes = await runTaskInSandbox({
      rootDir,
      appDir,
      taskId: task4.id,
      testFilePath: join(rootDir, task4.testFile),
      generatedFiles: [{ path: "src/lib/cart.ts", content: validCart }],
    });
    expect(passRes.passed).toBe(true);
    expect(passRes.numPassedTests).toBe(2);

    const failRes = await runTaskInSandbox({
      rootDir,
      appDir,
      taskId: task4.id,
      testFilePath: join(rootDir, task4.testFile),
      generatedFiles: [
        {
          path: "src/lib/cart.ts",
          content: `export function calculateCartTotals() { return { subtotalCents: 0, discountCents: 0, shippingCents: 500, totalCents: 500 }; }`,
        },
      ],
    });
    expect(failRes.passed).toBe(false);
  }, 60_000);

  it("blocks path traversal outside src/", async () => {
    const task4 = tasks.find((t) => t.id === "task-04")!;
    const res = await runTaskInSandbox({
      rootDir,
      appDir,
      taskId: task4.id,
      testFilePath: join(rootDir, task4.testFile),
      generatedFiles: [{ path: "../evil.ts", content: "console.log(1)" }],
    });
    expect(res.passed).toBe(false);
    expect(res.errorSummary).toContain("Disallowed generated file path");
  });
});
