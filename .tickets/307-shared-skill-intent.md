---
id: "307"
title: "Define shared skill intent and test discovery across harnesses"
status: done
blocked_by: []
validation_criteria:
  - "Pin b28e2de and reproduce the 34 implicit and 17 explicit-only inventory. Exercise old and renamed fixtures independently for names-first and description-visible catalogs."
  - "Cover positive, negative, ambiguous, explicit-only, pending-job and unknown-model cases. Declare allowed selections and observable success oracles. Offline results never claim live selection."
  - "Freeze 12 sessions per skill, surface, model configuration and change with per-session and aggregate caps. Test scoring of repeated wins, clean and mixed baselines, mixed B results, regressions, missing receipts and incomplete pairs."
tags: ["stream:skills-review", "triage:ready-for-agent", "kind:enhancement"]
assignee: "codex"
---
## What to build

Define the shared outcome, authority, replan and stop conditions and evidence in offline fixtures for four pilot skills. Freeze the portable protocol before live evaluation. Do not change deployed skills or run providers in this ticket. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [x] Pin b28e2de and reproduce the 34 implicit and 17 explicit-only inventory. Exercise old and renamed fixtures independently for names-first and description-visible catalogs.
- [x] Cover positive, negative, ambiguous, explicit-only, pending-job and unknown-model cases. Declare allowed selections and observable success oracles. Offline results never claim live selection.
- [x] Freeze 12 sessions per skill, surface, model configuration and change with per-session and aggregate caps. Test scoring of repeated wins, clean and mixed baselines, mixed B results, regressions, missing receipts and incomplete pairs.

## Resolution (2026-12-18)

Pinned the shared pilot inventory, portable intents and paired offline decision rule in d097149.

### Verification
1. ✓ Pin b28e2de and reproduce the 34 implicit and 17 explicit-only inventory. Exercise old and renamed fixtures independently for names-first and description-visible catalogs. — "b28e2de catalog matched 34 implicit and 17 explicit-only skills. Old and renamed catalogs passed with and without descriptions."
2. ✓ Cover positive, negative, ambiguous, explicit-only, pending-job and unknown-model cases. Declare allowed selections and observable success oracles. Offline results never claim live selection. — "node --test scripts/skill-syntax.test.mjs scripts/skill-intent.test.mjs passed 20/20 including negative, ambiguity, explicit, pending and unknown controls. No live routing inferred."
3. ✓ Freeze 12 sessions per skill, surface, model configuration and change with per-session and aggregate caps. Test scoring of repeated wins, clean and mixed baselines, mixed B results, regressions, missing receipts and incomplete pairs. — "12-slot scorer fixtures rejected invalid pairs and over-budget trials. verdict pre-merge: PASS (2 of 2 selected check(s) ran and passed)"
