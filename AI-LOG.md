# AI Usage & Verification Log (`AI-LOG.md`)

**Team:** `23120068-23120069-23120078`

## Tools Used
- **Antigravity (Gemini):** Designing the experiment structure, scaffolding `benchmark-app/`, writing the 10 benchmark tasks/tests and `harness/` runner, and drafting documentation templates.
- **Claude Code (Claude Opus 5.5):** Reviewing the harness before the live run, adding truncation and thinking-token logging, running the paid trial and the 5-run live measurement, analysing failures from the raw logs, drafting `REPORT.md` §2–§7, and building `slides.pdf` / `slides.pptx`. Every number it wrote was checked against `results/summary.json` and the raw logs.

## Accepted / Changed / Rejected Entries

### 1. Model ID Verification (Caught & Changed)
- **What the assistant initially assumed:** `gemini-2.5-flash` as the default active Gemini Flash model.
- **How we caught it:** Checked Google's official Gemini API documentation (`ai.google.dev/gemini-api/docs/models`, checked 2026-11-30) and saw `gemini-2.5-flash` was marked deprecated and auto-routed to `gemini-3.5-flash-lite`.
- **Changed:** Updated the default model to `gemini-3.8-flash` and made `--model` / `GEMINI_MODEL` explicitly configurable and recorded in every raw run JSON.

### 2. JSX Test File Extension Bug (Caught & Fixed)
- **What happened:** Initial generated tests for React UI components (`baseline.test.ts`, `task-06..08`, `task-10`) used `.ts` instead of `.tsx`, causing Vite/esbuild transform failure (`Expected ">" but found "/"`).
- **Changed:** Renamed React component test files to `.test.tsx` and updated `harness/sandbox.ts` to preserve `extname(testFilePath)` when copying tests into the sandbox.

### 3. Windows Sandbox Symlink `EPERM` in Test Harness (Caught & Changed)
- **What happened:** Initial `harness/sandbox.ts` attempted `symlinkSync(..., "junction")` from `results/.tmp/` to `benchmark-app/node_modules`, which threw `EPERM: operation not permitted` in Windows sandboxed execution and masked real test assertions.
- **Changed:** Moved temporary verification sandboxes to `benchmark-app/.sandbox-runs/<taskId>-*` (gitignored and excluded from `vitest.config.ts`) so Node resolves `benchmark-app/node_modules` naturally without symlinks, and validated generated file paths before any filesystem operations.

### 4. Silent Truncation Would Have Been Graded as Wrong Code (Caught & Changed)
- **What the harness assumed:** a fixed `maxOutputTokens = 8192` was enough, and any failed test meant the model wrote wrong code. It did not log `finishReason` or thinking tokens.
- **How we caught it:** In the pre-flight review, Claude Code flagged that thinking tokens count against the output cap, so a long thought could cut off the JSON answer with no trace in the logs. We added `finishReason` / `thoughtsTokenCount` logging, `--max-output-tokens` (default 16384) and `--thinking-level`. A paid 2-task trial then confirmed the risk: 3 of 4 calls stopped at `MAX_TOKENS` after about 15.7k thinking tokens.
- **Changed:** Ran the full measurement with thinking level `LOW` for both conditions (0 of 100 truncated). The trial logs were kept out of `results/` and the setting is documented in `REPORT.md` and `README.md`.

### 5. Stale Environment Facts in the Report Draft (Caught & Changed)
- **What the draft said:** React `19.0.0`, Hono `4.7.x`, Zod `3.24.x`, Node.js `v22.14.0`, `pnpm 10.32.1`, `maxOutputTokens = 8192`, `AGENTS.md` of 36 lines, a "~12-file" repo.
- **How we caught it:** Read the installed `package.json` versions, `node -v`, `pnpm -v`, the run logs and the files themselves.
- **Changed:** React `19.3.1`, Hono `4.13.23`, Zod `3.25.76`, Node.js `v25.1.0`, `pnpm 11.5.2`, `maxOutputTokens = 16384` + thinking `LOW`, 24 lines, 15 files.

### 6. `.env` Was Never Loaded (Caught & Fixed)
- **What happened:** The README said to put the key in `.env` and run `pnpm measure:live`, but nothing loaded `.env`, so live mode failed with "Missing GEMINI_API_KEY".
- **Changed:** `measure:live` now runs `tsx --env-file-if-exists=.env`. Checked that the key loads from `.env` and that a missing `.env` still gives the clear error message.

### 7. Claimed Per-Task Failure Count Corrected (Caught & Changed)
- **What the assistant first said:** `task-01` baseline failed in 4 of 5 runs.
- **How we caught it:** `results/summary.json` → `perTask` shows `baselinePasses: 0` for `task-01`.
- **Changed:** The report states 0/5 for `task-01` baseline and 1/5 for `task-03` baseline, and names the convention behind each failure from the generated code.

### 8. Treatment Failure Checked Before Reporting (Accepted)
- **Question:** run-4 treatment `task-03` failed with 0 tests run, which could have been a harness bug.
- **How we checked:** Read the generated files in the raw log: the model rewrote `"../lib/http.ts"` to `"lib/http.ts"`, so module resolution failed.
- **Accepted:** Counted as a real model failure and described in `REPORT.md` §4.

### 9. Overstated Claim About the Baseline (Caught & Changed)
- **What the assistant first said:** the baseline "could not have known" the auth and error-code rules, so `task-01` and `task-03` were bound to fail without `AGENTS.md`.
- **How we caught it:** Read the baseline code in the raw logs. `task-02` and `task-09` also need `requireSession`, and the baseline used it in all 10 of those responses, because their prompts imply a logged-in user. In `task-01` the baseline wrote `VALIDATION_ERROR` in all 5 responses without being told to.
- **Changed:** `REPORT.md` §4 now has a table showing, per rule, whether it was visible in `src/` or in the task prompt, and §6 limit 4 states that the gap comes only from the two cases where it was in neither.

### 10. Unsupported Claim About Long Files (Rejected)
- **What the draft said:** `AGENTS.md` files over 150 lines "dilute instruction attention".
- **Why we rejected it:** We measured only our 24-line file, and none of our sources gives that threshold.
- **Changed:** `REPORT.md` §5 now states only what we measured: the whole file is sent on every call, so its token cost grows with its length.
