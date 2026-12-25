---
id: "317"
title: "Say so when the Plan tab can't read the plan"
status: done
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

## Resolution (2026-12-25)

done: the Plan tab reads any three-column ID/.../Status table, as tkt sync-plan does, and snapshot-tickets and check-dashboard --repo warn when a plan has ticket rows but none were read

### Verification
1. ✓ A plan headed Ticket fills the Plan tab just as one headed Work does. — "scripts/delivery-dashboard.test.mjs: 'plan tables are read under any middle heading' covers Work, Ticket and title headings; 68/68 pass. On real plans feat reads 10 and system-health 44 rows, both 0 before"
2. ✓ A plan with ticket rows under an unknown heading prints a warning that names the expected heading. — "Same test: a Ticket/Lane/Ready?/Note table yields a warning naming | ID | Work | Status | from both snapshot and check"
3. ✓ A project without a plan, or with an empty one, gets no warning. — "Same test: empty plan, prose, header-only table, unrelated table and missing plan file give no warning. verdict pre-merge: PASS (3 of 3 selected check(s) ran and passed)"
