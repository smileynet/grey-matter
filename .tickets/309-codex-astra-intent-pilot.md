---
id: "309"
title: "Verify skill discovery and completion on Codex desktop and CLI with Astra"
status: open
blocked_by: ["307"]
validation_criteria:
  - "Record both runtime versions, actual catalog, installed resource differences and requested versus evidenced model."
  - "Report observed routing for positive and negative prompts and preserve explicit-only policies. Check outstanding work before reporting completion."
  - "Compare a bounded task with optional persistence and a known gameplay defect with replay where supported. Record unavailable capabilities separately."
tags: ["stream:orchestration", "triage:ready-for-agent", "kind:enhancement"]
---
## What to build

Compare the desktop and PATH runtimes, correct stale deployment and model guidance, then exercise the portable pilots with names-first discovery. Use Persistent mode only when authorized and available. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [ ] Record both runtime versions, actual catalog, installed resource differences and requested versus evidenced model.
- [ ] Report observed routing for positive and negative prompts and preserve explicit-only policies. Check outstanding work before reporting completion.
- [ ] Compare a bounded task with optional persistence and a known gameplay defect with replay where supported. Record unavailable capabilities separately.
