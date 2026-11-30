# AI Usage & Verification Log (`AI-LOG.md`)

**Team:** `23120068-23120069-23120078`

## Tools Used
- **Antigravity (Gemini):** Designing the experiment structure, scaffolding `benchmark-app/`, writing the 10 benchmark tasks/tests and `harness/` runner, and drafting documentation templates.
- *(Add any other AI tools used by team members for slides, editing, or troubleshooting.)*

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

### 4. `[Add entry from your live measurement run / report review]`
- Document any prompt adjustment, task ambiguity, or claim in `REPORT.md` / `slides.pdf` that you changed or rejected after inspecting raw logs in `results/runs/`.

