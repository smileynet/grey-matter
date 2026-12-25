# tkt conventions for grey-matter

How we create, tag, link, and close tickets in this repo. This is the operational
short form; the reasoning lives in `docs/agents/proposals/01-*`, `01b-*`, `01c-*`, and the
vocabulary lives in [`GLOSSARY.md`](../../GLOSSARY.md).

## Ticket shape

A ticket is a unit of **work with a verifiable done state**, not a store for
reference material.

- **Make it a ticket** when the piece is independently verifiable (its own
  acceptance criteria) and could be the next frontier item.
- **Point at a doc** when the detail is explanatory. Review notes, lens analyses,
  and research findings live in committed docs; the ticket references them with
  `--spec <spec-slug>` or a body link.

Physical layout:
- Tickets: `.tickets/NN-slug.md` (managed by `tkt`).
- Per-skill review notes: `docs/agents/skill-reviews/<skill>.md` (+ an index).
- Lens docs: `docs/agents/lenses/`.
- Research findings: `docs/agents/research/`.
- Proposals / conventions: `docs/agents/proposals/`, this file, `GLOSSARY.md`.

## Ticket numbers across branches

Use the ID returned by the CLI. Never calculate the next number from a checkout. Check `tkt capabilities` for `allocation` and `draft` before using them. Clients without them, including published 0.4.0, need one designated ticket creator across all branches. Publish each creation before the next request.

From tkt 0.6.0, creation checks the tracked upstream and the project's integration branch. Without reservations, two concurrent writers can still choose the same number. Reservations are off unless a project sets `[allocation] mode = "reserve"`; grey-matter has not. Only use parallel creation after the maintainer has reconciled outstanding branches, protected and initialized the shared ledger, enabled that setting and upgraded every writer. GitHub branch protection with reservations is unrehearsed as of 2026-12-25. Never merge the ledger branch. Do not change the publication upstream to choose a number.

In reserve mode use `tkt new` or `tkt batch` normally. Keep the request key from JSON. On interruption inspect `tkt allocation` and Git status. Publish an existing commit before clearing its marker. Retry the identical request only if no ticket was created. Use `tkt draft <slug> --body "text"` offline. Dry-run IDs are illustrative. Never fall back to hand-numbering or disabling reservation. Review proposed merges for duplicate IDs.

## Lifecycle

`tkt ready` (pick the frontier top) -> `tkt claim <id>` (-> in_progress) -> work ->
`tkt close <id> --check-all --resolution "..."`.

- Never hand-edit a ticket's status to `done` (skips the close gates).
- **Amend the existing acceptance checklist.** Put new acceptance checkboxes in the
  first canonical `## Acceptance criteria` section; keep follow-up explanation in
  its own section. Resolve `--ac` indices from that checklist and verify the intended
  checkbox bytes after editing. Observed tkt 0.4.0 (`e755765`) left out-of-range
  selections unchanged even when another field in the same edit succeeded. Other
  sections may contain procedural checklists; they are not automatically acceptance
  criteria. This is an authoring convention, not a new Markdown validator.
- **`tkt new` seeds a `TBD` body; fill it before the ticket is on the frontier.** Even
  with `--vc` (which sets `validation_criteria` in frontmatter), the ticket *body* is a
  template stub (`## What to build` / `## Acceptance criteria` → `TBD`). An **`open`**
  ticket with a stub body trips `tkt validate`'s `stub-body` warning (a `backlog` ticket
  does not). So for a substantive ticket, fill the body in the same pass as creation — the
  fresh-agent context (intent source, files to read, behavioral outcome) and the AC
  checkboxes — rather than leaving a placeholder on the frontier. Park as `--status
  backlog` only if you genuinely intend to flesh it out later.
- **Create substantive tickets with `--vc` so `close --evidence` maps.** `tkt close --evidence`
  attaches one evidence item per **`validation_criteria`** (frontmatter) entry. A ticket that
  has only `## Acceptance criteria` checkboxes in its body but no `validation_criteria` gets
  `--evidence ignored: ticket has no validation_criteria to map it to` at close, and the
  evidence is dropped. So pass `--vc "..."` (repeatable, one per acceptance criterion) at
  `tkt new` time for any ticket you'll close with evidence. (Config only *warns* on missing
  evidence, so this is a convention, not a gate — but the warning means lost evidence.)
- **Done and cancelled are different terminal outcomes.** Use `tkt close` only for
  verified delivery, with `--check-all` and evidence for each validation criterion.
  Never hand-edit status or claim a later checkbox edit as proof of an earlier run.
  Retire abandoned, superseded, or duplicate work through `tkt cancel`, not successful closure. On installed
  tkt 0.4.0 (`898ceb5`, help checked 2026-11-03), `tkt reopen ID` returns a
  **cancelled** ticket to open and preserves its history; this does not establish
  support for reopening a done ticket. Inspect current `close`, `cancel` and
  `reopen` help before relying on lifecycle behavior from an older version.
