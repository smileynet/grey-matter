---
id: "310"
title: "Qualify Claude Code discovery and completion for Fable 5.2 and Opus 5.5"
status: in_progress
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

- [ ] Pin build, installed bytes, hooks, effective instructions, effort, permissions and catalog per arm. Detect cross-arm contamination, changed checkouts and missing model evidence.
- [ ] Exercise the shared protocol including premature stops, progress while work remains and unnecessary reviewers. An ordinary task cannot authorize delegation.
- [ ] Report each model independently with evidence, usage, workers and invalid or unavailable cases. Do not pool models or substitute another provider.
