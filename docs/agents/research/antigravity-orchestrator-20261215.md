# Antigravity orchestration

Research date 2026-12-15. Google documentation accessed on that date. No live agent execution was performed.

**Observed locally, high confidence.** Windows reports Antigravity App 2.41.1 (executable ProductVersion “2.41.1.0”), Antigravity IDE 2.10.0 and CLI “1.5.31” from `agy --version`. The [App changelog](https://antigravity.google/docs/changelog/) lists “v2.41.1” on December 15. The [tracked App baseline](../harness-surfaces/versions.json) still records “2.28.2”. Keep these three surfaces separate.

**Observed locally, high confidence.** On the authorized personal Windows machine, `agy models` returned “gemini-pro-orchestrator  Orchestrator (Carbon)” (whitespace normalized), plus Neon and Argon variants and standalone Hydrogen. `agy plugin list --json` reported enabled “grey-matter” version “0.2.0” with “orchestrate”. Its list and installed directory both contained 50 skills. Comparing with the 51 source skills found one omission, [status-report](../../../skills/productivity/status-report/SKILL.md). The installed file was absent too. Restore parity before evaluating routing.

## Documented behavior

- **High confidence, desktop.** [Choose a model](https://antigravity.google/docs/models/#orchestrator) describes Orchestrator as “a model selector option” pairing a planner with an executor in one conversation. The planner explores, plans and reviews. The executor searches, edits, builds and tests. Consumer Pro/Ultra users can configure models and thinking levels in Settings > Models > Orchestrator Settings; Enterprise uses Carbon High and Hydrogen High. Availability depends on plan.
- **High confidence, handback.** Google's [Hydrogen and Orchestrator announcement](https://antigravity.google/blog/gemini-4-hydrogen-in-google-antigravity/) describes a “dynamic, bidirectional approach” in a single trajectory. Carbon can plan with re-planning triggers, Hydrogen execute, and Carbon revisit the plan when execution encounters friction. Treat this as the native model selector's behavior, with no guarantee of a specific handoff on every task.
- **High confidence, distinct coordination.** The same [announcement](https://antigravity.google/blog/gemini-4-hydrogen-in-google-antigravity/) describes Swarm for parallel multi-worktree tasks and explicit model pipelines using the SDK. Model pairing does not establish that a separate worker or worktree exists. Use project ownership and acceptance contracts independently of native model routing.
- **High confidence, skill discovery.** [Plugin documentation](https://antigravity.google/docs/plugins/) says startup loads “name and description” for enabled plugin skills and reads instructions on demand. Plugin subagents can be delegated automatically when enabled. Describe clear triggers and account for native delegation before requesting additional workers.

## Following one task

1. **Choose the pair.** On eligible Google AI Pro and Ultra accounts the [model picker](https://antigravity.google/docs/models/#orchestrator) defaults to Neon and Hydrogen. Choose Carbon and Hydrogen explicitly in the App. Hover Orchestrator to override the planner for one conversation. On CLI use `/model` and “press `Tab` to choose an Executor” from 1.5.14. The [CLI changelog](https://antigravity.google/docs/changelog/?tab=cli) confirms “configurable `Planner` and `Executor` models”. High confidence for documented controls.
2. **Follow the plan.** The [same guide](https://antigravity.google/docs/models/#orchestrator) describes a “read-only planning phase” and “a verification step that fails twice” as one example of a handback. A question can finish with the planner. An unexpected interface or unresolved design choice can trigger replanning. A new message during execution prompts a progress review. These are documented examples, not a fixed retry policy. High confidence.
3. **Distinguish actual workers.** [Subagents](https://antigravity.google/docs/subagents/) may “inherit the same workspace” or use an isolated branch or shared storage. Inspect their conversations in the App Overview panel or use Alt+J in CLI. [Swarm](https://antigravity.google/docs/swarm/) is a preview where “each worker gets a public brief” on a team board. The coordinator can involve a verifier. Open the App's Swarm pane and Graph tab or use `/swarm board` in CLI. High confidence for the UI. Verify worktree isolation independently before parallel writes.

## Could not verify

The model and subagent guides and [prior routing study](agy-model-routing-20261102.md) do not establish a per-handoff served-model receipt. This research did not establish the active account's entitlement, selected pair, IDE parity or actual transitions. Record requested models separately from observed identities.

For grey-matter, share outcome, scope, acceptance evidence and replanning conditions. Let the native pair manage model transitions. Reserve separate workers for genuinely independent work with explicit ownership and review.

**Policy clarification from the maintainer, 2026-12-15.** The [earlier hold](model-tier-trial-20261103-audit.md) applies to work computers where Antigravity is prohibited. Personal machines are permitted. This resolves the scope of the hold while preserving individual tool denials and the historical trial results. Permission to run Antigravity does not qualify a messaging adapter or enable cross-provider fallback.
