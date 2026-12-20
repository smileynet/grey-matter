# Codex

For native GUI watching or answering, read [GUI watch qualifications](gui-watch.md).
Verify exact worker/session mapping; app history does not prove live steering.

For an authorized standalone Windows CLI from Codex desktop, use the
[standalone adapter](../../../meta/harness-changelog/scripts/codex-standalone.mjs)
with `exec` or `review` and the original arguments. It removes the inherited
desktop provisioning marker only in the child. Keep the prescribed sandbox
and approvals. Leave native agents, queues and app servers on their own paths.
See [revalidation](../../../meta/harness-changelog/SKILL.md#codex-on-windows).

Source: [ticket 127 results](../../../../docs/agents/research/harness-orchestration-primitives.md#spike-results-codex-2026-10-31),
observed 2026-10-31 on CLI 0.166. Use the current exposed schema over old examples.

For a durable message to an existing collaboration agent, use the
[local message contract](session-messages.md) and
[desktop notification preparation](native-notification.md). Prepare only after
independently selecting the exact live agent and checking the exposed tool schema;
persist attempt-start and invoke only its returned stored action. A local acceptance/intent is not native
receipt. The observed bounded case is one idle owned agent on the current desktop
tool surface. A [later bounded desktop case](../../../../docs/agents/research/session-messaging-desktop-20261103.md)
also records a busy clock-wait turn, idle wakeup and correlated question/completion;
it predates the action-fingerprint extension and does not qualify arbitrary busy
work or crash recovery. The [version-3 case](../../../../docs/agents/research/session-messaging-codex-owned-20261104.md)
records a running-roster observation, correlated question and idle follow-up with
the current stored action. Its exact 30-second clock-hold timing remains unproved.
For the separately conditional CLI route, read the
[fixed queue plan](codex-queue.md); preparation is not native delivery. Registry
generation and an explicitly unknown version are local metadata, not native identity
attestation. Completion must return through the existing native parent channel with
the correlated record; a spool alone cannot wake the parent.

- Dispatch `spawn_agent` with the worker contract. Current app collaboration
  tools share the parent's filesystem: explicitly assign one worktree per worker.
  Use the app's worktree tool when available; otherwise manual git worktree
  isolation, or top-level `codex exec -C <worktree>` for process isolation.
- Current tool names may include `followup_task`, `send_message`, `wait_agent`
  and `list_agents`; older versions use send_input. A message can reach a running
  agent, while followup_task wakes an idle one with its context.
- Use bounded event waits and reread the tracker after each wake. Follow the
  host's wait budget. Never keep a tool wait longer than the host allows merely
  because the old CLI accepted a one-hour timeout.
- Children inherit sandbox/approvals; an agent definition cannot expand them.
  workspace-write did not permit Git metadata writes in the spike.
  The CLI's then-available approve-for-me setting worked under user approval;
  inspect today's CLI help rather than copying that flag. Resolve permissions
  through the host's approval mechanism; do not select bypass as a workaround.
- For a consequential spec review, spawn a genuinely read-only reviewer with the
  ticket. `codex review --base <base>` caught a behavior regression and left a
  clean tree, but its base mode could not take a custom ticket prompt.
- The source defaults said six threads/depth one; eight spawns and a grandchild
  were accepted in the spike, without proving eight ran concurrently.
  Use the live session's advertised cap (including review slots) and no nested
  orchestration. Fresh model/effort overrides depend on the current fork schema;
  the spike confirmed the requested cheaper child model in its rollout.
- Verify every DONE SHA is new and belongs to the assigned worktree; one probe
  reported an old SHA. Both landing modes passed; tkt claims sometimes changed
  status before a sandbox Git failure, so inspect persisted status before retry.
- CLI chat visuals used ASCII and a valid dashboard. App rendering was not
  probed: use supported inline media/widgets, or a usable dashboard link with a
  clearly labeled textual visual. Do not claim an unobserved app render.
- There was no close-agent tool in 0.166. Close only if today's tool exists;
  otherwise report settled workers. Inspect/remove owned merged worktrees.

If shell calls fail with a missing code-mode-host error, verify the executable
installation: the spike hit a stray standalone `codex.exe` copy shadowing the
Bun shim, whereas a healthy package-managed shim on `PATH` launches the
vendored binary with its adjacent helper. This is an installation failure, not
worker progress.

## Current surface notes (2026-11-25, Codex 0.172.0)

- **Models & multi-agent flags:** Bundled defaults advanced to `gpt-6.2-sol`
  (500K ctx) and `gpt-6.2-astra` (272K bundled ctx). `multi_agent` is marked
  deprecated while `multi_agent_v2` is `stable / false`; check the live tool
  schema before assuming v1 vs v2 tool names. At `ultra` effort, Codex fans out
  to subagents automatically.
- **Briefs & budgets:** Codex's built-in prompt treats user instructions as
  outranking skill guidelines; write hard stop-gates as explicit user-safety
  invariants. Keep `AGENTS.md` chains comfortably below the 32 KiB
  `project_doc_max_bytes` cap and avoid assuming `Edit`/`Bash` tool names
  (Codex models use `apply_patch` and `unified_exec`).
- **Hooks:** Project `.codex/hooks.json` is stable, while plugin-bundled hooks
  are ineligible for OpenAI's public plugin directory (`plugin_hooks` lists as
  `removed / false` in CLI 0.172.0).
