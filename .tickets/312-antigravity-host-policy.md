---
id: "312"
title: "Enforce local Antigravity eligibility before deployment and probes"
status: done
blocked_by: []
validation_criteria:
  - "Reproduce the preflight ordering at b28e2de with a fake CLI and synthetic home. Record confirmed, rejected or obsolete before editing. Never probe a prohibited installation."
  - "Test personal, work, unknown, malformed and conflicting policy with and without .gemini. Copy a valid personal profile to a different simulated machine with no work marker. Reject the mismatched binding and separately reject a personal marker lacking any binding. Work wins. Every ineligible case produces a reason and zero Antigravity launches, probes or install writes even on direct and forced calls. Other targets remain usable."
  - "Exercise default deploy, wrappers, auto-sync, version discovery, native release and model probes. Record skipped or blocked results honestly, preserve unsupported adapters and provider restrictions, and verify authorized personal operation and rollback."
tags: ["stream:tooling", "triage:ready-for-agent", "kind:enhancement"]
assignee: "codex"
---
## What to build

Guard every grey-matter Antigravity entry point before rollout. Follow [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md). Replace blanket holds in active guidance with explicit machine-local eligibility. Preserve prior trial evidence. Include the shared deployment tool synchronization required by distribution maintenance.

## Acceptance criteria

- [x] Reproduce the preflight ordering at b28e2de with a fake CLI and synthetic home. Record confirmed, rejected or obsolete before editing. Never probe a prohibited installation.
- [x] Test personal, work, unknown, malformed and conflicting policy with and without .gemini. Copy a valid personal profile to a different simulated machine with no work marker. Reject the mismatched binding and separately reject a personal marker lacking any binding. Work wins. Every ineligible case produces a reason and zero Antigravity launches, probes or install writes even on direct and forced calls. Other targets remain usable.
- [x] Exercise default deploy, wrappers, auto-sync, version discovery, native release and model probes. Record skipped or blocked results honestly, preserve unsupported adapters and provider restrictions, and verify authorized personal operation and rollback.

## Resolution (2026-12-18)

Enforced machine-bound Antigravity eligibility across deployment, audit, inventory and probes. Synced both owned tools into tkt c6945af.

### Verification
1. ✓ Reproduce the preflight ordering at b28e2de with a fake CLI and synthetic home. Record confirmed, rejected or obsolete before editing. Never probe a prohibited installation. — "Confirmed b28e2de preflight called fake agy before checking eligibility, recorded in docs/agents/research/antigravity-host-policy-312.md."
2. ✓ Test personal, work, unknown, malformed and conflicting policy with and without .gemini. Copy a valid personal profile to a different simulated machine with no work marker. Reject the mismatched binding and separately reject a personal marker lacking any binding. Work wins. Every ineligible case produces a reason and zero Antigravity launches, probes or install writes even on direct and forced calls. Other targets remain usable. — "node --test scripts/deploy.test.mjs scripts/deploy-validation.test.mjs scripts/deploy-policy.test.mjs passed 84 with 2 Windows skips. New Windows-safe tests passed all machine cases including forced install, copied and unbound profiles."
3. ✓ Exercise default deploy, wrappers, auto-sync, version discovery, native release and model probes. Record skipped or blocked results honestly, preserve unsupported adapters and provider restrictions, and verify authorized personal operation and rollback. — "verdict pre-merge: PASS (6 of 6 selected check(s) ran and passed). 66 targeted tests passed, including portfolio, model probe, native binary guard, version and sync checks. Personal inventory detected version drift. Both vendor receipts match."
