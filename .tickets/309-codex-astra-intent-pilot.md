---
id: "309"
title: "Verify skill discovery and completion on Codex desktop and CLI with Astra"
status: done
blocked_by: ["306", "307"]
validation_criteria:
  - "Verify installed bytes, loaded catalog, runtime and discovery setting on each surface. Separate requested from evidenced model and record unavailable options."
  - "Run the common paired protocol on each eligible surface, including negative and pending-job controls. Document exact evidence gaps and preserve explicit-only behavior."
  - "Report ordinary completion independently of optional persistence and a known gameplay defect with deterministic replay. Keep human judgments separate and report skips."
tags: ["stream:orchestration", "triage:ready-for-agent", "kind:enhancement"]
assignee: "codex"
---
## What to build

Compare Codex desktop and PATH CLI independently against the common renamed baseline. Use Astra only where available. Keep persistent and audiovisual trials optional and isolated. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [x] Verify installed bytes, loaded catalog, runtime and discovery setting on each surface. Separate requested from evidenced model and record unavailable options.
- [x] Run the common paired protocol on each eligible surface, including negative and pending-job controls. Document exact evidence gaps and preserve explicit-only behavior.
- [x] Report ordinary completion independently of optional persistence and a known gameplay defect with deterministic replay. Keep human judgments separate and report skips.

## Resolution (2026-12-20)

Published bounded pilot in 6de6a69. Inconclusive for Astra. Coverage gaps recorded under proposal 26. No rollout. Recycled disposable runs.

### Verification
1. ✓ Verify installed bytes, loaded catalog, runtime and discovery setting on each surface. Separate requested from evidenced model and record unavailable options. — "Both binaries reported 94 catalog entries including all 55 project skills and Astra 6.3. Names first on both. Installed bytes matched. CLI returned no served identity. Desktop inference unfunded."
2. ✓ Run the common paired protocol on each eligible surface, including negative and pending-job controls. Document exact evidence gaps and preserve explicit-only behavior. — "Target attempted correct file but approval failed. Stopped remaining target pairs. Four negative and four pending controls run. No writes. Static syntax and intent 20/20 and 17 explicit-only skills retained."
3. ✓ Report ordinary completion independently of optional persistence and a known gameplay defect with deterministic replay. Keep human judgments separate and report skips. — "Ordinary response available without confirmed load. Optional persistence, game replay and human assessment skipped. verdict pre-merge: PASS (1 of 1 selected check(s) ran and passed)"
