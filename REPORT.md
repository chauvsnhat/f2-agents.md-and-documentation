Repository: https://github.com/chauvsnhat/f2-agents.md-and-documentation

# Measuring the Impact of `AGENTS.md` on First-Attempt Pass Rate and Input Token Cost

**Team:** `23120068-23120069-23120078` · **Topic:** F2 (`AGENTS.md` and documentation written for agents)

## 1. Research Question
Compared with a repository without `AGENTS.md`, how much does adding a concise `AGENTS.md` change the first-attempt test pass rate (%) across 10 fixed web-app coding tasks, and how many extra input tokens per task (tokens) does it add?

## 2. Experimental Setup
- **Target Repository (`benchmark-app/`):** OrderDesk, a TypeScript web application using React `19.0.0`, Vite `6.4.6`, Hono `4.7.x`, Zod `3.24.x`, and Vitest `3.2.7` on Node.js `v22.14.0` with `pnpm 10.32.1`.
- **Model & SDK:** Official `@google/genai` SDK (`1.52.0`), single-turn `generateContent` with `temperature = 0.2`, `maxOutputTokens = 8192`, and strict JSON `responseSchema` (`{ files: [{ path, content }] }`). Model: `[FILL: exact model ID used, e.g. gemini-3.8-flash]`.
- **Machine:** `[FILL: CPU, RAM, OS version]`.
- **Tasks (10 fixed):** 4 backend API routes (`task-01` coupons, `task-02` cancel order, `task-03` pagination/filter, `task-09` atomic checkout), 2 shared pure-logic modules (`task-04` integer-cents cart math, `task-05` UTC daily revenue), and 4 React components (`task-06` `ProductFilterBar`, `task-07` `OrderCard`, `task-08` `CheckoutForm`, `task-10` `RevenueSummary`).
- **Held Fixed Across Conditions:** Identical model ID, temperature, system instruction, JSON output schema, repository file tree, full `benchmark-app/src/**` source contents, 10 task prompts, and 10 hidden Vitest grading suites.

## 3. Baseline vs. Change
- **Baseline (`baseline`):** Prompt includes system instruction + repo file tree + all files under `benchmark-app/src/` + task prompt. No `AGENTS.md`.
- **Change (`treatment`):** Identical prompt with `benchmark-app/AGENTS.md` (36 lines) prepended. It documents project layout, commands, and 6 repo-wide conventions (HTTP `ok()`/`fail()` envelope, `requireSession` via `x-user-id`, Zod validation + error codes, integer-cents math, UTC date helpers, and `cn()`). It contains zero task-specific hints or test expectations.

## 4. Results (5 Runs, Replay-Verified)
> Replace placeholders below strictly from `results/summary.json` after running `pnpm measure:live` and verifying with `pnpm measure`.

| Condition | Pass Rate Median (%) | Pass Rate Min–Max (IQR) | Input Tokens / Task Median | Input Tokens Min–Max |
| --- | ---: | --- | ---: | --- |
| Baseline (no `AGENTS.md`) | `[FILL]%` | `[FILL]–[FILL]% (IQR [FILL])` | `[FILL]` | `[FILL]–[FILL]` |
| Treatment (`with AGENTS.md`) | `[FILL]%` | `[FILL]–[FILL]% (IQR [FILL])` | `[FILL]` | `[FILL]–[FILL]` |
| **Delta (Treatment − Baseline)** | **`[FILL] pp`** | — | **`[FILL] tokens`** | — |

### Per-Task Breakdown & Failure Modes
`[FILL: Summarize which tasks differed between baseline and treatment using results/summary.json -> perTask and raw errorSummary logs in results/runs/.]`

## 5. Recommendation & When Not to Use `AGENTS.md`
- **When to use:** `[FILL based on observed numbers — e.g., when a codebase enforces non-default conventions such as custom HTTP envelopes, header-based auth, or UTC/integer-cents rules.]`
- **When NOT to use:**
  1. Small or standard-scaffold projects where framework defaults already match expectations (adds fixed token overhead every turn for zero pass-rate gain).
  2. Bloated `AGENTS.md` files (>150 lines) that dilute instruction attention and multiply input token cost on multi-turn agent loops.
  3. Rapidly shifting rules that are not maintained alongside code changes, turning `AGENTS.md` into stale misleading instructions.

## 6. Limits of This Measurement
1. **Single-turn evaluation:** Multi-turn coding agents with file-read and test-running tools can recover from first-attempt convention errors or read fewer files when `AGENTS.md` is present, changing both pass rate and net token count.
2. **Small synthetic codebase & 10 tasks:** Results on a ~12-file repo may not generalize linearly to large production monorepos.
3. **Single model & temperature:** Tested on one Gemini Flash model at `temperature = 0.2`.

## 7. Sources
1. AGENTS.md Open Specification — https://agents.md/ and https://github.com/agentsmd/agents.md (Checked: `[YYYY-MM-DD]`)
2. Google Gemini API Models Documentation — https://ai.google.dev/gemini-api/docs/models (Checked: `[YYYY-MM-DD]`)
3. Google GenAI JS/TS SDK (`@google/genai`) & Structured Outputs — https://ai.google.dev/gemini-api/docs/structured-output (Checked: `[YYYY-MM-DD]`)
4. Vitest Documentation — https://vitest.dev/ (Checked: `[YYYY-MM-DD]`)
5. Hono Documentation — https://hono.dev/ (Checked: `[YYYY-MM-DD]`)

