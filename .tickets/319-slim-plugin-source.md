---
id: "319"
title: "Give ZCode and Codex a small plugin folder instead of the whole checkout"
status: done
blocked_by: []
priority: high
tags: ["stream:tooling", "kind:bug", "triage:ready-for-agent"]
assignee: "claude"
---

# Give ZCode and Codex a small plugin folder instead of the whole checkout

## What to build

ZCode and Codex copy a local marketplace folder whole. Registered from the checkout, they copied `.git`, `.references` and `.scratch` too, and ZCode's refresh ran past the installer's 4-minute limit. Build a small folder with only what the skills need and register that. Follows #318, whose closing list exposed the timeout.

## Acceptance criteria

- [x] ZCode and Codex refreshes finish, and a rerun reports both up to date. Evidence: live deploys 2026-12-25; grey-matter 363 files / 4 MB (was ~36,000 / 1.4 GB), tkt 62 files / 1 MB (was ~31,800).
- [x] An existing registration on the checkout moves to the small folder. Evidence: `codex plugin list --json` and ZCode's `known_marketplaces.json`; covered by the Codex and refreshZcode tests.
- [x] Installer tests pass. Evidence: deploy.test.mjs 73 pass, 2 skipped (Windows); validation and policy 13 pass; verdict pre-push PASS 4 of 4.

## Resolution (2026-12-25)

done: deploy.mjs 1.15.0 builds dist/local-plugin (manifests plus the skills' resource closure) and moves ZCode and Codex registrations from the checkout to it. The timeout was ZCode re-copying the whole tkt checkout (4.9 GB) as grey-matter's dependency. Both plugins are switched in both apps here. grey-matter 4ea4041, tkt 2d0bd02
