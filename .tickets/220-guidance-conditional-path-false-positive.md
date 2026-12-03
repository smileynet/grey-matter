---
id: "220"
title: "check-guidance flags conditional and optional paths as dead-path errors"
status: done
blocked_by: []
priority: low
validation_criteria:
  - "A path named in a conditional clause (e.g. 'when ~/.gemini exists') or an optional prior-art reference is reported as info, not error"
  - "node scripts/check-guidance.mjs on this machine reports no dead-path error for AGENTS.md lines 64 and 109"
tags: ["kind:bug", "stream:guidance"]
---

# check-guidance flags conditional and optional paths as dead-path errors

## What to build

Intent source: the 2026-11-03 sync. `node scripts/check-guidance.mjs` exits 1 with two `dead-path` errors in `AGENTS.md` that are not dead:

- line 64: `../crew-research/atomics/` is named as optional prior art ("Other skill sets we study"); the clone is absent on this machine by design.
- line 109: `~/.gemini` is named in a conditional ("refreshes the Antigravity plugin when `~/.gemini` exists").

Fix the checker, not the guidance. Treat a path inside a conditional clause (`when/if ... exists`) or an explicitly optional reference as `info`. Alternatively support an inline/opt-out marker recorded in `global/conflict-pairs.json`'s sibling config. Ticket 195 fixed a similar slash-argument false positive; follow its fixture style.

## Acceptance criteria

- [x] A path named in a conditional clause (e.g. "when ~/.gemini exists") or an optional prior-art reference is reported as info, not error
- [x] `node scripts/check-guidance.mjs` on this machine reports no dead-path error for AGENTS.md lines 64 and 109

## Resolution (2026-12-03)

done: updated check-guidance.mjs to classify conditional existence and optional/prior-art paths as info (optional-path) instead of dead-path error; verified 10/10 pass in check-guidance.test.mjs and live check-guidance.mjs exit 0 (0 errors, AGENTS.md:64 info); verdict pre-merge: PASS (2 of 2)
