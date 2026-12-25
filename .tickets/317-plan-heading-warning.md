---
id: "317"
title: "Say so when the Plan tab can't read the plan"
status: in_progress
blocked_by: []
priority: medium
validation_criteria:
  - "A plan headed Ticket fills the Plan tab just as one headed Work does."
  - "A plan with ticket rows under an unknown heading prints a warning that names the expected heading."
  - "A project without a plan, or with an empty one, gets no warning."
tags: ["stream:tooling", "kind:bug", "triage:ready-for-agent"]
---
In one project the dashboard's Plan tab showed no tickets, and nothing said why. The table in `docs/plan.md` was headed `| ID | Ticket | Status |`. `snapshot-tickets.mjs` (line 96) accepts only the exact heading `| ID | Work | Status |`, so it found no table, wrote an empty `executionOrder` and exited 0.

Repeated on 2026-12-25 in a throwaway repository with one ticket and one row: headed "Work" it prints `"executionOrder":1`, headed "Ticket" it prints `"executionOrder":0`, both with exit 0.

Must do:

- Accept "Ticket" as well as "Work" for the middle column.
- When `docs/plan.md` has rows that start with a ticket number but none were read, warn and name the heading it expects. A plan with no rows, or no plan file, stays quiet.
- `check-dashboard.mjs --repo` gives the same warning.
- The delivery-dashboard contract says which headings work.

That project now has its own check for this in `ops/decisions.py`. Other projects can still hit it.

The owner, 2026-12-25: "File both".