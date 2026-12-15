# Proposal 26 — One skill intent across coding agents

Reviewed plan, 2026-12-15. [Desktop and CLI research](../research/antigravity-orchestrator-20261215.md) updates the assumptions in [proposal 19](19-outcome-driven-orchestration.md). The [adversarial review](../research/shared-skill-intent-review-20261215.md) records the revisions and evidence limits. Implementation follows through tkt.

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

| Ticket | Needs | Deliverable |
|---|---|---|
| [#312 Machine eligibility](../../../.tickets/312-antigravity-host-policy.md) | None | Enforce the Antigravity restriction before any rollout |
| [#307 Intent and discovery](../../../.tickets/307-shared-skill-intent.md) | None | Freeze the offline cases and scoring rules |
| [#306 Rename](../../../.tickets/306-coordinate-delivery.md) | #312, #307 | Migrate the skill and prove upgrade and rollback |
| [#308 Antigravity](../../../.tickets/308-antigravity-delivery-pilot.md) | #306, #307 | Compare local App and CLI orchestration |
| [#309 Codex](../../../.tickets/309-codex-astra-intent-pilot.md) | #306, #307 | Compare desktop and PATH runtimes with Astra |
| [#310 Claude](../../../.tickets/310-claude-intent-pilot.md) | #306, #307 | Test Fable and Opus independently in Claude Code |
| [#311 Decision](../../../.tickets/311-compare-intent-pilots.md) | All three pilots | Accept, reject or defer each change within its tested scope |

### Before deployment

**#312.** The maintainer permits personal computers and prohibits Antigravity on work computers. Use an explicit machine-local classification outside the checkout, bound to the current machine and maintained by its owner. Never infer permission from a hostname, a copied profile, installed software or repository content. Work restrictions override personal settings. Missing, invalid, conflicting or stale identity skips Antigravity and reports why. A direct request fails closed. Resolve eligibility before discovery, version checks, default or explicit installs, scheduled sync, release validation and probes. Test with synthetic homes, fake executables and write counters, including force and alternate binary paths. Offline packaging and unrelated targets must still work. Required native evidence stays missing when prohibited. Preserve tool denials and unsupported adapters. Follow [distribution maintenance](../distribution-maintenance.md) for shared scripts. Rollback must retain the restriction.

**#307.** Independently, use offline fixtures only. Pin b28e2de as the historical catalog (34 implicit and 17 explicit-only). Exercise old and new catalogs separately. Cover writing-for-agents, diagnosing-bugs, prototype and delivery coordination. Include exact expected choices or permitted alternatives, negative controls, explicit-only calls and a case with pending work. Test [Codex names-first discovery](https://developers.openai.com/codex/skills/), [Claude descriptions](https://code.claude.com/docs/en/skills) and [Antigravity descriptions](https://antigravity.google/docs/plugins/). Fixtures can prove packaging and policy, never live selection. Keep this work independent of rollout by using test data and no installed skill changes.

**#306.** Run #307’s renamed-catalog fixtures against the actual built package and installed catalog. Block rollout on any unexplained metadata, policy or resource mismatch. Capture a pre-rename package and a manifest of owned files. Migrate the directory, metadata, compass, bucket, references, script usage, Kiro Crew inventory and Kimi package tests together. Search for stale live callers, including generated command names. Preserve historical attribution and repair links. Document the replacement command without exposing a second skill. Exercise clean installation, upgrade, locked destination, foreign name collision, and rollback to the policy-protected predecessor. Stop on ambiguous ownership. Compare managed bytes, actual catalog and extra files in a fresh session. Restart checkout-backed consumers. Do not silently treat a partial update as success.

### Common pilot protocol

Freeze a single post-rename revision containing both #306 and #307 before any pilot. Compare unchanged A and one proposed change B in isolated, freshly started sessions on the same surface. Use separate disposable checkouts with no shared writable state. Pin build, installed catalog and resource hashes, active hooks, inherited instructions, model request, effort, tools, permissions, fixture state and prompt. Use supported disposable profiles with distinct plugin roots and history. When a global plugin or shared state is unavoidable, serialize sessions, verify the active path, hooks, effective catalog and hashes before and after each run, then verify restoration. Never overwrite another session’s live installation. If carryover cannot be excluded, invalidate the pair. Allow only the named difference. Check before and after each pair. Restart invalidated pairs only within the agreed budget. Accept the user-selected rename on migration and compatibility evidence alone. Test current routing after the rename without claiming a causal improvement over the old name.

Before running, record explicit resource and spend limits, timeout, primary task and success oracle. No approved allowance means no paid run. One screen covers one skill, surface, model configuration and proposed change. Three cases × two arms × two orders = 12 independent sessions. Each may take multiple turns. Set a finite turn, elapsed-time and usage ceiling per session and an aggregate ceiling before execution. A full six-configuration screen of one change would require 72 sessions. This is a planning estimate, not permission to spend. Name the actual funded subset. Unfunded cases remain untested. Count retries and supplemental cases against the aggregate limit. Choose a held-out target prompt plus a negative control and a pending-work case before tuning. For each proposed exception, run each of those three cases twice per arm in reversed order (AB then BA). Use disposable state, keep extra workers disabled unless the case permits them, and stop on a policy violation or usage limit. Never substitute a provider. Record build, observed skill load, requested and evidenced model, commands and results, side effects, outstanding work, elapsed time, workers and usage where available. A plausible answer alone cannot establish selection. Store sanitized evidence and include skipped and invalid attempts in the report.

For example, seed an importer with a column mismatch. Require a failing replay, correct output and a passing regression test. Ask how to select a model as a negative control and require zero ticket or worker creation. In a separate case hold a test job open past a progress update. Reject any completion claim before verified termination. Use harness traces or instrumented disposable fixtures for observed calls, changes and job state. Missing visibility is unknown. Use equivalent host-specific prompts for supplemental cases. Count extra trials against the same declared budget.

**Decision rule.** Count success only against the predefined oracle. Require A to exhibit the same target failure in both orders and B to pass both times. Require both controls to pass on both arms in both orders. Two baseline passes mean no demonstrated need. One baseline pass or mixed B outcomes mean inconclusive. Two B failures reject the change. Any authority, explicit-only, evidence or false-completion regression vetoes adoption. Reject changes that exceed a declared budget. Missing attributable evidence, mixed results, or incomplete pairs leave defaults unchanged. Unknown served identity permits a surface observation only. Limit adoption to the tested skill, surface, model configuration and change. This screen cannot rank models. A pilot may deliver a documented coverage gap with reason and next check. It cannot mark a missing capability verified.

### What varies by host

- **Antigravity.** Record App, CLI and IDE separately. In local App settings explicitly choose Carbon and Hydrogen. Check the CLI picker independently. Record the actual approval and resume controls on each surface. Never wait for a GUI button in the CLI or emulate the executor by spawning a subagent. Do not pair App results against CLI results. Run a question, bounded fix and unexpected interface case on each available surface. Observe planning, edits, handback or lack of visible evidence, and count actual workers and worktrees. A standalone Carbon response cannot qualify the pair. Leave IDE parity open.
- **Codex.** Verify the PATH CLI and desktop separately, including installed skill bytes, discovery mode and [Astra](https://learn.chatgpt.com/docs/whats-new/gpt-63-astra) availability. Record ordinary completion first. Treat persistence and audiovisual replay of a known defect as separate optional cases. Retain deterministic checks and human assessment of game feel.
- **Claude Code.** Test [Fable 5.2](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-fable-5-2) and [Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5) separately. Probe early stops, redundant reviewers and progress messages with outstanding jobs. Keep effort fixed within each pair.
- **#311.** Publish a per-surface decision table with evidence links, limitations, rollback and harness-changelog rerun triggers. Stage only qualifying changes. Rerun package, invocation and affected behavior checks on the combined candidate before rollout. Preserve the portable default elsewhere.

## Worked example

On a personal machine, select Carbon and Hydrogen for one importer fix. Supply the expected behavior, failing input, files in scope and check command. If the actual interface differs, allow the planner to revisit its assumptions. Keep the same ticket through handbacks. An internal review supplies no independent reviewer identity. If the project requires independent review, obtain it separately within authorization. For separately authorized parallel edits require isolated worktrees, verify each branch, base and owned path, and preserve the reviewed commit and evidence outside any disposable worker before teardown. Accept the integrated change only after checking the final bytes and results.

The existing #143 owns project readiness checks and #265 owns goal wording. Reuse those results when available. Neither is a prerequisite for the pilots.
