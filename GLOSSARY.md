# grey-matter glossary

The one shared vocabulary for this repo, used identically in prose, docs, tickets,
and agent instructions. It aligns two bounded contexts: **tkt** (the ticket CLI)
and the **skills** (the adapted mattpocock skill set). Where a word means two
things, this file is the tie-breaker.

Rules of use:
- Prefer the **canonical** term everywhere. The listed aliases are what to *avoid*.
- Two words are true homonyms (`ready`, `spec`); the rulings below are binding.
- Maintenance is continuous: when a skill is adapted and introduces or renames a
  term, update this file in the same change (ubiquitous-language discipline).

## Canonical terms

### ticket
The unit of tracked work: one markdown file under `.tickets/`, managed by `tkt`.
Context: both. _Avoid_: "issue" (the skills say issue; here it is a ticket).

### frontier
The set of open tickets whose blockers are all done, i.e. the work takeable now.
Produced by `tkt ready`. Context: both. _Avoid_: bare "ready" for this concept in
prose when it could be read as the triage label (see **ready**, homonym).

### blocked_by
A ticket's dependency edges: the tickets that must be done before it can start.
Flat list, forms a DAG. Context: both. _Avoid_: "blocking links", "blocking edges"
as the field name (fine in prose; the field is `blocked_by`); prose: "blocker".

### parent / child
Containment: a **child** ticket belongs to an epic **parent** via `--parent <epic-id>`.
Distinct from `blocked_by` (ordering). Use `tkt query --parent`, `tkt ready --parent`,
and `tkt children`; see [tkt conventions](docs/agents/tkt-conventions.md).
Context: both.
_Avoid_: "sub-issue" (skills term; map to child).

### epic
A parent ticket that contains children via `--parent`, excluded from `tkt ready`,
and closed explicitly once its children finish. Context: both.

### assignee
Who owns a ticket in progress. Optionally set by `tkt claim` from `--agent` /
`TKT_AGENT` (skipping other owners in `tkt ready`); solo serial workflows can omit it. Context: both.

### acceptance criteria
The checkable conditions that define a ticket as done. Stored in the ticket's
`validation_criteria` field and the body checkboxes. Context: both.
_Avoid_: "ACs" in prose where unexplained.

