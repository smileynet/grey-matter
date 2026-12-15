# Adversarial review of proposal 26

Reviewed 2026-12-15. Starting point [b28e2de](https://github.com/smileynet/grey-matter/tree/b28e2de). Scope is the [plan](../proposals/26-shared-skill-intent.md), supporting research and open tickets. A pass here assesses the plan. Implementations and model trials need their own evidence.

## What changed

| Round | Evidence and challenge | Disposition |
|---|---|---|
| 1 | Standards, spec and Fable challenged the ordering. Original plan line 26 gave the rename “None” under blockers. Default deploy reaches Antigravity preflight when the home directory exists (scripts/deploy.mjs lines 617, 662–665, 852 at the starting revision). | Added #312 before #306. Keep offline #307 independent. No work computer was probed. |
| 1 | Spec and Fable found that the original lines 29–30 let two pilots run immediately after #307. The third required #306 too. | All three use the same post-rename catalog. The rename earns compatibility acceptance only. |
| 2 | The two local critics and Fable challenged the undefined baseline and units of measurement. A two-order comparison cannot credit an adaptation if the baseline already passed one run. | #307 defines the oracle and fixture tests. #306 checks real metadata against those fixtures. #311 rejects incomplete comparisons. The budget unit is a session, with separate turn, time and aggregate ceilings. |
| 3 | Carbon challenged GUI assumptions and the use of separate checkouts with shared global plugins. The independent [documentation audit](antigravity-orchestrator-20261215-audit.md) confirms configurable roles and distinct workspace options. | #308 records actual approval controls. Isolate profiles or serialize and prove restoration. Preserve work before teardown. No assumption that a CLI button, a transcript identity field or a specific cleanup behavior exists. |
| 4 | Both local critics passed the revised plan. The Carbon review passed the approval, pairing and isolation checks. Fable identified a copied personal profile with no competing work marker as a remaining false acceptance. | Fable made its pass conditional on an explicit mismatch case. #312 now checks a copied profile on a different simulated machine and a separate marker with no binding. Both must report a reason and cause zero Antigravity calls or installation writes. |

**Decision.** Finish the plan review after the focused binding check. The standards findings concerned entry points, upgrade and isolation. The specification findings concerned comparability, absence of evidence and scoring. Existing tickets cover these corrections except for the independent machine prerequisite, now #312. The frontier for this work is #307 and #312. No runtime policy or skill rename has shipped through this review.

## Review limits

Claude Code reported **claude-fable-5-2** in model usage. Antigravity was requested with **gemini-4-carbon-medium** for the usable critique. Its JSON included a successful response without a served-model identity. The initial Carbon High timeout and an unreadable streamed retry were excluded from the evidence. A standalone critique supplies no proof of Carbon/Hydrogen handoffs. No other provider replaced either reviewer.
