---
id: "310"
title: "Qualify Claude Code discovery and completion for Fable 5.2 and Opus 5.5"
status: open
blocked_by: ["307"]
validation_criteria:
  - "Record installed version, selected effort, model evidence and actual choices on positive, negative and explicit-only fixtures."
  - "For each available model check that a progress message with a pending job cannot satisfy completion and an ordinary task cannot authorize new workers."
  - "Compare baseline and adapted instructions on the same tasks, including check results, worker counts and any unavailable runs."
tags: ["stream:orchestration", "triage:ready-for-agent", "kind:enhancement"]
---
## What to build

Exercise the shared cases using Claude descriptions and invocation controls. Evaluate premature stopping, extra reviewers and progress updates while work remains. Keep common Claude instructions portable across model changes. See [proposal 26](../docs/agents/proposals/26-shared-skill-intent.md).

## Acceptance criteria

- [ ] Record installed version, selected effort, model evidence and actual choices on positive, negative and explicit-only fixtures.
- [ ] For each available model check that a progress message with a pending job cannot satisfy completion and an ordinary task cannot authorize new workers.
- [ ] Compare baseline and adapted instructions on the same tasks, including check results, worker counts and any unavailable runs.
