---
id: "304"
title: "Require the Kimi package validator in release verification"
status: done
blocked_by: []
validation_criteria:
  - "Route Kimi archives to their own validator, record tool identity, fail closed without it and keep installation checks separate."
tags: ["stream:tooling"]
---
## Source
Owner-approved tkt 0.5.0 release follow-up, 2026-12-12. See grey-matter release contract and docs/plan.md.

## Acceptance criteria
- [x] Route Kimi archives to their own validator, record tool identity, fail closed without it and keep installation checks separate.

## Resolution (2026-12-12)

done: routed Kimi to the explicitly supplied plugin-builder validator and recorded the validator digest and package-only scope. Missing validator blocks release.

### Verification
1. ✓ Route Kimi archives to their own validator, record tool identity, fail closed without it and keep installation checks separate. — "verdict pre-merge: PASS (2 of 2 selected check(s) ran and passed). 85 focused tests passed including absent, failed and successful validator fixtures. Sync check matched 22 files. Live validation remains outstanding under tkt 300."
