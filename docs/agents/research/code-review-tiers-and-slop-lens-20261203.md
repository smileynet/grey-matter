# Code-Review Severity Tiers (#221) and AI-Slop / Erosion Lens (#301) Replay Findings

Date: 2026-12-03
Tickets: `#221` (`code-review-severity-tiers`), `#301` (`code-review-ai-slop-lens`)

## 1. Gap and overlap audit

### Ticket #221 (Severity tiers & blocking evidence bar)

- **Current state:** `skills/engineering/code-review/SKILL.md` separated Standards into hard vs. judgement calls and filed every worthwhile finding as an individual ticket, with no `blocking` / `advisory` / `nit` tiers and no `UNABLE TO REVIEW` fallback (`#92` gap 3). Only `skills/engineering/orchestrate/references/reviewer-brief.md` defined blocking inline (*"a concrete trigger and observable wrong outcome tied to acceptance or material risk"*).
- **Prior art:** Kiro Crew assigns per-finding severity (blocking requires location, quoted evidence, trigger, and consequence; design concerns block only on one-way doors; nits batch into follow-ups). Kiro Crew does X (prior art); grey-matter keeps Standards and Spec as separate axes and defines one shared blocking bar inside `code-review/SKILL.md` that `reviewer-brief.md` references rather than restates.
- **Verdict on gap:** **Partial** — blocking criteria existed only inside `orchestrate/references/reviewer-brief.md`, and neither `code-review` brief classified severity or batched nits.

### Ticket #301 (AI-slop & iterative erosion lens)

- **Overlap check:**
  - `skills/engineering/code-review/references/rubric-app.md` (updated by `#300`, commit `543684e` on 2026-11-25) **already contains** 7 SCBench-inspired iterative-erosion & verbosity smells with `*Flag:*`/`*Skip:*` indicators (*Silent Fallbacks & Error Destruction*, *Lenient Parsing & Silent Auto-Correction*, *Validation Theater*, *Sentinel Values & Boolean Success Flags*, *Narration Comments & Echo Docstrings*, *Redundant Boundary Guards*, *Single-Entry Registry / Constant Factory*), and `rubric-game.md` already activates them on game diffs.
  - `skills/engineering/data-modeling/references/review-lens.md` **already covers** inline flag state machines (`State count`) and defines 5 firing gates (invariant test, advisory-by-default/max 5, repo wins, grounded `file:line`, no over-modeling), though it only fires when a diff obviously alters types or schemas.
  - `Spec` (missing/wrong behaviour) and `#221` (severity bar) are orthogonal; `#222` (design/UX/first-principles lenses) remains separate.
- **Residual gap:** `rubric-app.md` lacked explicit firing gates (requiring a concrete failure trigger and capping advisory noise at 5) and under-specified four SCBench patterns that surfaced in procedural JS scripts: broad empty `catch {}` / fail-open defaults, silent truncation / dropped companion flags, stubbed compatibility shims, and inline flag/string state machines outside formal type definitions.

## 2. Empirical replay results

All arms ran in isolated `research` subagent contexts against frozen patches from real consequential commits:
- **Diff A:** `df92e73` (`gate.mjs verdict`, 148 diff lines; ground-truth review follow-up `07fb5ed`).
- **Diff B:** `c42cfd3` (`serve-hub.mjs` Tailscale inbox spike, 433 diff lines).
- **Diff C:** `5fa9648` (`auto-sync.mjs` + SessionStart hooks, 1,681 diff lines; ground-truth follow-up `10c0e6d`).

### Experiment A (#221): Baseline vs. Tiered brief (Diffs A & B)

| Diff & Arm | Findings (Std / Spec) | Blocking | Advisory | Nit | Blocking FP | Tickets (1/finding vs. nit-batched) |
| --- | --- | --- | --- | --- | --- | --- |
| Diff A Baseline (`df92e73`) | 9 (4 / 5) | n/a | n/a | n/a | n/a | 9 |
| Diff A Tiered (`df92e73`) | 8 (4 / 4) | 2 | 4 | 2 | 0 | 6 + up to 2 batched |
| Diff B Baseline (`c42cfd3`) | 12 (4 / 8) | n/a | n/a | n/a | n/a | 12 |
| Diff B Tiered (`c42cfd3`) | 11 (5 / 6) | 3 | 6 | 2 | 0 | 9 + up to 2 batched |

Notes:
- Every `blocking` finding met the 4-part bar (`file:line`, hunk, trigger, observable wrong outcome): missing test fixtures (`df92e73`), missing `pr` skill update (`df92e73`), missing security tests & header observations (`c42cfd3`), and first-match `text.replace("</body>", inject)` corrupting embedded JSON `<script>` blocks when entry JSON contains `"</body>"` (`c42cfd3`).
- All 3 `gate.mjs` code fixes in ground-truth `07fb5ed` (`dirtyTree` null handling, parallel outcome Sets, `--stdin` scope note) were surfaced cleanly as `advisory`, while doc paragraph formatting stayed `nit`.

### Experiment B (#301): Current `rubric-app.md` vs. Firing-Gate + Residual Slop Extension (Diffs A, B, C)

| Diff | Baseline Findings (`#300` rubric) | Candidate Findings (+ gates & 4 patterns) | Unique Confirmed Beyond Baseline | Candidate FP Rate |
| --- | --- | --- | --- | --- |
| Diff A (`df92e73`) | 4 (4 confirmed) | 2 (2 confirmed) | 0 | 0% (0/2) |
| Diff B (`c42cfd3`) | 4 (4 confirmed) | 5 (5 confirmed) | 1 (`allowedUsers` fail-open on non-array/empty config) | 0% (0/5) |
| Diff C (`5fa9648`) | 7 (6 confirmed, 1 broad) | 6 (6 confirmed; 1 hedged on single-file hook constraint) | 3 (`runPortfolioDeploy` masked audit failure, `--deploy-cmd` silent drop, `getScheduleStatus` stubbed `installed: false` shim) | 0% (0/6) |
| **Total** | **15** | **13** | **4** | **0% (0/13)** |

Notes:
- Candidate's unique Diff C finding on `getScheduleStatus()` returning hardcoded `installed: false` alongside `Register-ScheduledTask` matches the real bug fixed in subsequent commit `10c0e6d`.
- Firing Gates 1–2 suppressed outer-CLI `catch` exits and low-value prose formatting nits without missing any real defect.

## 3. Decisions

- **#221 — Adopt (adapted to grey-matter's two-axis layout):** Add `## Severity and blocking bar` (`blocking | advisory | nit` + `UNABLE TO REVIEW`) to `skills/engineering/code-review/SKILL.md`, update Step 4 prompts and Step 5 nit-batching, and point `skills/engineering/orchestrate/references/reviewer-brief.md` to that single definition.
- **#301 — Adapt in place (no separate duplicate file):** Because `#300` already placed the core SCBench smells in `skills/engineering/code-review/references/rubric-app.md`, adding a second lens file would duplicate rules and inflate context. Instead, sharpen `rubric-app.md`'s `Iterative erosion and verbosity smells` section in place with the 3 firing gates and the 4 proven extensions (`broad catch {} / fail-open defaults`, `silent truncation / dropped companion flags`, `stubbed compatibility shims`, and inline flag state machines).
