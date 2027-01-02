---
name: compass
description: Find which skill or flow fits your situation. A router over the skills in this repo. Use when you (or the agent) are unsure which skill to reach for, want to see how the skills fit together, or ask "what should I use for X".
---

# Compass

You don't remember every skill, so ask. This is the map over the set, for a human choosing a tool and for an agent unsure which skill a task calls for.

Before stating what a skill does or recommending a step be skipped, read that skill's SKILL.md: the summaries here are for orientation only, and they can drift from what a skill now does.

A **flow** is a path through the skills. Most paths run along one **main flow**, and on-ramps merge onto it. Everything else is standalone, a vocabulary layer underneath, or part of maintaining the set itself.

## The main flow: idea -> ship

The route most work travels. You have an idea and want it built. The tracker throughout is **tkt** (`tkt ready` for the frontier, `tkt new`/`claim`/`close`, `blocked_by` for edges); see `docs/agents/tkt-conventions.md`.

1. **grill-with-docs** sharpens the idea by interview. Start here whenever you are **working in a working directory**: it's stateful, retaining what it learns in `GLOSSARY.md` and ADRs. (No working directory? Use **grill-me** instead, under Standalone. Both run the same **grilling** primitive; grill-with-docs is the one that leaves a paper trail, which makes it the better of the two whenever a repo is there to leave it in.)
2. **Branch: can you settle every question in conversation?** If a question needs a runnable answer (state, business logic, a UI you have to see, a game mechanic you have to feel), detour through a prototype, bridged by **handoff** in both directions:
   - **handoff** out, then open a fresh session against that file,
   - **prototype** to answer the question with throwaway code (logic demo, UI variants, or a Godot game-feel scene),
   - **handoff** back what you learned, and reference it from the original idea thread.
3. **Branch: is this a multi-session build?**
   - **Yes** -> **to-spec** (turn the thread into a spec), then **to-tickets** to split it into tracer-bullet tkt tickets, each declaring its **blocking edges**. Then choose the execution scope:
     - **implement** per ticket, clearing context between each one. `tkt ready` surfaces the frontier (any ticket whose blockers are done); each ticket is self-contained, so the last one's context is disposable.
     - **coordinate-delivery** when the user has authorized a session outcome over scoped frontier tickets: isolated workers, critic/resource accounting, recovery through every batch and parent-owned integration. Agents may select it only within existing user authorization; selection grants no additional authority.
     - **implement-spec** is user-invoked for a whole spec on one integration branch. Do not call its restricted entry point from another skill or reproduce its procedure to bypass a refusal; ask the user to authorize that separate workflow when appropriate.
   - **No** -> **implement** right here, in the same context window.

   Either way, the code gets built by driving **tdd** (one red-green slice at a time) and closes out with a review scaled to risk: **code-review**, a two-axis review (Standards + Spec) that **files its findings as tkt tickets**, for a consequential change, and a spec check against the ticket for a small, reversible one. Reach for **tdd** on its own to build a concrete behaviour test-first without a full spec, and **code-review** on its own to review a branch or PR against a fixed point.

   When the work goes up as a pull request, **pr** shapes the body: the smallest visual that shows the change, before/after evidence, and a one-way or two-way door call. It's model-invoked, so the agent reaches for it whenever it writes a PR.

4. **retro** closes the loop. After a build, especially one that went sideways, it reads the session from a **fresh context** and suggests changes to the agent's **environment**, not the code: navigation pointers, automated checks, the coding standards code-review enforces, steering, tooling. Mechanical mistakes become deterministic checks; judgement calls become coding standards.

### Context hygiene

