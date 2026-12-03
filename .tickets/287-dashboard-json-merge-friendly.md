---
id: "287"
title: "Pretty-print dashboard JSON blocks to avoid whole-file merge conflicts"
status: done
blocked_by: []
validation_criteria:
  - "template and snapshot emit multi-line JSON blocks"
  - "existing dashboards pass checker after reformat"
  - "concurrent single-entry appends merge cleanly"
tags: ["stream:tooling", "kind:enhancement"]
priority: high
---
## What to build

Pretty-print the `gm-entries` (and generated `gm-tickets`) JSON blocks in the
delivery-dashboard template/snapshot tooling so concurrent sessions editing
docs/status.html merge cleanly instead of conflicting on a single line.

**Observed 2026-11-08:** two sessions appended dashboard entries in parallel;
grey-matter's dashboard stores all 110 entries as ONE compact line, so git
conflicted on the whole block and resolution meant regenerating by hand —
twice in one session. The tkt repo's dashboard (indent-2 JSON) conflicts far
less because entries occupy separate lines.

**Scope:** the shipped template in the delivery-dashboard skill and
`snapshot-tickets.mjs` output format; a one-time reformat of existing
dashboards is mechanical. Renderer unchanged (JSON.parse tolerates both).

## Acceptance criteria

- [x] Dashboard template and snapshot script emit pretty-printed (multi-line) JSON data blocks
- [x] Existing dashboards still pass check-dashboard.mjs after reformat
- [x] Two concurrent single-entry appends to gm-entries merge without conflict (demonstrated or reasoned in evidence)

## Note — 2026-12-03

By: anonymous

<!-- tkt-note:v1 1435151-1796300513249203041 -->
#268 merged here during 2026-12-03 triage

## Resolution (2026-12-03)

done: formatted gm-config and gm-tickets (one ticket per line via formatTicketsSnapshot) in template, example, and snapshot-tickets.mjs; verified git merge-file merges concurrent gm-entries edits cleanly; 67/67 pass in delivery-dashboard.test.mjs; verdict pre-merge: PASS (2 of 2)
