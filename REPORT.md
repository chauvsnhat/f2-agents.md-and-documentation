Repository: https://github.com/chauvsnhat/f2-agents.md-and-documentation

# Measuring the Impact of `AGENTS.md` on First-Attempt Pass Rate and Input Token Cost

**Team:** `23120068-23120069-23120078` · **Topic:** F2 (`AGENTS.md` and documentation written for agents)

## 1. Research Question
Compared with a repository without `AGENTS.md`, how much does adding a concise `AGENTS.md` change the first-attempt test pass rate (%) across 10 fixed web-app coding tasks, and how many extra input tokens per task (tokens) does it add?

## 2. Experimental Setup
- **Target Repository (`benchmark-app/`):** OrderDesk, a TypeScript web application (15 files under `src/`) using React `19.3.1`, Vite `6.4.6`, Hono `4.13.23`, Zod `3.25.76`, and Vitest `3.2.7` (installed versions), run on Node.js `v25.1.0` with `pnpm 11.5.2`.
- **Model & SDK:** `gemini-3.8-flash` (listed as Stable in the Gemini models docs), called through the official `@google/genai` SDK (`1.52.0`): single-turn `generateContent` with `temperature = 0.2`, `maxOutputTokens = 16384`, thinking level `LOW` (same for both conditions), and a strict JSON `responseSchema` (`{ files: [{ path, content }] }`). Every raw log records model, temperature, `maxOutputTokens`, thinking level and `finishReason`.
- **Machine:** Intel Core i5-13500H, 16 GB RAM, Windows 11 Home Single Language (10.0.26300).
- **Runs:** 5 runs × 2 conditions × 10 tasks = 100 API calls, recorded on 2026-12-18 into `results/runs/`. 0 of 100 responses were truncated (`finishReason = STOP` for all).
- **Tasks (10 fixed):** 4 backend API routes (`task-01` coupons, `task-02` cancel order, `task-03` pagination/filter, `task-09` atomic checkout), 2 shared pure-logic modules (`task-04` integer-cents cart math, `task-05` UTC daily revenue), and 4 React components (`task-06` `ProductFilterBar`, `task-07` `OrderCard`, `task-08` `CheckoutForm`, `task-10` `RevenueSummary`).
- **Held Fixed Across Conditions:** Identical model ID, temperature, system instruction, JSON output schema, repository file tree, full `benchmark-app/src/**` source contents, 10 task prompts, and 10 hidden Vitest grading suites.

## 3. Baseline vs. Change
- **Baseline (`baseline`):** Prompt includes system instruction + repo file tree + all files under `benchmark-app/src/` + task prompt. No `AGENTS.md`.
- **Change (`treatment`):** Identical prompt with `benchmark-app/AGENTS.md` (24 lines) prepended. It documents project layout, commands, and 6 repo-wide conventions (HTTP `ok()`/`fail()` envelope, `requireSession` via `x-user-id`, Zod validation + error codes, integer-cents math, UTC date helpers, and `cn()`). It contains zero task-specific hints or test expectations.

## 4. Results (5 Runs, Replay-Verified)
All numbers below come from `results/summary.json`. `pnpm measure` re-grades the 100 recorded responses with Vitest, without calling the API, and reproduces the same summary.

| Condition | Pass Rate Median (%) | Pass Rate Min–Max (IQR) | Input Tokens / Task Median | Input Tokens Min–Max |
| --- | ---: | --- | ---: | --- |
| Baseline (no `AGENTS.md`) | 80% | 80–90% (IQR 0) | 4,897 | 4,897–4,897 |
| Treatment (`with AGENTS.md`) | 100% | 90–100% (IQR 0) | 5,585 | 5,585–5,585 |
| **Delta (Treatment − Baseline)** | **+20 pp** | — | **+688 tokens (+14%)** | — |

