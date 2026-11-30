import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildTaskPrompt } from "../prompt.ts";
import { runTaskInSandbox } from "../sandbox.ts";
import { computeSpread } from "../stats.ts";
import type { TaskSpec } from "../types.ts";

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
