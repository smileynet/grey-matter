---
id: "327"
title: "Ship a Qwen Code archive with each release"
status: in_progress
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

- [ ] The release build emits and verifies a `qwen` archive.
- [ ] The native stage installs it in a disposable Qwen home and checks every skill.
- [ ] Release docs and the README cover it.
