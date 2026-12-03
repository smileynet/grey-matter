---
id: "286"
title: "Disposition the 32 tkt validate findings from 2026-11-08"
status: done
blocked_by: []
validation_criteria:
  - "validate findings dispositioned (fixed, ticketed, or explicitly accepted)"
  - "done tickets with unchecked ACs corrected or documented as accepted"
tags: ["type:chore"]
---
## What to build

Groom the grey-matter board per `tkt validate --brief` findings from
2026-11-08 (32 findings, no errors): new tickets missing source references or
acceptance criteria (261-264 and others), and 7 done tickets with unchecked
acceptance boxes (orchestrate spikes 125-129, 33, 94). Runs as part of the
next `wrap-session` / `reconcile-tickets` pass; not urgent on its own.

## Acceptance criteria

- [x] `tkt validate --brief` findings from 2026-11-08 are dispositioned (fixed, ticketed, or explicitly accepted)
- [x] Done tickets with unchecked ACs are either corrected with honest evidence or the finding is documented as accepted

## Resolution (2026-12-03)

done: dispositioned all 32 validate findings — fixed 1 missing-resolution (#50 heading); resolved 13 no-source-reference/frontier-readiness findings (#87, #107, #164, #256, #262, #263, #264 plus closing #286); explicitly accepted 18 historical unchecked-acs-on-done warnings without falsifying checkboxes (13 retired/wontfix/superseded/duplicate #12,#16,#18,#19,#21,#23,#33,#44,#94,#122,#147,#229,#268 plus 5 spikes #125-#129 whose check-repo.mjs box failed on unrelated invariant 13/15 before Proposal 18 retired check-repo.mjs); verdict pre-merge: PASS (2 of 2)
