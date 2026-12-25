---
id: "318"
title: "End the skill install with the apps left on an older copy"
status: done
blocked_by: []
priority: high
validation_criteria:
  - "With Antigravity locked and Codex off PATH, the last lines name both, with the reason and the command that finishes each."
  - "When every app is current, no such list is printed."
  - "tkt's copy matches, the drift lint passes and deploy.test.mjs passes."
tags: ["stream:tooling", "kind:enhancement", "triage:ready-for-agent"]
---
`scripts/deploy.mjs` can leave an app on an older copy of the skills: Codex not on PATH, the ZCode command not found or its refresh unfinished, Antigravity open and locking its folder. Each is mentioned where it happens, in the middle of a long log. The last line then says "installed N skills". On 2026-12-25 Antigravity and several others still had old copies, and it took an audit to notice.

Must do:

- End the run with a list of every app left on an older copy, with the reason and the command that finishes it.
- Print it last, after "installed N skills". Print nothing when every app is current.
- Cover every path that skips or fails a refresh: Codex, ZCode, Antigravity, DSH, Qwen and Kiro Crew. Leave out apps that aren't installed.
- Decide whether such a run should still exit 0, and write the choice down.

Change the copies together. `tkt` carries its own copy at `tools/deploy.mjs`, and a lint stops every install while the two differ. A trial on 2026-12-25 changed only this copy: 35 of 74 tests in `deploy.test.mjs` failed. The three looked at passed without the change, and the one traced failed on that lint. The trial was taken out. `sync-release-tools.mjs --target <tkt> --deployer --write` updates the other copy, but refuses while the `tkt` checkout is ahead of or behind its upstream. It was 9 commits ahead that day, so pushing or reconciling `tkt` comes first, with the owner's yes.

Related: 316 (Antigravity lock), 280 and 288 (ZCode refresh).

The owner, 2026-12-25: "File both".

## Resolution (2026-12-25)

done: deploy.mjs 1.14.0 ends an install with every app left on an older copy, the reason and the finishing command. It still exits 0: other apps are current and the rest needs the owner (recorded in distribution-maintenance.md and beside leftBehind). A machine classified as work is not listed. grey-matter ae85789, tkt 511f4b0

### Verification
1. ✓ With Antigravity locked and Codex off PATH, the last lines name both, with the reason and the command that finishes each. — "deploy.test.mjs 'install ends with every app left on an older copy': Antigravity locked and Codex off PATH, plus stale ZCode, DSH, Qwen and Kiro Crew, all named after 'installed N skills' with reason and command, exit 0"
2. ✓ When every app is current, no such list is printed. — "Same test: with every copy made current the output ends at 'installed 1 skills.' and has no list"
3. ✓ tkt's copy matches, the drift lint passes and deploy.test.mjs passes. — "tools/deploy.mjs in tkt is byte-identical (cmp SAME, 511f4b0). deploy.test.mjs 73 pass, 2 skipped (not run on Windows), 0 fail; validation and policy 13 pass; tkt's 9 pass. verdict pre-push: PASS (4 of 4 selected check(s) ran and passed); pre-merge selected no checks for these files"
