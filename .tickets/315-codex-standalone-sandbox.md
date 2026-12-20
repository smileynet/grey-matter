---
id: "315"
title: "Preserve read-only Codex skill access from Windows desktop dispatch"
status: in_progress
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

- [ ] Narrow standalone adapter and launch coverage.
- [ ] Offline regressions and live sandbox positive and negative controls.
- [ ] Drift revalidation and tkt boundary documented.