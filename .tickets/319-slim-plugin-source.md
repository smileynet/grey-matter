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

Describe the change, why it is needed, and link its source (--spec or a #NN reference).

## Acceptance criteria

- [x] Define an observable result and how to verify it.

## Resolution (2026-12-25)

done: deploy.mjs 1.15.0 builds dist/local-plugin (manifests plus the skills' resource closure) and moves ZCode and Codex registrations from the checkout to it. The timeout was ZCode re-copying the whole tkt checkout (4.9 GB) as grey-matter's dependency. Both plugins are switched in both apps here. grey-matter 4ea4041, tkt 2d0bd02
