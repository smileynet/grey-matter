# Proposal 26 — One skill intent across coding agents

Planning snapshot, 2026-12-15. [Desktop and CLI research](../research/antigravity-orchestrator-20261215.md) updates the assumptions in [proposal 19](19-outcome-driven-orchestration.md). The maintainer selected the skill name below. Implementation follows through tkt.

## Name the work the user wants

Keep the **grey-matter** plugin, marketplace identity and install commands. Rename its **orchestrate** skill to **coordinate-delivery**. The ambiguity is in the action. A plugin rename would disrupt installed references and leave the ambiguous action in place. Reserve **Orchestrator** for Google's model option and **Swarm** for its team feature. This is a vocabulary collision. No parser conflict was demonstrated.

| User request | Expected route | Evidence of success |
|---|---|---|
| “Use Carbon to plan and Hydrogen to implement” | Antigravity model picker | Requested pair is visible where supported. No ticket or team is implied. |
| “Fix the failing import test” | One task in the selected execution mode | Reproduction, correction and fresh test results |
| “Coordinate these tickets through review and integration” | grey-matter's coordinate-delivery | Authorized scope, assigned ownership, reviewed changes and verified integrated result |
| “Show me the Swarm board” | Native App pane or CLI board | Existing team state, no new team launched |

## Keep one authoritative workflow

Start with the existing SKILL.md and its references. For each pilot, state the outcome, when to use or skip it, authority, verification evidence, replanning triggers, and terminal states. Keep ticket ownership, isolation, approval and acceptance identical across hosts. Reuse the existing outcome contract and worker briefs.

Keep discovery, invocation policy and tool names in harness guidance. Keep generated manifests, sidecars, hook formats and resource paths in the deployment layer. Add model-specific advice only for a documented behavior with a test. For example, Opus running in Antigravity still uses Antigravity's controls. If model identity is unknown, use the portable workflow. Avoid separate copies of every skill or a new compiler in the pilot.

## Delivery sequence

| Ticket | Blocked by |
|---|---|
| [#306 Rename the skill](../../../.tickets/306-coordinate-delivery.md) | None |
| [#307 Shared intent and discovery](../../../.tickets/307-shared-skill-intent.md) | None |
| [#308 Antigravity](../../../.tickets/308-antigravity-delivery-pilot.md) | #306, #307 |
| [#309 Codex](../../../.tickets/309-codex-astra-intent-pilot.md) | #307 |
| [#310 Claude](../../../.tickets/310-claude-intent-pilot.md) | #307 |
| [#311 Compare and expand](../../../.tickets/311-compare-intent-pilots.md) | #308, #309, #310 |

1. **Rename the skill.** Update the folder, frontmatter, display name, compass, bucket index, plugin inventories including Kiro Crew, Kimi packaging tests, tool examples and linked resources. Preserve historical evidence and repair broken links. Document the old invocation in migration notes. Exercise fresh install and upgrade from the old name. Check for one callable skill, no stale owned copy, no removal of foreign files and valid packaged references. Roll back the whole package together if consumers break.
2. **Establish a discovery baseline independently.** Pilot writing-for-agents, diagnosing-bugs, prototype and the delivery workflow. Capture positive, ambiguous, negative and explicit-only requests. Use the [Codex names-first default](https://developers.openai.com/codex/skills/), [Claude descriptions](https://code.claude.com/docs/en/skills) and [Antigravity descriptions](https://antigravity.google/docs/plugins/). Test both old and new catalog fixtures during migration. Inventory all 34 automatically available and 17 explicit-only skills at the audited revision. Fixture results measure catalog compatibility. Only observed selections measure real routing.
3. **Qualify Antigravity after 1 and 2.** Correct current guidance that generalizes the work-machine restriction. Exclude prohibited machines before any Antigravity invocation, including discovery and setup. Use an authorized personal host and preserve tool denials. Restore plugin parity including status-report. Record the App, CLI and IDE separately. Compare a question, a bounded fix and an unexpected interface change using the App and CLI. Record controls, observable replanning, output and unknowns. Leave unobserved IDE behavior unqualified.
4. **Qualify Codex after 2.** Compare the PATH CLI with desktop Codex and check installed bytes against source. Exercise [Astra](https://learn.chatgpt.com/docs/whats-new/gpt-63-astra) with bounded work and optional persistence. Where available, compare a gameplay recording with a known defect and deterministic replay. Keep human judgments about feel separate.
5. **Qualify Claude after 2.** Reuse the same completion fixtures for [Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2) and [Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5). Test early stops, redundant reviewers and progress updates with outstanding work.
6. **Decide what to expand after all three pilots.** Compare matched runs with and without each adaptation. Record version, surface, requested and evidenced model, effort, selected skill, completion, checks, extra workers, time and available usage. Classify unsupported features, permission denials and skipped trials separately. Reject changes that expand authority, break explicit-only invocation, lose evidence or falsely report completion. Retain only measured improvements and document inconclusive cases. Route future surface updates through harness-changelog and the affected fixtures.

## Worked example

On a personal machine, select Carbon and Hydrogen for one importer fix. Supply the expected behavior, failing input, files in scope and check command. If the actual interface differs, allow the planner to revisit its assumptions. Keep the same ticket through handbacks. An internal review supplies no independent reviewer identity. If the project requires independent review, obtain it separately within authorization. Before parallel edits verify the actual branch, base and owned paths of each worker. Accept the integrated change only after checking the final bytes and results.

The existing #143 owns project readiness checks and #265 owns goal wording. Reuse those results when available. Neither is a prerequisite for the pilots.
