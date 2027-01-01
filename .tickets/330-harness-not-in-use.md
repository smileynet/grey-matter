---
id: "330"
title: "Let a user mark a harness as not in use so deploys skip it"
status: in_progress
blocked_by: []
assignee: "claude"
---
## What to build

The owner no longer uses Kiro Crew (requested 2027-01-01), but every deploy still builds its app and lists it as "still on an older copy". Add a lasting per-user setting: `~/.config/grey-matter/harnesses.json` with `{"notInUse": ["kirocrew"]}`.

A file, not an environment variable or mise: the auto-sync timers and GUI-started agents do not read shell profiles, and mise settings are per project. It holds no machine identity, so dotfiles can sync it.

## Acceptance criteria

- [ ] A listed app is skipped with one line saying why and is never listed as stale.
- [ ] `deploy.mjs kirocrew build|install` still works when asked for by name.
- [ ] An unknown name or unreadable file warns and changes nothing else.
