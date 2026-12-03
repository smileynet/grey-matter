# Artifact retention across handoffs

Use this reference when a worker, ticket assignment or harness changes while artifacts still
exist. The canonical rule is in [repository-artifact-hygiene](../SKILL.md#ownership-across-handoffs).

## Keep accountability with the artifact

An **active assignee** is responsible for current work. A **retention owner** is the accountable
person or team while an artifact is kept after that assignment ends. Record the retention owner,
why the artifact remains, and an observable end condition in the project's existing registry or
a concise handoff note. For a small task, that note is enough; do not create a second registry.

Use `retained` while the artifact still serves its purpose, `released` only after required
recovery or disposition is recorded, and `unknown` when ownership, purpose or the end condition
cannot be established. Unknown means protect and review; it never means disposable. A `released`
state records that the retention obligation ended; it does not grant new deletion authority.
Follow existing project and user authorization.

When using the footprint inspector's preservation input, represent an unknown retention owner by
omitting `owner` and setting `retention.disposition` to `unknown`; do not use the literal word
`unknown` as an owner identity.

Keep source originals and useful evidence available until their required recovery or disposition
is recorded. Promote compact conclusions when useful, but a promoted summary does not replace a
raw original still needed for recovery, failure analysis or release evidence. Git landing, a clean
worktree, elapsed time, an ended assignment or absent citations alone do not establish that ignored
or private data is recoverable.

## Worked scenarios

| Situation | Handoff record | Result |
|---|---|---|
| A ticket is merged, but its workspace still contains a fixture needed by a dependent ticket. | Name the accountable maintainer, the fixture's purpose, its `retained` state, and the event that ends use (for example, the dependent ticket's replacement fixture is verified). | Keep the original and any useful failure evidence until that event and recovery are recorded. Merge does not release them. |
| Several tickets use one generated reference bundle. | Name one accountable team as retention owner, list the consuming tickets, purpose, and end condition: every listed consumer has finished or released it. | Keep it while any consumer remains; after the last release, record recovery or disposition of required originals before removal. Transfer the note if the active worker changes. |
| A worker is blocked on an external dependency. | Keep the blocked worker as active assignee only; name the project maintainer as retention owner, state why the captured inputs remain useful, and identify the blocker-resolution or replacement-evidence event that ends retention. | Preserve the inputs and evidence through the block. When it ends, record required recovery or disposition before removal. Blocked status is not release. |
| Work moves from one harness to another. | Pass the existing artifact reference and its retention owner, purpose, state and end condition in the handoff. The receiving agent becomes active assignee; it does not become owner unless responsibility is explicitly transferred. | Keep the original and useful evidence in place until the receiving harness verifies access/recovery or disposition is recorded; pass a pointer rather than copying large data into the handoff. |
| No accountable owner or reliable purpose/end condition can be found. | Record `unknown` and what is missing; point to the last known location without copying or altering the artifact. | Protect it and route the uncertainty for review. Age, merge and absent citations do not release it. |

## Conformance when local rules conflict

If two project instructions assign contradictory retention states to the same artifact or scope,
report both instructions and their scope as a **needs-judgment** conflict. Preserve the explicit
project-specific policy while the conflict is unresolved; do not silently rewrite it to match a
generic cleanup default, age threshold or citation check. A project policy that deliberately keeps
an original beyond the general default is not itself a nonconformance. Resolve the contradiction
through the project's existing owner and authorization, then update the policy source of truth.

For example, if a project's general `captures/` note says disposable while its release checklist
requires the original captures until a verified backup, report the same-scope conflict, keep the
explicit release requirement in force, and ask the project owner to resolve it. Do not rewrite
either instruction during the audit.

## Cleanup disposition and space recovery

Distinguish removing items from the workspace from reclaiming physical storage before running
approved cleanup. Do not invent a new approval gate when exact project/user authorization already
exists, and never substitute blanket Trash emptying for targeted disposal.

| Cleanup goal | Supported executor disposition | Required reporting and constraint |
|---|---|---|
| Reversible workspace removal | Move approved targets into OS Trash / Recycle Bin | Report moved target paths, logical/allocated candidate bytes, and remaining Trash batch identity; do **not** claim freed disk space. |
| Free disk capacity | Permanent disposal limited to exact approved targets/batch | Apply exact existing authorization, remove only the authorized batch, preserve all unrelated Trash entries, and measure same-volume free space before/after without exclusive physical attribution. |
| Unknown disposition or unobserved disappearance | Report as `unknown` / `unattributed` | Do not assume Trash, purge, or agent credit; stop and verify before touching remaining data. |

### Physical attribution limits

Never claim "freed X GiB" solely from `du` / candidate allocation or a before/after `df` volume
delta:

- **APFS / copy-on-write clones and hard links** share physical extents until the last reference is removed; deleting one clone reclaims less than its logical size.
- **Open file descriptors** keep unlinked blocks allocated until every holding process closes the handle.
- **Concurrent writers or external volume activity** on the same backing filesystem change free space independently during the operation.

Report candidate logical bytes, candidate allocated bytes (or unavailable), disposition taken
(moved/purged counts and remaining batches), and observed same-volume `freeBytesBefore` /
`freeBytesAfter` / `delta` with `volumeId` as separate fields.

### Worked disposition scenarios

1. **Trash-only move:** Approved executor moves `build/DerivedCache` (`3.2 GiB` allocated,
   `3.1 GiB` logical) to OS Trash. Report: `workspaceRemoved: 1 target`,
   `candidateLogicalBytes: 3328599654`, `candidateAllocatedBytes: 3435973836`,
   `disposition: moved-to-trash (reversible, batch id preserved)`,
   `observedVolumeDelta: 0 bytes on volume dev:2051` — state clearly that capacity was not freed
   because Trash still holds the payload.
2. **Missing batch with no observed purge:** A follow-up check finds the prior `3.2 GiB` Trash
   batch absent, with no purge command or deletion receipt in the inspected run trace. Report:
   `batchDisposition: unattributed (absent from Trash; no observed purge command or receipt)`. Do
   not credit the agent or an earlier step with purging or reclaiming those bytes.
3. **Targeted permanent disposal under exact authorization:** User/project policy authorizes
   permanent disposal of batch `t246-old-derived` while Trash also holds unrelated `user-notes/`.
   Permanent delete targets only `t246-old-derived`, leaves `user-notes/` untouched in Trash, and
   reports separately: `purgedTargets: 1 (batch t246-old-derived)`,
   `candidateLogicalBytes: 3328599654`, `candidateAllocatedBytes: 3435973836`,
   `preservedTrashBatches: ["user-notes/"]`, and
   `observedVolumeDelta: { volumeId: "dev:2051", beforeBytes, afterBytes, deltaBytes, note: "shared volume; includes any concurrent writers/CoW releases" }`.
