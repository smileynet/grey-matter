---
id: "307"
title: "Define shared skill intent and test discovery across harnesses"
status: in_progress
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

- [ ] Pin b28e2de and reproduce the 34 implicit and 17 explicit-only inventory. Exercise old and renamed fixtures independently for names-first and description-visible catalogs.
- [ ] Cover positive, negative, ambiguous, explicit-only, pending-job and unknown-model cases. Declare allowed selections and observable success oracles. Offline results never claim live selection.
- [ ] Freeze 12 sessions per skill, surface, model configuration and change with per-session and aggregate caps. Test scoring of repeated wins, clean and mixed baselines, mixed B results, regressions, missing receipts and incomplete pairs.
