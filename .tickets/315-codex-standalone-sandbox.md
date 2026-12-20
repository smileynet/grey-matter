---
id: "315"
title: "Preserve read-only Codex skill access from Windows desktop dispatch"
status: done
blocked_by: []
validation_criteria:
  - "Exercise standalone launch paths without changing permissions or other environments."
  - "Verify a real skill read and refused write and cover failure cases."
  - "Verify update detection requests fresh evidence and check tkt for affected dispatch."
tags: ["stream:tooling", "kind:bug"]
assignee: "codex"
---
## What to build

Apply the verified standalone Windows Codex child-environment correction in the harness adapter. Preserve the parent, permissions and other hosts. Recheck on Codex CLI and desktop drift. Audit tkt for matching launches.

## Acceptance criteria

- [x] Narrow standalone adapter and launch coverage.
- [x] Offline regressions and live sandbox positive and negative controls.
- [x] Drift revalidation and tkt boundary documented.

## Resolution (2026-12-20)

Shipped Windows standalone CLI adapter in 702b98c. Recycled isolated fixtures. Confirmed installed Codex bytes and sandbox. tkt uses plugin and catalog calls only, so corrected its manual review guide in 1ae74f9. Antigravity and Kiro Crew activation excluded.

### Verification
1. ✓ Exercise standalone launch paths without changing permissions or other environments. — "Routed critic probe and both model evaluation launchers through the adapter. Focused node --test run passed 49 with nine POSIX-only skips. Windows shim verified marker removal and profile retention. verdict pre-merge: PASS (5 of 5 selected check(s) ran and passed)."
2. ✓ Verify a real skill read and refused write and cover failure cases. — "node codex-standalone.mjs check confirmed a skill read and refused write on source, flat install and Codex cache. Inherited desktop control reproduced missing service. 275 installed Codex files matched. No model calls."
3. ✓ Verify update detection requests fresh evidence and check tkt for affected dispatch. — "harness-versions.mjs --only codex,codex-desktop reported moved and confirmed for CLI 0.179.0 and desktop 26.1215.4371. Offline tests covered upgrade, unchanged, inconclusive and review-removal. tkt launch audit found no runtime adapter requirement."
