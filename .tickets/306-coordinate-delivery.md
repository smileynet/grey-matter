---
id: "306"
title: "Rename orchestrate to coordinate-delivery while preserving grey-matter installs"
status: done
blocked_by: ["307", "312"]
validation_criteria:
  - "Inventory active callers, global cues, sidecars, indexes, Kiro Crew inventory, Kimi tests, packaged links and generated commands. Only allow historical references and documented migration examples to retain the old invocation."
  - "Check clean install, old-to-new upgrade and fresh-session catalogs for one coordinate-delivery entry. Exercise direct-checkout and copied installs. Preserve foreign files, stop on collisions or locks and report incomplete targets."
  - "Run #307 fixtures on the built and installed catalogs. Block rollout on unexplained drift. Demonstrate rollback to the policy-protected predecessor and run package, syntax, invocation and link checks. Claim compatibility only."
tags: ["stream:orchestration", "triage:ready-for-agent", "kind:enhancement"]
assignee: "codex"
---
## What to build

Migrate the user-facing skill as one reversible change while retaining grey-matter, its install identity, existing authority and the delivery contract. Keep historical evidence readable. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [x] Inventory active callers, global cues, sidecars, indexes, Kiro Crew inventory, Kimi tests, packaged links and generated commands. Only allow historical references and documented migration examples to retain the old invocation.
- [x] Check clean install, old-to-new upgrade and fresh-session catalogs for one coordinate-delivery entry. Exercise direct-checkout and copied installs. Preserve foreign files, stop on collisions or locks and report incomplete targets.
- [x] Run #307 fixtures on the built and installed catalogs. Block rollout on unexplained drift. Demonstrate rollback to the policy-protected predecessor and run package, syntax, invocation and link checks. Claim compatibility only.

## Resolution (2026-12-19)

Renamed the skill only at 6673fb3. Recycled isolated archives and fixture roots. Antigravity excluded by request. Kiro Crew package checked offline, activation excluded under existing trust policy. Fresh chat behavior remains for pilots.

### Verification
1. ✓ Inventory active callers, global cues, sidecars, indexes, Kiro Crew inventory, Kimi tests, packaged links and generated commands. Only allow historical references and documented migration examples to retain the old invocation. — "Rewired active references, generated commands, Kimi test, sidecar, router, Crew inventory and linked docs. Script inventory 171/171 and pre-push checks 7/7 passed."
2. ✓ Check clean install, old-to-new upgrade and fresh-session catalogs for one coordinate-delivery entry. Exercise direct-checkout and copied installs. Preserve foreign files, stop on collisions or locks and report incomplete targets. — "Clean, upgrade, rollback to bd88d75 and re-upgrade verified in isolated roots. Foreign marker preserved on dry run. Fresh file checks found only coordinate-delivery in Codex, ZCode and three copied roots. All 274 Codex skill files matched."
3. ✓ Run #307 fixtures on the built and installed catalogs. Block rollout on unexplained drift. Demonstrate rollback to the policy-protected predecessor and run package, syntax, invocation and link checks. Claim compatibility only. — "verdict pre-merge: PASS (5 of 5 selected check(s) ran and passed; committed HEAD only, uncommitted changes not checked). Catalog tests 7/7 each on clean, migrated and Crew roots. Skill scripts 136 passed, Windows termination escalation skipped."
