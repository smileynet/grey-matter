---
id: "307"
title: "Define shared skill intent and test discovery across harnesses"
status: open
blocked_by: []
validation_criteria:
  - "Record the discovery baseline of 34 implicit and 17 explicit-only skills at the audited revision and detect future catalog drift."
  - "Positive, ambiguous, negative and explicit-only fixtures cover names-first and description-visible discovery, including model selection versus ticket coordination."
  - "A reproducible offline run checks policy and packaged references, distinguishes fixture checks from observed selections and handles unknown models with the portable workflow."
tags: ["stream:skills-review", "triage:ready-for-agent", "kind:enhancement"]
---
## What to build

Keep a single portable outcome, scope, invocation boundary, replanning rule and proof of completion per pilot. Use writing-for-agents, diagnosing-bugs, prototype and delivery coordination. Separate host controls from evidence-backed model advice. Support the old and new delivery names in fixtures during migration. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [ ] Record the discovery baseline of 34 implicit and 17 explicit-only skills at the audited revision and detect future catalog drift.
- [ ] Positive, ambiguous, negative and explicit-only fixtures cover names-first and description-visible discovery, including model selection versus ticket coordination.
- [ ] A reproducible offline run checks policy and packaged references, distinguishes fixture checks from observed selections and handles unknown models with the portable workflow.
