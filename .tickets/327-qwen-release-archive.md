---
id: "327"
title: "Ship a Qwen Code archive with each release"
status: done
blocked_by: []
validation_criteria:
  - "The release build emits and verifies a qwen archive"
  - "The native stage installs the archive in a disposable Qwen home and checks every skill"
  - "Release docs and the README cover the Qwen archive"
tags: ["kind:enhancement", "stream:tooling"]
assignee: "claude"
---
## What to build

Releases ship an archive for Codex, Claude, Antigravity and Kimi, but none for Qwen Code, so a Qwen user must clone the repo. Installing the repo directly loads no skills (#326). Build a `qwen` archive with the others, verify it structurally, and check it in the native stage with an isolated Qwen home. The user asked for it to ship in 0.3.0 (#321).

## Acceptance criteria

- [x] The release build emits and verifies a `qwen` archive.
- [x] The native stage installs it in a disposable Qwen home and checks every skill.
- [x] Release docs and the README cover it.

## Resolution (2027-01-01)

each release builds, verifies and natively checks a Qwen Code archive

### Verification
1. ✓ The release build emits and verifies a qwen archive — "release-artifacts.test.mjs 33/33 (five bundles, qwen manifest and bridge); real build from this checkout emitted grey-matter-0.2.0-qwen.tar.gz with 366 files"
2. ✓ The native stage installs the archive in a disposable Qwen home and checks every skill — "release-native.mjs --execute on Windows: qwen row pass on 0.32.0, 54 commands, 36 skills offered, 366 files matched; kimi row used a stand-in validator. Seeded lost-skill, leaked-skill and changed-bytes cases fail as intended"
3. ✓ Release docs and the README cover the Qwen archive — "README, CHANGELOG, release-artifacts, release-preparation, release-contract and release-staging updated; verdict pre-merge: PASS (1 of 1 selected check(s)); release integration suite 179/179"