- **Do not force a close to get past a gate.** Fix the gate, or cancel the ticket if the work
  will not be done. `tkt close --force` past an unmet gate needs `--resolution` saying why
  (from 0.6.0), and `tkt audit` lists it as `forced-closure`.
- **Upgrade every writer on a board together.** Published 0.4.0 skips tickets that a newer
  client cancelled, and its `validate` fails.
- `tkt note 01 02 --append "..."` puts one note on several tickets in one commit (from 0.6.0).
- Use `--status backlog` only for deliberately parked work.
- grey-matter's `.tickets/config.toml` has push enabled, so `new`/`claim`/`close`
  commit and push. Await each Git push or tkt mutation through its final result
  before starting another write in this repository. After a push error, fetch
  and compare `HEAD` with its upstream before retrying; a concurrent push may
  already have published the commit.
- **Discover against the installed CLI.** Use `tkt capabilities -o json` for the
  structured command/flag inventory, then `tkt <cmd> --help` for the invocation you
  need. The installed 0.4.0 manifest includes `new`'s `tags` and `vc` flags; the
  earlier blanket claim that they are missing is obsolete. Parse only the needed
  command/fields rather than dumping the entire manifest into context. Use
  `verify-tkt-usage` to check a workflow pack against its exact CLI version.

## Tag vocabulary (namespaced)

All label-shaped vocabularies are namespaced tags. Keep the set small; a new tag
value should be a deliberate addition to this table.

| Axis | Prefix | Values | Cardinality |
| --- | --- | --- | --- |
| Work type | `type:` | review, lens, research, decision, chore | 0..1 |
| Triage disposition | `triage:` | needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix | 0..1 |
| Category | `kind:` | bug, enhancement | 0..1 |
| Stream / area | `stream:` | skills-review, game-lens, tooling, test-verification, orchestration, migration, guidance | 0..1 |
| Wayfinder | `wayfinder:` | map, research, prototype, grilling, task | 0..1 |

Use `tkt context stream:<name>` to scope a working session so new tickets inherit
the stream tag.

These five `[labels.*]` namespaces are declared with `single_select = true` in
`.tickets/config.toml`; `tkt validate` enforces closed value sets and 0..1
cardinality while leaving undeclared prefixes free-form.

## Dependencies and the frontier

- Sequence work with `blocked_by`; let `tkt ready` surface the next item (it sorts
  by priority then lowest id).
- **`tkt edit --blocked-by` *replaces* the whole list, it does not append.** To add one
  blocker to a ticket that already has some, pass the full set (`--blocked-by
  45,46,47,48,49,50,51,57`), not just the new id — otherwise you silently drop the
  existing edges. Confirm with `tkt query` after editing.
- `tkt validate` guarantees no cycles and no dangling edges.

## Epics (parent / child)

An epic groups child tickets through native `--parent <epic-id>` (`tkt new`,
`tkt batch`, or `tkt edit`).

- Parent containers are automatically excluded from `tkt ready`.
- Inspect an epic's children with `tkt query --parent <id>`, its eligible frontier
  with `tkt ready --parent <id>`, and computed progress with `tkt children <id>`.
- `tkt children` reports progress without auto-closing the parent; close the epic
  explicitly with normal acceptance and evidence gates once its children finish.
- Keep `blocked_by` strictly for ordering prerequisites, never for containment.

## Claiming / WIP

`tkt claim <id>` moves a ticket to `in_progress`, which drops it off the frontier.
It also optionally records `assignee` from `--agent` / `TKT_AGENT` (causing
`tkt ready` to skip tickets owned by another identity). Solo serial workflows
leave `assignee` unset and rely on the `in_progress` soft lock; adopt `--agent`
when running parallel agents.

Release a stale claim with `tkt unclaim <id> --older-than 24h`, which shows the owner and idle
time and changes nothing until you add `--apply`. `tkt edit <id> --status open` keeps the old
`assignee`, so the ticket stays hidden from everyone else.

## PRs

PRs are **not** a request surface here. Tickets close via `tkt close`, never via a
merged PR. (Only the `triage` skill reads this flag; default off.)

## Verbiage

Use the canonical terms in [`GLOSSARY.md`](../../GLOSSARY.md). The two binding
homonym rulings: say **frontier** (never bare "ready") for computed-ready work and
the full **`triage:ready-for-agent`** for the asserted label; **spec** is the
requirements document, the tkt pointer field is the **spec-slug**.
