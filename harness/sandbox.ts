import { spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import type { GeneratedFile, TestExecutionResult } from "./types.ts";

const APP_CONFIG_FILES = [
  "package.json",
  "tsconfig.json",
  "vite.config.ts",
  "vitest.config.ts",
  "index.html",
];

function sanitizeTargetPath(tempDir: string, relPath: string): string {
  const normalized = normalize(relPath).replace(/\\/g, "/");
  if (
    !normalized.startsWith("src/") ||
    normalized.includes("..") ||
    normalized.startsWith("/")
  ) {
    throw new Error(`Disallowed generated file path outside src/: "${relPath}"`);
  }
  const resolved = resolve(tempDir, normalized);
  const srcRoot = resolve(tempDir, "src");
  if (!resolved.startsWith(srcRoot)) {
    throw new Error(`Path traversal detected: "${relPath}"`);
  }
  return resolved;
}

function execVitestAsync(
  vitestBin: string,
  targetTestRel: string,
  cwd: string,
  timeoutMs: number
): Promise<{ status: number; stdout: string; stderr: string; error?: Error }> {
  return new Promise((resolvePromise) => {
    const child = spawn(
      process.execPath,
      [vitestBin, "run", targetTestRel, "--reporter=json"],
      { cwd, stdio: ["ignore", "pipe", "pipe"] }
    );

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      resolvePromise({
        status: 1,
        stdout,
        stderr,
        error: new Error(`Vitest timed out after ${timeoutMs}ms`),
      });
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ status: 1, stdout, stderr, error: err });
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise({ status: code ?? 1, stdout, stderr });
    });
  });
}

export async function runTaskInSandbox(params: {
  rootDir: string;
  appDir: string;
  taskId: string;
  testFilePath: string;
  generatedFiles: GeneratedFile[];
}): Promise<TestExecutionResult> {
  const tmpBase = join(params.appDir, ".sandbox-runs");
  mkdirSync(tmpBase, { recursive: true });
  const tempDir = mkdtempSync(join(tmpBase, `${params.taskId}-`));

  const start = Date.now();
  try {
    const validatedTargets = params.generatedFiles.map((file) => ({
      dest: sanitizeTargetPath(tempDir, file.path),
      content: file.content,
    }));

    for (const cfg of APP_CONFIG_FILES) {
      cpSync(join(params.appDir, cfg), join(tempDir, cfg));
    }
    cpSync(join(params.appDir, "src"), join(tempDir, "src"), { recursive: true });
    mkdirSync(join(tempDir, "tests"), { recursive: true });
    cpSync(
      join(params.appDir, "tests", "setup.ts"),
      join(tempDir, "tests", "setup.ts")
    );

    const vitestBin = join(
      params.appDir,
      "node_modules",
      "vitest",
      "vitest.mjs"
    );
    if (!existsSync(vitestBin)) {
      throw new Error(
        `Missing benchmark-app/node_modules/vitest. Run "pnpm install" from repo root first.`
      );
    }

    for (const file of validatedTargets) {
      mkdirSync(dirname(file.dest), { recursive: true });
      writeFileSync(file.dest, file.content, "utf8");
    }

    const ext = extname(params.testFilePath) || ".ts";
    const targetTestRel = `tests/${params.taskId}.test${ext}`;
    cpSync(params.testFilePath, join(tempDir, targetTestRel));

    const proc = await execVitestAsync(vitestBin, targetTestRel, tempDir, 45_000);

    const durationMs = Date.now() - start;
    const exitCode = proc.status;

    let numPassedTests = 0;
    let numFailedTests = 0;
    let errorSummary: string | undefined;

    const jsonStart = proc.stdout.indexOf("{");
    if (jsonStart !== -1) {
      try {
        const parsed = JSON.parse(proc.stdout.slice(jsonStart)) as {
          numPassedTests?: number;
          numFailedTests?: number;
        };
        numPassedTests = parsed.numPassedTests ?? 0;
        numFailedTests = parsed.numFailedTests ?? 0;
      } catch {
        // Fallback below if JSON output is incomplete
      }
    }

    if (exitCode !== 0) {
      const rawErr = (
        proc.stderr ||
        proc.stdout ||
        proc.error?.message ||
        "Test failed"
      ).trim();
      errorSummary = rawErr.slice(0, 600);
    }

    return {
      passed: exitCode === 0 && numPassedTests > 0 && numFailedTests === 0,
      exitCode,
      numPassedTests,
      numFailedTests,
      durationMs,
      ...(errorSummary ? { errorSummary } : {}),
    };
  } catch (err) {
    return {
      passed: false,
      exitCode: 1,
      numPassedTests: 0,
      numFailedTests: 0,
      durationMs: Date.now() - start,
      errorSummary: err instanceof Error ? err.message : String(err),
    };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
