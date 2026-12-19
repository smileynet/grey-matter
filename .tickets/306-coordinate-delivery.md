---
id: "306"
title: "Rename orchestrate to coordinate-delivery while preserving grey-matter installs"
status: in_progress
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

- [ ] Inventory active callers, global cues, sidecars, indexes, Kiro Crew inventory, Kimi tests, packaged links and generated commands. Only allow historical references and documented migration examples to retain the old invocation.
- [ ] Check clean install, old-to-new upgrade and fresh-session catalogs for one coordinate-delivery entry. Exercise direct-checkout and copied installs. Preserve foreign files, stop on collisions or locks and report incomplete targets.
- [ ] Run #307 fixtures on the built and installed catalogs. Block rollout on unexplained drift. Demonstrate rollback to the policy-protected predecessor and run package, syntax, invocation and link checks. Claim compatibility only.
