---
id: "330"
title: "Let a user mark a harness as not in use so deploys skip it"
status: done
blocked_by: []
assignee: "claude"
---
## What to build

The owner no longer uses Kiro Crew (requested 2027-01-01), but every deploy still builds its app and lists it as "still on an older copy". Add a lasting per-user setting: `~/.config/grey-matter/harnesses.json` with `{"notInUse": ["kirocrew"]}`.

A file, not an environment variable or mise: the auto-sync timers and GUI-started agents do not read shell profiles, and mise settings are per project. It holds no machine identity, so dotfiles can sync it.

## Acceptance criteria

- [x] A listed app is skipped with one line saying why and is never listed as stale.
- [x] `deploy.mjs kirocrew build|install` still works when asked for by name.
- [x] An unknown name or unreadable file warns and changes nothing else.

## Resolution (2027-01-01)

harnesses.json notInUse skips agy, kirocrew, dsh or qwen on install; set on all four machines. Deploy tests: 90 tests, 88 pass, 0 fail, 2 skipped; live deploy no longer lists Kiro Crew.
