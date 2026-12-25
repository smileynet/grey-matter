---
id: "320"
title: "Align grey-matter with tkt 0.6.0"
status: in_progress
blocked_by: []
priority: high
validation_criteria:
  - "Release docs and plan no longer treat tkt 0.5.0 as a candidate"
  - "tkt-conventions describes the 0.6.0 behavior for forced closes, stale claims, notes and reservations"
  - "triage and orient commands work as written on installed 0.4.0 and draft 0.6.0"
  - "verify-tkt-usage passes against both executables"
tags: ["stream:tooling", "kind:enhancement"]
assignee: "claude"
---
## What to build

tkt dropped the unpublished 0.5.0 on 2026-12-25 (tkt #300-302 notes) and 0.6.0 is the next release. Update the release docs, plan and ticket conventions to match, and fix the two skill commands that testing against draft f00fedf showed do not work: triage closes wontfix tickets with a command the close gate refuses, and orient releases a stale claim without clearing its assignee, which keeps it hidden from other agents.

Publication of either product is out of scope.

## Acceptance criteria

- [ ] Release docs and plan name tkt 0.6.0 as the next tkt release and record 0.5.0 as dropped.
- [ ] tkt-conventions covers forced closes, stale claims, notes and reservations.
- [ ] triage and orient commands work as written on both executables.
- [ ] verify-tkt-usage passes against both executables.