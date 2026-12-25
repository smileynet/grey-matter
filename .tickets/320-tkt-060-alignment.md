---
id: "320"
title: "Align grey-matter with tkt 0.6.0"
status: done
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

- [x] Release docs and plan name tkt 0.6.0 as the next tkt release and record 0.5.0 as dropped.
- [x] tkt-conventions covers forced closes, stale claims, notes and reservations.
- [x] triage and orient commands work as written on both executables.
- [x] verify-tkt-usage passes against both executables.

## Resolution (2026-12-25)

done: release docs and plan retire tkt 0.5.0 for 0.6.0; tkt-conventions covers forced closes, stale claims, notes, mixed versions and reservations; triage cancels wontfix tickets and orient releases stale claims with unclaim. Commit fec1ad7

### Verification
1. ✓ Release docs and plan no longer treat tkt 0.5.0 as a candidate — "release-contract, release-publication, release-staging and plan.md updated in fec1ad7; the drop is recorded by the owner in tkt #300-302"
2. ✓ tkt-conventions describes the 0.6.0 behavior for forced closes, stale claims, notes and reservations — "tkt-conventions.md Lifecycle, Claiming and Ticket numbers sections updated in fec1ad7; forced-close refusal observed on f00fedf"
3. ✓ triage and orient commands work as written on installed 0.4.0 and draft 0.6.0 — "cancel --reason wontfix run on f00fedf; unclaim --older-than 24h --apply run on 0.4.0 (9cefd0e) and f00fedf in throwaway repos: assignee cleared, ticket visible to another agent"
4. ✓ verify-tkt-usage passes against both executables — "verify-tkt-usage.mjs: pass, 96 tkt-pack and 31 grey-matter commands, 0 findings, on both executables; verdict pre-merge PASS 2 of 2, pre-push PASS 6 of 6"
