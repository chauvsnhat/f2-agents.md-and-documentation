# Does Adding `AGENTS.md` Improve First-Attempt Coding Task Pass Rate?

**Course:** CSC13114 — Advanced Web Application Development (CQ2023/3)  
**Team:** `23120068-23120069-23120078` · **Topic:** F2 (`AGENTS.md` and documentation written for agents)

**Research Question:**  
Compared with a repository without `AGENTS.md`, how much does adding a concise `AGENTS.md` change the first-attempt test pass rate (%) across 10 fixed web-app coding tasks, and how many extra input tokens per task (tokens) does it add?

---

## Repository Layout

- `benchmark-app/` — Target TypeScript web application (`OrderDesk`: React 19 + Vite + Hono + Zod + Vitest)
- `benchmark-app/AGENTS.md` — Concise repository guide (24 lines) included **only** in the treatment prompt
- `tasks/tasks.json` — 10 fixed web-app coding tasks (API endpoints, integer-cents money math, UTC analytics, React UI components)
- `tasks/tests/` — 10 independent Vitest suites used to grade first-attempt outputs
- `harness/` — Single-turn `@google/genai` runner, isolated sandbox verifier, and stats aggregator
- `results/` — Raw recorded JSON logs (`results/runs/run-<1..5>/<baseline|treatment>/task-<01..10>.json`) and aggregated `summary.json` / `summary.csv`

---

## Prerequisites

- **Node.js:** `>= 22.14.0`
- **pnpm:** `>= 10.x` (if not installed globally: `corepack enable` or `npm install -g pnpm`)

---

## Quick Start (From Fresh Clone to `measure`)

```bash
git clone https://github.com/chauvsnhat/f2-agents.md-and-documentation.git
cd f2-agents.md-and-documentation
pnpm install
```

### 1. Verify the target app and harness tests

```bash
pnpm app:test
pnpm app:build
pnpm harness:test
```

### 2. Re-run the measurement in Replay Mode (default — no API key required)

```bash
pnpm measure
```

What `pnpm measure` does:
1. Reads all recorded raw Gemini API logs from `results/runs/`.
2. Recomputes input/output token counts directly from `usageMetadata.promptTokenCount` in each raw log.
3. Applies each recorded `generatedFiles` output onto a fresh isolated copy of `benchmark-app/` and executes the corresponding real Vitest suite (`tasks/tests/task-XX.test.ts[x]`).
4. Prints per-run and aggregated Median / Min–Max / IQR statistics, and updates `results/summary.json` and `results/summary.csv`.

*(You can also run `npm run measure` — it invokes the same replay script.)*

---

## Running Live Measurements (Requires `GEMINI_API_KEY`)

To re-run live calls against the Gemini API (default 5 runs × 2 conditions × 10 tasks = 100 API calls):

```bash
cp .env.example .env
# Edit .env and set GEMINI_API_KEY=...  (measure:live loads .env automatically)
pnpm measure:live
```

The logs committed in `results/runs/` were recorded on 2026-12-18 with:

```bash
pnpm measure:live -- --runs 5 --thinking-level LOW --delay-ms 1200 --max-calls 100 --resume
```

(model `gemini-3.8-flash`, `temperature` 0.2, `maxOutputTokens` 16384). At the model's default thinking level, most responses were cut off at the output cap; see `REPORT.md` §4.

Useful flags for testing or capping cost:

```bash
# Quick 1-run smoke test on 2 tasks
pnpm measure:live -- --runs 1 --tasks task-01,task-04

# Custom model, delay (ms), resume interrupted run, and hard API call cap
pnpm measure:live -- --model gemini-3.8-flash --runs 5 --delay-ms 1200 --max-calls 100 --resume

# Output cap (includes thinking tokens) and a fixed thinking level for both conditions
pnpm measure:live -- --max-output-tokens 16384 --thinking-level LOW

# Print all CLI flags
pnpm measure -- --help
```

Every raw log records `finishReason`, `maxOutputTokens`, `thinkingLevel`, and `usageMetadata.thoughtsTokenCount`. A response that stops with `finishReason: "MAX_TOKENS"` was cut off and is graded as a failure; `summary.json` / `summary.csv` count these per run (`truncatedResponses`) and per task (`baselineTruncated` / `treatmentTruncated`). `--resume` refuses to mix logs recorded with a different model, temperature, output cap, or thinking level.