Keep steps 1-3 in **one unbroken context window** (don't compact or clear until after to-tickets) so the grilling, spec, and tickets build on the same thinking. Each implement then starts fresh from its ticket. Run retro in the session it looks back on, or point it at that session's log.

The limit is the **smart zone** (~150k tokens on current models) within which the model still reasons sharply. If a session approaches it before to-tickets, compact at the nearest phase boundary and carry on (see Phase boundaries).

## On-ramps

A starting situation that generates work, then merges onto the main flow.

- **Bugs and external requests piling up** -> **triage**. It adapts an external request (a GitHub issue/PR) into a tkt ticket, moves it through triage roles, and produces agent-ready tickets that **implement** later picks up. Triage is for work you **didn't create**; tickets that to-tickets produced are already agent-ready, so don't triage them.
- **Something's broken** -> **diagnosing-bugs**. For the hard ones: the resistant bug, the intermittent flake, the regression between two known-good states. It refuses to theorise until it has a **tight feedback loop** (one command that already goes red on this bug), then fixes with a regression test. After the fix, run **retro** to ask what would have prevented it; if the real finding is there's no good seam to lock it down, that's a job for **improve-codebase-architecture**.
- **A huge, foggy effort: a greenfield project or a build too big for one session** -> **wayfinder**, the most demanding flow here. When the way to the destination isn't visible yet, it charts a **shared map** of **decision tickets** (a tkt epic) and resolves them one at a time, producing **decisions, not deliverables**, until the way is clear. When the map clears it **hands off, it doesn't build**: merge onto the main flow at **to-spec**.
- **An existing codebase to bring under the workflow** -> **adopt-project**. The brownfield on-ramp (the counterpart to `init-project`, which is greenfield): it characterizes the repo's **as-is model** from the code, reconciles grey-matter's structure around what exists (**subsuming** an incumbent agent layer, not clobbering or deferring to it), seeds a **triaged** board, and wires the plumbing — ending in a *fully adopted* repo. Then it **recommends `wayfinder`** for forward work and stops; adoption is bounded by what's derivable from the repo as it is.

## Codebase and docs health

Not feature work, just upkeep.

- **improve-codebase-architecture** keeps the codebase good for agents to operate in. It surfaces **deepening opportunities** (classified by regime: deep modules for services, data-oriented for a game's frame loop); picking one _generates an idea_ you take into the main flow at grill-with-docs. **codebase-design** is the bench you design the chosen one on.
- **game-project-audit** answers "what state is this game in, and what should we do first?" It is for games, not apps or services. Say "run a game project audit" to start it. Several read-only audits (architecture, interface, art, performance, tests, conformance) look at the game at once, then a coordinator rechecks, reconciles and ranks what they found. The owner picks a batch and **to-tickets** slices it. For one diff use **code-review**; for the repo's agent guidance use **conformance-audit** below.
- **curate-docs** keeps the knowledge base tended: promote a mature note into a skill, move a skill's private reference into its `references/`, prune stale docs. (It also owns keeping this map honest.)
- **conformance-audit** measures a repo's skills, tool scripts, agent guidance, and docs against grey-matter's *current* standards, then applies the mechanically-safe fixes behind an approval gate (judgment calls are surfaced, not auto-applied). Standalone it re-conforms a repo as the guidance drifts; `adopt-project` calls it as a pipeline step.
- **tool-surface-audit** audits MCP tool bloat, decides CLI vs. MCP, converts stateless servers into agent-first JSON CLIs, and verifies/retires deprecated agent tools across repos and machines.
- **mcp-build-and-harden** builds, audits, and hardens MCP servers (`stdio` or Streamable HTTP), OAuth 2.1 clients/CLI bridges, and paid HTTP/API clients (SSRF, redirects, retries, private token storage, secret redaction).
- **blender-inkscape-cli** scripts headless Blender and Inkscape: launch flags that catch failures, export and import traps, and proof of the output.
- **repository-artifact-hygiene** classifies source assets, generated evidence and reproducible inputs before choosing Git, LFS or bundles. Inspect staged candidates during work; use a selected tree or bounded history for an explicit audit. It owns storage/retention/retrieval assessment and the close-time rule for a ticket's scratch and build artifacts (promote, keep with a lifecycle scope, or delete), while report format, Git operations, billing and machine-wide cleanup retain their owners.

## Vocabulary underneath

References that run *beneath* the other skills, each the single source of truth for its vocabulary. Reach for them when the **words**, not the process, are the problem; or let the skills above pull them in. The pair splits by regime, app vs game:

- **domain-modeling** / **game-modeling**: sharpen the project's *domain* language (DDD-style for apps; the game-domain counterpart for game systems). The active discipline grill-with-docs drives to keep `GLOSSARY.md` clean.
- **codebase-design**: the deep-module vocabulary (module, interface, depth, seam, adapter, leverage, locality) for a module's *shape*. **game-native-design**: the game-native philosophy (the loop, simulation state, determinism, feel) that keeps game code from feeling like a web app. tdd and improve-codebase-architecture speak both, routed by project type.
- **data-modeling**: the *shape of data*, so invalid states can't be constructed (sum types, wrapper types, parse at the boundary, one fact in one place), and when to stop. codebase-design calls it when an interface carries data; code-review passes its review lens when a diff changes types or schemas.
- **tool-surface-design.md** (`docs/agents/tool-surface-design.md`): the single source of truth for choosing CLI vs. opt-in MCP, the agent-first CLI contract (`--schema`, `--out-json`, semantic exit codes), cross-OS config hygiene, and tool retirement.
- **mcp-engineering-and-hardening.md** (`docs/agents/mcp-engineering-and-hardening.md`): agent pointer to the `mcp-build-and-harden` checklists and the human-facing visual field guide (`docs/mcp-build-and-harden-guide.html`).

## Phase boundaries

A **phase** is a chunk of work inside a session. At the **boundary** between two you have five options, and picking between them is the fuzziest decision in this map: **Continue**, **clear**, **handoff**, **subagent**, **compact** (the default, at the bottom of the tree, not the first reach). Read [PHASE-BOUNDARIES.md](PHASE-BOUNDARIES.md) for the ordered tree and why the primary-source cost makes Continue the one to rule out first. Make the decision **at** a boundary; mid-phase, continue or split the rest into subagents.

## Session bookends

A session has a start and an end, and skills bracket it. At the **start**, `orient`
reads the frontier, any in-progress thread, and the last session's `.scratch/` handoff,
flags stale WIP, and proposes a next step (using this map for the routing). At the **end**,
`wrap-session` is the single closing command: it runs `reconcile-tickets` (groom the board)
then `retro` (groom the environment), and then **lands the cheap mechanical findings** —
writing the check, guardrail, or project-level skill/note a recurring issue calls for
instead of only filing it. `handoff` writes the pickup doc that `orient` reads next time.
(Run `reconcile-tickets` or `retro` alone when you want just one pass.) The loop closes:
handoff writes → orient reads; reconcile sets the order → orient reads it.

## Standalone

Off the main flow entirely.

- **grill-me**: the same relentless interview as grill-with-docs, but **stateless** (saves nothing, builds no `GLOSSARY.md`). For when you're **not in a working directory** (a plan, a design, a piece of writing). In a repo, prefer grill-with-docs.
- **grilling**: the interview primitive itself (rounds, the frontier; facts are the agent's job, decisions are yours). grill-me and grill-with-docs are the named ways in; triage, wayfinder, and improve-codebase-architecture run it internally.
- **prototype**: throwaway code that answers one design question, by branch: a logic demo (shareable HTML), UI variants (radically different layouts), or a game-feel scene (Godot, greybox, tuning sliders). The answer folds into real code; the prototype is kept as a primary source on a throwaway branch, pointed at from its ticket.
- **spike-options**: when a hard-to-reverse choice is cheap to spike and reasoning cannot settle it, build every meaningful option against one deciding question, then review a verdict and integration plan.
- **delivery-dashboard**: keep one dark HTML status and decision page current: a **Decisions** tab for interactive multiple-choice project decisions (context, pre-selected recommendation, freeform feedback box, and one-click copy-answers-for-chat), what needs your input, the latest outcome with a visual, five recent entries, a searchable history, and a Plan tab of every ticket. Ships a blank template, worked example, ticket-snapshot script, and checker.
- **status-report**: write low-cognitive-load in-chat status updates focused on user outcomes, clickable review links (LAN mDNS + Tailscale via the hub when configured), and next steps, keeping plumbing in tickets or dashboard details. Also works mid-chat to compress a noisy reply.
- **research** / **research-audit**: research delegates reading legwork to a **background agent** that investigates **primary sources** and leaves a cited markdown file in `docs/agents/research/`. research-audit is the fresh-context validator that re-checks those citations and scores them. The findings feed the main flow at grill-with-docs.
- **to-questionnaire**: when what's blocking you is in **someone else's** head, it writes them a Markdown questionnaire aimed at the gap (for interactive HTML decision pages for the repo owner, use **delivery-dashboard** instead). What comes back is material for grill-with-docs or to-spec.
- **wizard**: for the steps only a **human** can take (provisioning, credentials, CI secrets, clicking an unfamiliar dashboard, a one-off migration). It generates an interactive bash script that walks the human through and writes captured values to a **sink** (`.env`, CI secret). Model-invoked, for where a human is genuinely in the loop.
- **writing-for-agents**: the reference for writing documents agents consume (skills, `AGENTS.md`, pointed-at docs).
- **line-craft**: the reference for writing fiction lines people read (prose, dialogue): feeling as acts and errands, a shape catalog that grows from rejected lines.

- **teach**: learn a topic over multiple sessions in a stateful workspace, the agent tutors you, grounding lessons in trusted fetched sources and gating mastery on demonstrated retrieval. For acquiring a skill or concept, not shipping code.
- **wait-what**: a mid-conversation corrective when a message didn't land. Fire it inside any other skill and the agent re-pitches with the context it assumed, in plain active-voice sentences, using the `GLOSSARY.md` vocabulary.

## Maintaining this set

Meta skills that build and tend the skill set itself, not feature work. They live in the `meta` bucket (`skills/meta/`); see `docs/agents/maintenance-skills.md` for the strategy.

- **init-project**: the **precondition**, run before your first flow to configure the tkt tracker, triage tags, and doc layout the other skills assume.
- **adopt-project**: the brownfield counterpart to init-project (also an on-ramp above) — bring the workflow into a repo that already has code and history by characterizing its as-is model, subsuming/reconciling what exists, seeding a triaged board, and wiring plumbing; calls init-project / domain-modeling / conformance-audit / triage, recommends wayfinder.
- **review-skill**: the method for reviewing an upstream skill and deciding keep/adapt/drop/new when adapting it into this set.
- **curate-docs**: promote/move/prune agent-facing docs (also listed under health above).
- **cheat-sheet**: list every skill by category with a one-line description, the quick reference card. (This map, `compass`, is the fuller router; cheat-sheet is the flat index.)
- **release** (+ **changelog**, **readme**): prepare, verify and stage versioned GitHub/plugin artifacts; publish or resume only when requested. The release contract owns versions, channels and one publisher per repo. **sync** pulls and refreshes local installs through one deploy command.
- **reconcile-tickets**: end-of-session ticket-board hygiene, make open tickets current, capture untracked work, set the frontier ordering. Pairs with `retro` (board vs environment).
- **wrap-session**: the single closing bookend that orchestrates the end-of-session wrap, runs `reconcile-tickets` then `retro`, then **lands** the cheap/unambiguous mechanical findings (writes the check, guardrail, or project-level skill/note) rather than only filing them. The session-end twin of `orient`.
- **orient**: the start-of-session bookend, read the frontier + in-progress threads + the last session's `.scratch/` handoff, flag stale WIP, and propose a concrete next step naming the skill or flow that fits. The session-start twin of this router: `compass` routes by situation mid-session, `orient` routes by session state at the start and defers here when the pick isn't obvious.
- **verify-tkt-usage**: check the tkt commands the skills inline against the live `tkt capabilities` manifest; run it after a tkt upgrade to catch drift.
- **harness-changelog**: the same idea for the harnesses themselves: detect a Claude Code, Codex, Kiro, Kiro Crew, agy, Crush or OpenCode upgrade against the hashed baseline in `docs/agents/harness-surfaces/versions.json`, read its changelog, and propose updates to the harness references, `harnesses.md` and skills.
- **sync**: the inbound twin of `release` — pull grey-matter current and re-synchronize the coupled pieces (deployed skills, the tkt command surface, ticket IDs, repo invariants), then redeploy the skills to the harnesses. Orchestrates: hands tkt-drift to `verify-tkt-usage`, suggests `reconcile-tickets` when the board needs grooming, and runs `gate.mjs pre-merge` + one `deploy.mjs` run (roots and plugin refresh). Reports findings, doesn't gate the deploy; the only hard stop is a non-fast-forward pull.
