---
id: "263"
title: "Kiro copies of delivery-dashboard and orchestrate link into a code-review skill the installer refused to write"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "deploy.mjs audit has no 'installed resource missing' finding for ~/.kiro/skills when a foreign code-review directory exists"
  - "Foreign directories are still preserved, never overwritten"
  - "A deployer fixture covers a cross-skill link into a refused skill"
tags: ["kind:bug", "stream:tooling"]
---
Found in the 2026-11-06 sync. ~/.kiro/skills has six foreign directories (code-review, data-modeling, grill-with-docs, handoff, adopt-project, init-project) that the deployer refuses to replace. delivery-dashboard/SKILL.md and orchestrate/references/reviewer-brief.md link to ../code-review/references/visual-critics.md, so in Kiro they resolve to the foreign code-review, which lacks that file; audit reports 'installed resource missing'. Options: project cross-skill resources into the linking skill's copy, or make the deployer report the dependency at install time. Related: ticket 87 (setup-repo links shadowing handoff/grill-me), ticket 130 (shared user-managed duplicates); see [distribution maintenance](../docs/agents/distribution-maintenance.md).

## Acceptance criteria

- [x] `deploy.mjs` audit has no `installed resource missing` finding for `~/.kiro/skills` when a foreign `code-review` directory exists
- [x] Foreign directories are still preserved, never overwritten
- [x] A deployer fixture covers a cross-skill link into a refused skill

## Resolution (2026-12-03)

done: projected cross-skill links into .resources-<pack> on foreign-dir refusal and synced deployer to tkt

### Verification
1. ✓ deploy.mjs audit has no 'installed resource missing' finding for ~/.kiro/skills when a foreign code-review directory exists — "Commits e3a2913 & 5e42965 (grey-matter), bbb2d98 (tkt tools/deploy.mjs + deployer-vendor.json): installRoot projects transitive refused-skill links across installedFiles+sharedFiles into .resources-<pack> while preserving foreign dirs and empty-install idempotency. deploy.test.mjs + deploy-validation.test.mjs 75/75 pass; tkt check-tools.mjs 59/59 pass; gate verdict pre-merge: PASS (2 of 2 selected check(s) ran and passed)."
2. ✓ Foreign directories are still preserved, never overwritten — "(no evidence)"
3. ✓ A deployer fixture covers a cross-skill link into a refused skill — "(no evidence)"
