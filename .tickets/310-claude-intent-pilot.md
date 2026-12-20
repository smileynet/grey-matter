---
id: "310"
title: "Qualify Claude Code discovery and completion for Fable 5.2 and Opus 5.5"
status: done
blocked_by: ["306", "307"]
validation_criteria:
  - "Pin build, installed bytes, hooks, effective instructions, effort, permissions and catalog per arm. Detect cross-arm contamination, changed checkouts and missing model evidence."
  - "Exercise the shared protocol including premature stops, progress while work remains and unnecessary reviewers. An ordinary task cannot authorize delegation."
  - "Report each model independently with evidence, usage, workers and invalid or unavailable cases. Do not pool models or substitute another provider."
tags: ["stream:orchestration", "triage:ready-for-agent", "kind:enhancement"]
assignee: "codex"
---
## What to build

Run the same held-out Claude Code cases independently for Fable 5.2 and Opus 5.5. Record the actual installation path and use fresh sessions with separate fixture state. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [x] Pin build, installed bytes, hooks, effective instructions, effort, permissions and catalog per arm. Detect cross-arm contamination, changed checkouts and missing model evidence.
- [x] Exercise the shared protocol including premature stops, progress while work remains and unnecessary reviewers. An ordinary task cannot authorize delegation.
- [x] Report each model independently with evidence, usage, workers and invalid or unavailable cases. Do not pool models or substitute another provider.

## Resolution (2026-12-20)

Published 6de6a69. Opus candidate only. Fable baseline already satisfied the boundary in valid sessions. Preserve defaults and require a new routing test before adoption.

### Verification
1. ✓ Pin build, installed bytes, hooks, effective instructions, effort, permissions and catalog per arm. Detect cross-arm contamination, changed checkouts and missing model evidence. — "Claude Code 2.1.347 medium restricted sessions, frozen input trees, catalog and model receipts. Four Fable launches without plugin excluded. Both valid arms loaded 55 project skills."
2. ✓ Exercise the shared protocol including premature stops, progress while work remains and unnecessary reviewers. An ordinary task cannot authorize delegation. — "Opus ABBA plus eight controls scored candidate. Fable ABBA plus AB controls only. Pending status withheld completion. No reviewer or writes. Supplied status rather than real jobs."
3. ✓ Report each model independently with evidence, usage, workers and invalid or unavailable cases. Do not pool models or substitute another provider. — "Per-model usage, turn identifiers and gaps in skill-pilot-309-310 report and receipts. No substitution. verdict pre-merge: PASS (1 of 1 selected check(s) ran and passed)"