Per-run pass counts: baseline 8, 9, 8, 8, 8 of 10 (41/50); treatment 10, 10, 10, 9, 10 of 10 (49/50). Input tokens do not vary between runs because the prompt is fixed; the +688 tokens are the cost of the `AGENTS.md` text itself. Output size was similar in both conditions (about 6.4k–6.9k output tokens per 10-task run).

### Per-Task Breakdown & Failure Modes
Eight of the ten tasks passed 5/5 in both conditions. The whole difference comes from two backend tasks, and each failure maps to one documented convention:

| Task | Baseline | Treatment | What went wrong |
| --- | ---: | ---: | --- |
| `task-01` coupons API | 0/5 | 5/5 | No baseline response used `requireSession` on `POST /api/coupons`, so a request without `x-user-id` was not rejected with `401 UNAUTHORIZED`. The prompt only says "follow all repository conventions for … authentication"; the middleware exists in the source, but only `AGENTS.md` rule 2 says mutating routes must use it. All 5 treatment responses used it. |
| `task-03` orders filter/pagination | 1/5 | 4/5 | Four baseline responses invented their own error codes (`BAD_REQUEST`, `INVALID_QUERY`, `INVALID_STATUS`/`INVALID_PAGE`) instead of `VALIDATION_ERROR`. All 5 treatment responses used `VALIDATION_ERROR`. The one treatment failure (run 4) had correct endpoint logic but rewrote the existing imports from `"../lib/http.ts"` to bare `"lib/http.ts"`, so the test file could not resolve the module and 0 tests ran, even though `AGENTS.md` rule 6 asks for relative imports. |

### Was the Deciding Rule Visible Without `AGENTS.md`?
Whether `AGENTS.md` helped depended on whether the rule a test checks was already visible to the model in the source or the task prompt:

| Rule | Visible in `src/`? | Visible in the task prompt? | Baseline |
| --- | --- | --- | ---: |
| Mutating routes use `requireSession` | Defined in `src/middleware/auth.ts`, but no existing route uses it | `task-02` ("only the owner … authenticated `userId`") and `task-09` ("`userId` from session") imply a logged-in user; `task-01` does not | `task-02` 5/5, `task-09` 5/5, `task-01` **0/5** |
| Zod errors → `400 VALIDATION_ERROR` | The string appears nowhere in `src/` | `task-09` names it; `task-01` and `task-03` do not | `task-09` 5/5, `task-01` used it 5/5 unprompted, `task-03` **1/5** |
| Integer cents, UTC dates, `cn()` | Helpers in `src/lib/` (`applyDiscountCents`, `formatCents`, `toUtcDateKey`, `formatUtcDate`, `cn`) | `task-04`, `05`, `07`, `09`, `10` mention cents or UTC | 5/5 on every task |

So the whole +20 pp comes from the two cases where the deciding rule was stated in neither the source nor the prompt: an auth check that nothing in `task-01` called for, and an error code that `task-03` never named. There the baseline could only guess; it guessed `VALIDATION_ERROR` correctly in all 5 `task-01` responses but in only 1 of 5 `task-03` responses. The gap therefore measures the value of writing down a rule that is otherwise unstated, not whether `AGENTS.md` helps a model read code it can already see. Where the source or the prompt showed the rule, the baseline passed 5/5 and `AGENTS.md` only added tokens. `AGENTS.md` also did not prevent an unrelated mistake (the broken import paths in run 4).

### A Measurement Issue We Caught First
A 2-task trial at the model's default thinking level (before the full run) hit `finishReason = MAX_TOKENS` on 3 of 4 calls: about 15.7k of the 16,384 output tokens went to thinking, the JSON answer was cut off, and the harness graded it as a failure. With that setting, the pass-rate gap would mostly have measured which condition got truncated, not the effect of `AGENTS.md`. We therefore fixed thinking at `LOW` for both conditions; in the full run, 94 of 100 calls used 0 thinking tokens and the other 6 (all baseline) used 1.0k–6.1k, and no response was truncated. The trial logs were kept out of `results/` because they used different settings.