### spec  (homonym - see ruling)
The **requirements document** a piece of work is built from (the skills' sense).
This is the canonical meaning of the bare word "spec" in grey-matter.
Context: skills.

### spec-slug  (homonym - see ruling)
The **pointer** stored in tkt's `spec` *field*: a short slug naming the doc a
ticket relates to. The CLI flag is still `--spec`, but the *concept* is the
spec-slug, never confuse it with the spec document. Context: tkt.

### ready  (homonym - see ruling)
Do not use bare "ready" as a noun for a state. Two distinct concepts wear this
word:
- the computed **frontier** (`tkt ready`): open, no open blockers.
- the asserted triage disposition **`triage:ready-for-agent`** /
  **`triage:ready-for-human`**: a human says the brief is complete.
Always use the full canonical term (`frontier`, or the full `triage:ready-for-*`
tag). Never shorten the triage label to "ready."

### triage role / triage disposition
A ticket's triage state, orthogonal to lifecycle `status`. Carried as a
`triage:<value>` tag. Values: `needs-triage`, `needs-info`, `ready-for-agent`,
`ready-for-human`, `wontfix`. Context: skills. _Avoid_: "label" (here it is a
namespaced tag).

### status
A ticket's lifecycle state: `open`, `in_progress`, `done`, `backlog`. One value at
a time, enforced by tkt. Distinct from triage role. Context: tkt.

### tag / label namespace
A `tags` entry on a ticket. grey-matter uses a **namespaced** scheme
(`type:`, `triage:`, `kind:`, `stream:`, `wayfinder:`), declared as closed
single-select `[labels.*]` namespaces in `.tickets/config.toml`; see
`docs/agents/tkt-conventions.md`. Context: both. Undeclared namespaces remain
free-form tags.

## Game-native terms

The engine-neutral vocabulary for the game-native-design guidance
(`skills/engineering/game-native-design/`). Each neutral term lists its per-engine
translation; the engine word is a translation, never the canonical term.

### simulation update step
The code that advances the game every frame. Canonical neutral term; _avoid_ naming
an engine's callback in neutral prose. Translations: Godot `_physics_process` (fixed)
/ `_process` (render); Unreal `Tick` (and physics substepping for the fixed step).

### fixed timestep
A simulation step run at a constant rate independent of frame rate (stable,
reproducible). Distinct from the variable-rate **render step**. Context: both engines.

### the simulated thing
The neutral unit of behaviour in the loop. _Avoid_ node / actor / entity in neutral
prose. Translations: Godot `Node` (module = **scene**, data = `Resource`); Unreal
`AActor`/`UActorComponent` (service = `USubsystem`); ECS "entity" where one exists.

### game feel / juice
The per-frame audio-visual feedback that makes control feel responsive and alive
(easing, screenshake, hit-stop, particles). An engineering concern delivered in the
loop, not a cosmetic afterthought. Context: skills (game-native).

### vertical slice  (false friend - see ruling)
A **false friend** across domains:
- **web sense**: a thin path through every architectural layer, demoable end to end.
  This is the sense the `to-tickets` / `tdd` tracer-bullet language uses.
- **game sense**: a small chunk of the game built to near-final polish, representative
  of the shipped look and feel.
Qualify it ("tracer-bullet slice" vs "polished slice") whenever both domains are in
play; never let the bare term carry the game meaning in a tracer-bullet context.

## adopt-project terms

The vocabulary for brownfield adoption (`skills/meta/adopt-project`, ticket 40). Distinct
from `init-project`'s greenfield scaffolding.

### adopt (vs init)
**adopt**: bring the grey-matter workflow into a repo that **already has code and history**,
characterizing and reconciling around what exists. **init**: scaffold a **fresh/empty** repo
forward from intent. Context: skills (meta). _Avoid_: using "init" for the brownfield case.

### as-is model
The honest description of what a codebase currently **is and does** — vocabulary as actually
named in the code, conventions as actually followed, real build/test commands, known-legacy
areas — built *before* any planning of change. Context: skills. _Avoid_: "domain model" when
you mean the characterized-from-code baseline specifically.

### characterize
To derive the as-is model **from the code itself** (symbols, structure, commit history), not
from stated intent. After Feathers: a running system is its own specification. Context: skills.

### reconcile (vs clobber)
To merge grey-matter's structure with existing agent files **non-destructively** — never
overwrite; classify each existing artifact and integrate around it. **clobber** is the failure
it avoids: overwriting or shadowing what's already there. Context: skills.

### install-semantics / subsume-semantics
The two adoption polarities: **install** applies without an incumbent agent layer;
**subsume** applies when an incumbent layer is being replaced. The
[adoption polarity decision](docs/adr/0002-adopt-project-soft-lens-polarity-gate.md)
and [adopt-project](skills/meta/adopt-project/SKILL.md) own migration and approval rules.
Context: skills. _Avoid_:
"negotiate-semantics" (the earlier name; adopt-project subsumes the incumbent, it does not
defer to it).

### incumbent agent layer
Pre-existing agent scaffolding in a target repo: instructions, a tracker or skills
that distinguish subsume-semantics from install-semantics. Context: skills.
_Avoid_: treating a non-grey-matter tracker as
"absent" just because it isn't tkt.

### conformance-audit
Auditing a repo's existing skills, tool scripts, and agent guidance against grey-matter's
**current** health/maintenance/optimization standards (`skills/meta/conformance-audit`, ticket
42). Called by adopt-project and runnable standalone for ongoing upkeep. Context: skills (meta).

### game-project-audit
Auditing a whole **game** through several independent **lenses**, then rechecking, reconciling and
ranking the findings (`skills/engineering/game-project-audit`). Read-only. Not for apps or services. Context: skills. _Avoid_: bare
"audit" where conformance-audit (agent guidance) or research-audit (citations) could be meant.

## spike-options terms

The vocabulary for the empirical decision discipline (`skills/engineering/spike-options`).
Distinct from `prototype` (one throwaway answering one design question) and from
`improve-codebase-architecture` (candidates compared on paper, not built).

### spike  (homonym - see ruling)
In grey-matter, a **throwaway build that answers a deciding question for one option** in a
multi-option comparison. Each spike *is* a `prototype` (reuse its throwaway/capture
discipline); the plural, run against one shared question, is a **spike run**. Context:
skills (engineering). _Avoid_: "spike" for a one-off prototype with no comparison (that is
just a `prototype`), and the agile "spike = any timeboxed investigation" sense.

### meaningful option
An approach in contention to win a decision, distinct enough to change the answer
rather than a cosmetic variant. Context: skills. The
[spike-options skill](skills/engineering/spike-options/SKILL.md) owns comparison scope.

### deciding question
The single question a spike run exists to answer — the uncertainty that reasoning alone
can't settle and only building reveals, shared by every option in the run.
Context: skills.

### verdict
The agreed outcome of a spike comparison: which option won, which lost and why.
[Spike-options](skills/engineering/spike-options/SKILL.md) owns the recording and
integration procedure. Context: skills.

## delivery-dashboard terms

The vocabulary for the completion-communication artifact
(`skills/productivity/delivery-dashboard`). Distinct from `CHANGELOG.md` (durable, archival,
text) — the dashboard is the living, relevant-now, visual surface.

### delivery dashboard
A single evolving HTML status page, updated after each task, in the **JTBD register**:
an overview of what needs the owner and the latest five entries, over a searchable history
of every entry. Distinct from an archival changelog or per-run report. The
[delivery-dashboard skill](skills/productivity/delivery-dashboard/SKILL.md) owns its
views, entry fields and update rules. Context: skills (productivity).

### ask
An item in a dashboard entry that needs the owner's input: a question, a recommendation,
the options and what it unblocks. Open asks collect in the page's "Needs you" panel.
Context: skills (productivity).

### JTBD register
The dashboard's writing perspective: the person's **job-to-be-done**, the delivered
value and what changes in their experience. Context: skills.

### fidelity ladder
The visual's build/data state: **wireframe** (nothing built), **mocked** (partially
built, representative data) or **live** (shipped, actual data). Labeling and evidence
rules belong to [delivery-dashboard](skills/productivity/delivery-dashboard/SKILL.md).
Context: skills.

