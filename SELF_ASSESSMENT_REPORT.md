# Self-Assessment Report

**Team:** `23120068-23120069-23120078`  
**Topic:** F2 — `AGENTS.md` and documentation written for agents

> Update the claimed marks and evidence pointers after completing your live 5-run measurement, `REPORT.md`, `slides.pdf`, and `TALK.md`. Ensure the Total matches the number in `<ID1>-<ID2>-<ID3>_<total>.zip`.

| # | Criterion | Max | Claimed | Evidence |
| --- | --- | ---: | ---: | --- |
| 1 | The question and the baseline | 15 | `[FILL]` | `REPORT.md` §1–§3; `harness/prompt.ts` (`buildTaskPrompt` holds all context identical except `AGENTS.md`) |
| 2 | The measurement re-runs | 30 | `[FILL]` | `README.md`; `pnpm measure` replays `results/runs/run-1..5/` through Vitest and reproduces `results/summary.json` |
| 3 | Findings and recommendation | 20 | `[FILL]` | `REPORT.md` §4–§6 (median + spread, when not to use `AGENTS.md`, measurement limits) |
| 4 | The talk | 15 | `[FILL]` | `TALK.md` (recording link, duration ≤ 8:00, timestamps for all 3 speakers) and `slides.pdf` |
| 5 | Sources and facts | 10 | `[FILL]` | `REPORT.md` §7 (official docs with verified check dates) |
| 6 | `AI-LOG.md` | 10 | `[FILL]` | `AI-LOG.md` (tool list, real Changed/Rejected entries with caught errors) |
| **Total** | | **100** | **`[FILL]`** | |

## What We Did Not Manage
- We evaluated single-turn generation on one model (`gemini-3.8-flash`) at one thinking level (`LOW`), not multi-turn coding agents that can read files and run tests, and not other model families.
- We could not measure the effect at the model's default thinking level: in a trial, most responses were cut off at the 16,384-token output cap, and raising the cap was outside our budget for 100 calls.
- The +20 pp gap comes from 2 of 10 tasks, and 5 runs give an IQR of 0, so the spread estimate is coarse.
- The hidden tests check the same conventions `AGENTS.md` documents, and the same team wrote both.

