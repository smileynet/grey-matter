---
id: "146"
title: "delivery-dashboard lists only open questions, generated from a structured source"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "Open questions come from one structured source"
  - "Answered questions leave every view"
tags: ["stream:tooling", "type:enhancement"]
---

# delivery-dashboard lists only open questions, generated from a structured source

## Origin

Field report from philippines-trip, 2026-11-01 (prioritization review, location planning and a Codex worktree takeover). Sam asked for these to be filed.

## What happened

philippines-trip's dashboard kept hand-written "Ready for your choice" links and next-step notes. They went stale and listed questions Sam had already answered. Sam's rule: dashboards show open questions only; once answered, the answer goes into the ticket or spec and the question disappears everywhere.

## Acceptance criteria

- [x] delivery-dashboard defines a structured open-question source (for example a `## Open questions` ticket section with `- [x] Q:` items, or a `needs:decision` label) and renders the "needs your input" block from it.
- [x] Hand-written question blocks are flagged by the dashboard check.
- [x] Answering (ticking or removing) a question removes it from every view on the next render.
- [x] Links to to-questionnaire (#147) for collecting answers. Related: #116, #139.

## Resolution (2026-12-03)

done: delivery-dashboard gm-config.decisions + Decisions tab + Needs-you render open-only questions from one structured source