## Verification terms

### Git hook  (homonym - see ruling)
A script Git runs at a Git event (`pre-commit`, `pre-push`), from the clone's hook directory
(`core.hooksPath`). It fires for every Git client, human or agent, in that one clone, and only
when installed there. Source of truth: [githooks](https://git-scm.com/docs/githooks).

### agent hook  (homonym - see ruling)
A callback an agent harness runs on its own events (Claude Code `PreToolUse`, `Stop`,
`SessionStart`; Kiro and Codex hooks). It fires only inside that harness, sees tool calls rather
than Git events, and a plugin's agent hooks fire in every project where the plugin is enabled.
Source of truth: each harness's own hook docs. Avoid: "plugin hook" or "Claude hook" as a stand-in
for the kind; name the harness when it matters.

**Ruling:** never write bare "hook". A source's "hook" is translated to one of the two before it is
cited, and a finding about one kind is never applied to the other. A test framework's `before`,
`after` and `beforeEach` callbacks are a third thing: write **test lifecycle hook**.

### stage
One of the three verification points of
[proposal 18](./docs/agents/proposals/18-three-stage-verification.md): **pre-push**, **pre-merge**,
**pre-release**. A stage says *when* a check runs; a Git hook or agent hook is only one way to
enforce it.

### speed phase / stability phase
A project's verification phase, declared by the owner in its `AGENTS.md`
(`Verification phase: speed` or `stability`). **Speed** (the default) keeps one small local `check`
command; **stability** adds the three stages. The owner chooses it; tags and releases do not set it,
because a tagged release can still be pre-production. Avoid: "released project" as a stand-in.

## Cross-context mapping

Match strength is honest (exact / close / broad / narrow); a blank counterpart is
a real gap, not forced equivalence.

| Concept | tkt term | skills term | Match | Canonical in grey-matter |
| --- | --- | --- | --- | --- |
| Unit of work | ticket | issue / loose "ticket" | close | **ticket** (alias: issue) |
| Unblocked open set | ready / frontier | frontier | exact | **frontier** |
| Dependency edge | blocked_by | blocking edge | exact | **blocked_by** (prose: blocker) |
| Fully-specified, agent-can-start | - | ready-for-agent | (no tkt eq.) | **triage:ready-for-agent** (never bare "ready") |
| Requirements document | - | spec | narrow->slug | **spec** (the document) |
| Doc pointer / ref | spec field | - | broad->doc | **spec-slug** (CLI flag `--spec`) |
| Parent/child | parent field, `--parent`, `children` | sub-issue / child | close | **parent** / **child** |
| Category | tags (`kind:`) | category role (bug/enhancement) | broad | **kind:** tag |
| Triage disposition | tags (`triage:`) | triage role/state | broad | **triage:** tag |
| Claim / WIP | claim -> in_progress (optional assignee) | claim (by assignee) | close | **claim** (-> in_progress; optional assignee) |
| Acceptance check | validation_criteria | acceptance criteria | close | **acceptance criteria** (field: validation_criteria) |

## Ambiguities resolved

- **"ready"**: split into **frontier** (computed) and **triage:ready-for-agent**
  (asserted). Bare "ready" as a state noun is retired.
- **"spec"**: the **document** keeps the word; tkt's pointer field is the
  **spec-slug**.
- **"issue" vs "ticket"**: collapsed to **ticket**; "issue" is a skills alias only.
- **"vertical slice"**: a false friend. Web = thin path through all layers; game = a
  polished representative chunk. Qualify it when both domains are in play.
- **"hook"**: split into **Git hook** and **agent hook** (see Verification terms). Bare
  "hook" is retired; name the kind every time.
- **"spike"**: scoped to a throwaway build answering a deciding question for one option in
  a multi-option **spike run** (`spike-options`). A one-off throwaway with no comparison is
  a `prototype`, not a spike; the agile "any timeboxed investigation" sense is not used.