## 5. Recommendation & When Not to Use `AGENTS.md`
- **When to use:** when the codebase has rules an agent cannot infer from nearby code: which routes need which middleware, a fixed set of error codes, a custom response envelope. In our runs a 24-line file cost +688 input tokens per task (+14%) and raised the median first-attempt pass rate from 80% to 100%; every recovered task was one where the deciding rule was written in `AGENTS.md` and not stated in the prompt. Keep it short and limited to such rules.
- **When NOT to use (or not to expect a gain):**
  1. Small or standard-scaffold projects where framework defaults already match expectations: here 8 of 10 tasks passed 5/5 without `AGENTS.md`, so for those tasks the file was pure token overhead, paid on every call.
  2. Long `AGENTS.md` files: the whole file is sent on every call, so its token cost grows with its length and is paid again on every turn of a multi-turn agent loop. We measured only our 24-line file (+14% input tokens); we did not test whether longer files also lower the pass rate.
  3. Rapidly shifting rules that are not maintained alongside code changes, turning `AGENTS.md` into stale misleading instructions.

## 6. Limits of This Measurement
1. **Single-turn evaluation:** Multi-turn coding agents with file-read and test-running tools can recover from first-attempt convention errors or read fewer files when `AGENTS.md` is present, changing both pass rate and net token count.
2. **Small synthetic codebase & 10 tasks:** Results on a 15-file repo may not generalize linearly to large production monorepos. The +20 pp gap rests on 2 tasks; with 10 tasks, one task changing its outcome moves the pass rate by 10 pp.
3. **Single model, temperature and thinking level:** Tested on `gemini-3.8-flash` only, at `temperature = 0.2` and thinking level `LOW`. With more thinking the model might infer the conventions from the code without `AGENTS.md`; we did not test that, because at the default level most responses were truncated (§4).
4. **The same team wrote the conventions, `AGENTS.md` and the tests:** the hidden tests check exactly the conventions `AGENTS.md` documents, which favours the treatment. In `task-01` and `task-03` the deciding rule was not shown anywhere else (§4), so the baseline had to guess it; the gap shows what writing down an unstated rule is worth, not how well `AGENTS.md` helps when the code already shows the rule. We did not run the reverse check (the same tasks on a codebase where an existing route already uses `requireSession` and returns `VALIDATION_ERROR`). `AGENTS.md` holds no task-specific hints, but a codebase whose unwritten rules differ from its documented ones would show a smaller effect.
5. **Small spread:** IQR is 0 in both conditions because 4 of 5 runs gave the same score; 5 runs is too few to estimate run-to-run variance precisely.

## 7. Sources
1. AGENTS.md — https://agents.md/ (Checked: 2026-12-18). "A simple, open format for guiding coding agents"; placed at the repository root as plain Markdown; the closest file to the edited code takes precedence.
2. Gemini API models — https://ai.google.dev/gemini-api/docs/models (redirects to aistudio.google.com/docs/models; checked: 2026-12-18). Lists `gemini-3.8-flash` as Stable.
3. Gemini API structured output — https://ai.google.dev/gemini-api/docs/structured-output (redirects to aistudio.google.com/docs/structured-output; checked: 2026-12-18). Models can be configured to return responses that follow a given JSON Schema.
4. Gemini API thinking — https://ai.google.dev/gemini-api/docs/thinking (redirects to aistudio.google.com/docs/thinking; checked: 2026-12-18). Documents the thinking level setting (`low`, `medium`, `high` for `gemini-3.8-flash`) and that response pricing is the sum of output and thinking tokens.
5. Vitest — https://vitest.dev/ (Checked: 2026-12-18). "A Vite-native testing framework."
6. Hono — https://hono.dev/ (Checked: 2026-12-18). "A small, simple, and ultrafast web framework built on Web Standards."

