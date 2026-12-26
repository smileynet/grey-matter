---
name: init-project
description: "Set up a new project's agent conventions once: AGENTS.md, scratch dir, gitignore, tkt, and whatever else the installed skills need tracked. Use when the user asks to initialize a repo for this workflow, or when adopt-project needs the missing plumbing created."
---

# Init Project

Scaffold the conventions the skills assume, once per repo. Explore first, propose, then
write, don't clobber what's already there. The goal is a project where a fresh agent
and the skills both find what they expect.

**Create what's missing, never all-or-nothing.** Each piece of scaffolding is checked and
created independently: if some of it already exists (an `AGENTS.md`, a `.tickets/`), create
only the pieces that are genuinely absent and leave the rest untouched — never bail out of
the whole run because one piece is present, and never overwrite an existing file (reconcile
it per its step, don't replace it). This makes init-project **composable**: a caller like
`adopt-project` can run it on a partially-scaffolded (brownfield) repo, after its own
inventory/reconcile step, and trust it to fill only the real gaps. "Skip what exists" is
non-destructive by construction.

## Process

### 1. Explore

Read the repo's current state before writing anything: is there a git remote, an
`AGENTS.md` or `CLAUDE.md`, a `.gitignore`, a `.scratch/`, a `.tickets/`, a `GLOSSARY.md`,
a `docs/`? Which skills are installed (they decide what needs tracking, see step 3)?
Note a game engine marker (`project.godot`, `*.uproject`) so game projects get the
game-native defaults.

**Check the prerequisites.** This skill set depends on **tkt** (until a no-tkt
optionality path exists). Verify both, and if either is missing, tell the user to install
it before continuing, don't improvise around a missing tracker:

- the **tkt tool** is on PATH (`tkt --version`);
- the **`tkt-core` skill** is deployed to the harness's skill root (so skills like
  `reconcile-tickets`, `to-tickets`, `implement` can call it for the command surface and
  ticket standards). It ships with tkt; deploy it the way that harness installs skills.

### 2. Agent instructions: AGENTS.md primary, CLAUDE.md points to it

`AGENTS.md` is the primary agent-instructions file (the portable standard every harness
reads). `CLAUDE.md` is a thin pointer to it, so Claude Code reads the same source. If
only one exists, reconcile to this shape; never maintain two divergent copies.

- No `AGENTS.md`: create it (move any `CLAUDE.md` content into it first).
- `CLAUDE.md` has real content: move it into `AGENTS.md`, replace `CLAUDE.md` with a
  one-line pointer ("See AGENTS.md.").
- Both exist: make `AGENTS.md` the source and `CLAUDE.md` the pointer.

### 3. Scratch, references, and gitignore

Each of these is created only if absent; if it already exists, leave it and move on.

Create `.scratch/` as the project-local home for non-committed working files (handoffs,
agent notes, throwaway output) and gitignore it. Add a short `## Scratch` note to
`AGENTS.md` stating the rule (if not already present): nothing in `.scratch/` is durable;
anything worth keeping goes in committed `docs/` or a ticket, and at ticket close scratch
and build artifacts are promoted, kept with a lifecycle scope, or deleted (the
`repository-artifact-hygiene` skill's "At ticket close" rule).

Create `.references/` as the place to clone prior-art and reference material. Gitignore
its *contents* but commit a `.references/README.md` (`.references/*` then
`!.references/README.md`). That README is the rehydration index: for each reference, what
it is, why it's a reference here, and the exact clone command, so a fresh checkout on
another machine can re-clone what the gitignored dir lost. Nothing in `.references/` is a
dependency, only material agents read. If `.references/` already exists, confirm its README
is a current rehydration index rather than replacing it.

### 4. Track what the installed skills need

Each skill that carries a convention gets its config set up and a pointer from
`AGENTS.md`. With a grey-matter checkout at hand, keep those pointer lines in one managed block,
so later runs update them without touching the repo's own text: write them to a file in
`.scratch/`, then `node scripts/install-agents-md.mjs --name pointer --source <that file> --target AGENTS.md`.
Set up only what is installed:

- **tkt** (ticket tracker): run `tkt init --write` if `.tickets/` is absent; it adds a
  short tracking block to `AGENTS.md`, and `tkt manual` prints the full rules (from tkt 0.6.0). Point at `docs/agents/tkt-conventions.md` for the tag
  vocabulary, epic convention, and lifecycle. Confirm the gitignored `.context` and the
  push setting fit this repo.
- **domain-modeling / game-modeling**: a `GLOSSARY.md` (and `docs/adr/`) are created
  lazily by those skills, not here; just note in `AGENTS.md` that they are the vocabulary
  source once they exist.
- **game projects**: point `AGENTS.md` at `game-native-design` and `game-modeling` as
  the defaults, and record the engine.
- **verification**: per [local gates](../../../docs/agents/local-gates.md), write
  `Verification phase: speed` and one `check` command in the project's own runner (npm script,
  `just`, `mise`, `make`): tier 0, any round-trip test for persisted data, one headless smoke,
  under 60 s warm. List the single-test command and the slow tier with the environment it needs,
  per the [test-environment ladder](../../../docs/agents/test-environment-ladder.md); ask the user
  for any you cannot find in the build files. Add no Git hook, agent hook or hosted CI. Only when
  the owner declares `Verification phase: stability`: vendor grey-matter's `scripts/gate.mjs` and
  `.githooks/pre-push`, write `scripts/gates.json` with each check's scope and measured time, and
  run `git config core.hooksPath .githooks` only on the owner's opt-in.
- **tool surfaces**: default repo automation and agent helpers to composable JSON CLIs per [tool-surface-design.md](../../../docs/agents/tool-surface-design.md); if an MCP server is genuinely needed, keep it opt-in (`"disabled": true` in a companion plugin) with relative paths only.
- **provider fallback**: add the `## Provider fallback` section in its off state, exactly as
  scaffolded in [provider switching](../../../docs/agents/provider-switching.md#scaffold-start-from-the-off-state),
  then validate it with `node scripts/check-provider-fallback.mjs AGENTS.md` from a grey-matter checkout.
  Turn it on only when the user says which providers and task classes may take moved work.
- Any other installed skill with a project convention: add its config and a one-line
  `AGENTS.md` pointer. Keep `AGENTS.md` to pointers plus the few always-on rules; detail
  lives in the pointed-at docs.

### 5. Confirm and write

Show the user the `AGENTS.md` layout, the `.gitignore` additions, and which skills you
set up. Let them edit before writing. Then write, and tell them what to re-run if they
later install a skill with its own convention.

**When called by another skill** (e.g. `adopt-project`): skip the interactive confirm —
the caller owns its own approval gate — and report back the set of pieces created versus
already-present, so the caller can fold them into its single reviewable commit. Because the
run is create-what's-missing, re-invoking init-project on an already- or partially-scaffolded
repo is safe and idempotent: it creates nothing that exists and overwrites nothing.
