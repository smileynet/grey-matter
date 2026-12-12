---
id: "303"
title: "Run release commands through symlinked paths and clarify Kimi updates"
status: done
blocked_by: []
validation_criteria:
  - "Test symlinked invocation, synchronize shared tooling with tkt and distinguish registration from Update."
tags: ["stream:tooling"]
---
## Source
Owner-approved tkt 0.5.0 release follow-up, 2026-12-12. See grey-matter release contract and docs/plan.md.

## Acceptance criteria
- [x] Test symlinked invocation, synchronize shared tooling with tkt and distinguish registration from Update.

## Resolution (2026-12-12)

done: fixed release entry points across both projects and documented the Kimi Update step.

### Verification
1. ✓ Test symlinked invocation, synchronize shared tooling with tkt and distinguish registration from Update. — "verdict pre-merge: PASS (2 of 2 selected check(s) ran and passed). Regression failed before with exit 0 and passed after with exit 1. 28 entrypoint and syntax tests passed. Vendor check matched 22 files."
