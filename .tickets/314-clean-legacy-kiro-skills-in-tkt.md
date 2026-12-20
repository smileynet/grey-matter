---
id: "314"
title: "Clean legacy unowned .kiro/skills in local tkt checkout shadowing grey-matter in Kiro"
status: done
blocked_by: []
validation_criteria:
  - "Decision recorded and applied for gitignored D:\\code\\tkt\\.kiro\\skills (remove legacy crew-research copies or record explicit retention)."
  - "node tools/deploy.mjs audit in D:\\code\\tkt reports no Kiro duplicate-skill findings for adopt-project, code-review, data-modeling, grill-with-docs, handoff, and init-project."
tags: ["stream:migration", "type:chore", "triage:ready-for-human"]
---
## What to build

Running `node tools/deploy.mjs audit --strict` in `D:\code\tkt` reports 49 unowned directories inside the gitignored local folder `D:\code\tkt\.kiro\skills`, causing Kiro to see 6 skills twice when `D:\code\tkt` is open (shadowing `grey-matter` copies in `~\.kiro\skills`):

- Unowned directory: `D:\code\tkt\.kiro\skills` (49 directories, gitignored via `.kiro/` — legacy `crew-research` skill copies: `adopt-project`, `adr-authoring`, `agents-md-authoring`, `architecture-deepening`, `changelog-discipline`, `cheatsheet`, `code-review`, `coding-plan-limits`, `data-modeling`, `deployment-safety`, `diagrams`, `dispatch-review`, `docs-audit`, `enforcement-hierarchy`, `eval-criteria`, `feedback-loop-debugging`, `git-protocol`, `grill-with-docs`, `guidance-sync`, `handoff`, `image-handling`, `init-project`, `mcp-partitioning`, `mise-helper`, `multi-agent-validation`, `plan-prereqs`, `planning-cycles`, `project-cleanup`, `project-conventions`, `project-winddown`, `prose-check`, `read-handoff`, `readme-writing`, `recall`, `release-protocol`, `research-methodology`, `research-output`, `review-new-work`, `script-authoring`, `skill-authoring`, `spec-driven-development`, `study-all-references`, `study-reference`, `subagent-reliability`, `testing-guide`, `update-proposal`, `verification-protocol`, `vertical-slice-planning`, `writing-style`).
- Kiro duplicate findings (6 skills): `adopt-project`, `code-review`, `data-modeling`, `grill-with-docs`, `handoff`, `init-project` (`~\.kiro\skills` + `D:\code\tkt\.kiro\skills`).

This is closely related to ticket `#87` (`setup-repo` skill links shadowing `grey-matter` in `~\.kiro\skills`). Decide whether to remove the legacy `D:\code\tkt\.kiro\skills` copies or explicitly retain them, and apply the decision.

## Acceptance criteria

- [x] Decision recorded and applied for gitignored `D:\code\tkt\.kiro\skills` (remove legacy crew-research copies or record explicit retention).
- [x] `node tools/deploy.mjs audit` in `D:\code\tkt` reports no Kiro duplicate-skill findings for `adopt-project`, `code-review`, `data-modeling`, `grill-with-docs`, `handoff`, and `init-project`.

## Resolution (2026-12-20)

done: moved legacy gitignored D:\code\tkt\.kiro\skills and D:\code\tkt\.kiro\steering to the Windows Recycle Bin per owner decision; verified Kiro duplicate-skill findings for adopt-project, code-review, data-modeling, grill-with-docs, handoff, and init-project are cleared.

### Verification
1. ✓ Decision recorded and applied for gitignored D:\code\tkt\.kiro\skills (remove legacy crew-research copies or record explicit retention). — "Per owner approval, moved gitignored D:\code\tkt\.kiro\skills (49 legacy Oct 2026 crew-research dirs, ~340 KiB) and D:\code\tkt\.kiro\steering (10 legacy files) to Windows Recycle Bin via Shell FileSystem DeleteDirectory; both paths confirmed absent."
2. ✓ node tools/deploy.mjs audit in D:\code\tkt reports no Kiro duplicate-skill findings for adopt-project, code-review, data-modeling, grill-with-docs, handoff, and init-project. — "node tools/deploy.mjs audit in D:\code\tkt reports 0 D:\code\tkt\.kiro\skills unowned findings and 0 Kiro duplicate-skill findings (only 4 external user-managed findings remain)."
