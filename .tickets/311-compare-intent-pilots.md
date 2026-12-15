---
id: "311"
title: "Compare the three harness pilots and expand proven adaptations"
status: open
blocked_by: ["308", "309", "310"]
validation_criteria:
  - "Compare actual routing, false triggers, acceptance evidence, outstanding work, worker counts, elapsed time and available usage across all pilots. Separate failures from unsupported, skipped and denied runs."
  - "Reject authority, evidence or explicit-only regressions. Record decisions and expand only measured improvements with a rollback path."
  - "Map affected fixtures to future harness changes and verify the revised packages and installed references."
tags: ["stream:test-verification", "triage:ready-for-agent", "kind:enhancement"]
---
## What to build

Use matched outcomes and portable baselines to decide which adaptations to keep, revise or drop. Tie future version changes to focused reruns and preserve existing defaults for inconclusive cases. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [ ] Compare actual routing, false triggers, acceptance evidence, outstanding work, worker counts, elapsed time and available usage across all pilots. Separate failures from unsupported, skipped and denied runs.
- [ ] Reject authority, evidence or explicit-only regressions. Record decisions and expand only measured improvements with a rollback path.
- [ ] Map affected fixtures to future harness changes and verify the revised packages and installed references.
