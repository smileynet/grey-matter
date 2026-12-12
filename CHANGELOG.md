# Changelog

All notable changes to this project will be documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
aims to follow Semantic Versioning (pre-1.0: breaking changes bump the minor).

## [Unreleased]

### Changed
- Ticket creation guidance now distinguishes sequential creation from shared reservations and explains recovery and offline drafts when the installed tkt supports them.

### Fixed
- Native release checks now require the Kimi package validator via `--kimi` for Kimi archives. Live installation and upgrades remain separate checks.
- Release commands invoked through a symlinked directory now run and report errors instead of silently exiting successfully.

### Changed
- Plugin packages (`agy`, Kiro Crew, DSH, Qwen, copy-mode `.resources-*`, and release tarballs) now ship only runtime skill files, legal notices, declared `runtimeFiles`, and direct runtime docs, cutting built bundle size from ~114 MB to ~2.5 MB. Links to `.tickets/`, `docs/plan.md`, `docs/*.html`, `docs/agents/research/`, and `docs/agents/handoffs/` rewrite to pinned GitHub URLs, and `deploy.mjs check` enforces a 5 MB default budget.
- The `delivery-dashboard` Plan tab's ticket flow now reads left to right as steps, with one line from each prerequisite to the work it unlocks, instead of wrapped rows joined by a shared rail. Cards are compact and show what each ticket unlocks; waiting work is slate rather than red. Above the graph, "Start here" ranks what can start by how much it unlocks, and "Longest remaining chain" names the critical path, which is also highlighted in the graph. Work streams become horizontal lanes. Existing dashboards pick this up when their renderer is refreshed from the template.

### Removed
- The model-tier spike harnesses for tickets 168-171 (13 scripts, their fixtures and four Windows-only gates) and the `windows-only.mjs` stopgap. The findings stay in `docs/agents/research/`; `model-tier-spikes-rerun.md` pins the last commit with the code and says how to rerun each spike.
- The commit and push gates. The Claude plugin no longer installs a push hook (it ran in every project that installed grey-matter), and the Git pre-commit and pre-push hooks and their installer are gone. Proposal 18 rebuilds verification as three stages: pre-push, pre-merge and pre-release.
- `check-repo.mjs`. `scripts/gates.json` declares every check with its stage, and `node scripts/gate.mjs <pre-push|pre-merge|pre-release>` runs them; `pre-release` runs every check, and the release product gate and platform workflow call it. A `gates-coverage` check fails when a check or test script runs in no stage.

### Added
- ZCode (Z.ai Desktop) is a deploy target. `deploy.mjs` carries it in the harness table (`~/.zcode/skills` own root, reads `~/.agents/skills`, project `.zcode`/`.agents`) with plugin detection, so an installed grey-matter plugin is ZCode's copy and nothing is duplicated; audit counts the plugin cache's skills. `install-agents-md.mjs` manages a block in `~/.zcode/AGENTS.md`. The plugin route uses the existing Claude manifest unchanged (ZCode reads `.claude-plugin/` natively).
- `deploy.mjs` refreshes an installed ZCode plugin after edits: it re-syncs the local marketplace and re-copies the cache at the same version (no version bump), prunes superseded version cache directories, and skips cleanly when the ZCode CLI is absent (`ZCODE_CLI` overrides its path).
- Agents keep their disk footprint bounded while work runs, not only at ticket close. Three global rules have agents check free space before a build, test run, simulator, download, clone or copy of tracked files, and stop and tell you under 20 GiB (under WSL, the lower of the distro and its Windows drive). `repository-artifact-hygiene` gains a "While you work" section: measure the first attempt, reference large files instead of copying them, keep the latest three attempts, and let test runners and tools clean up. It also gains per-OS commands for macOS, Linux, Windows and WSL, and a read-only `inspect-footprint.mjs` that reports each scratch folder, build folder and worktree with its size, ticket, citing files and keep list, hard links and open files. It skips active worktrees and recent writes, and rechecks the keep list before you remove anything. `orient` prints free space at session start, and `conformance-audit` flags pytest projects that keep every run.
- A test-environment ladder (`docs/agents/test-environment-ladder.md`) tells agents to answer each question in the cheapest environment that can: static checks, logic, headless, rendered, simulator, then device. It also says which tiers run on every slice, before commit, before merge and before release. `tdd`, `implement`, `implement-spec`, `init-project`, `conformance-audit` and the Godot and Unreal references follow it.
- `node scripts/check-guidance.mjs` reads your global instruction files, Kiro steering and a repo's `AGENTS.md`/`CLAUDE.md` without changing them, and reports paths, commands and skills that no longer exist, steering links to deleted files, files another tool regenerates, oversize files, and rules repeated in both a global and a repo file. It also lists known contradictions with the global rules (`global/conflict-pairs.json`; mark an intended one with `<!-- overrides: <id> -->`) and lines naming files changed since, for you to decide. `sync`, `conformance-audit` and `adopt-project` run it.
- Closing a ticket now cleans up after it: `repository-artifact-hygiene` says what to promote into tracked files, what to keep (only with a stated lifecycle and a bounded history of attempts) and what to delete, including build output and work folders outside the repo. `implement`, `implement-spec`, `wrap-session` and `curate-docs` follow it, and the docs check rejects new citations of `.scratch` files.
- `delivery-dashboard` adds an entry after every closed ticket, showing the feature with a screenshot, mock or wireframe, and a Plan tab listing every ticket, open work first, with progress and what comes next. A snapshot script fills the tab from tkt, and the checker requires a visual on each ticket entry.
- `data-modeling` helps design and review data so invalid states can't be represented, and says when a simpler type is the better choice. `codebase-design` calls it when an interface carries data, and `code-review` uses its review lens when a change touches types or schemas.
- `repository-artifact-hygiene` separates source assets from generated evidence, measures staged Git artifacts read-only, and helps choose storage and recovery without automatic migration or deletion.
- Codex marketplace packaging supplies namespaced skills, with local cache refresh through the same deployer used by the other harnesses.
- `orient` and `wrap-session` connect session pickup and handoff to the current plan and tickets; `conformance-audit` checks adopted repositories against current guidance.
- `delivery-dashboard` keeps one dark, blue status page current after each task: what needs your input first, the latest outcome in your terms, the last five entries at a glance, and every older entry in a searchable history tab. It ships a blank template, a worked example with a walkthrough, and a checker, and labels planned, partial and shipped experiences.
- `spike-options` compares competing designs with throwaway builds, then helps you choose an approach and track its integration.
- Claude Code plugin: add the `smileynet/tkt` and `smileynet/grey-matter` marketplaces, then `/plugin install grey-matter@grey-matter`. It brings in tkt's workflow skills as a dependency. Skills are namespaced (`/grey-matter:code-review`), so they no longer shadow Claude's bundled `/code-review`.
- Kiro Crew: `deploy.mjs` builds a `grey-matter` app with every skill and installs and enables it, so Kiro Crew agents can load the skills. `node scripts/deploy.mjs kirocrew build` builds it alone; `--no-kirocrew` skips it. Reruns skip an unchanged app. When the gateway refuses (an agent is not the local owner, or the app is not yet trusted), deploy names the trust setting and prints only the steps left.
- Antigravity (`agy`) plugins deliver the skills and their referenced resources through the canonical deployer.
- `sync` skill: the inbound twin of `release` — pull the repo current and re-synchronize the coupled pieces (deployed skills, the tkt command surface, ticket IDs, repo invariants), then redeploy the skills to every harness. Orchestrates `verify-tkt-usage`, `check-repo.mjs`, and the installer; reports findings rather than gating the deploy.
- `release` can be started by the agent as well as by `/release`, and first checks for candidates already prepared or staged and how far main has moved past them. Publishing still waits for your explicit request, and now checks that the merge back into main keeps newer changelog entries under Unreleased.
- Release tooling prepares approved local candidates, notes, plugin bundles and checksums without publication. Product and native checks bind evidence to the exact candidate; separately authorized publication uses reviewed artifacts and retries incomplete publication without changing the version.
- `cheat-sheet` skill: a styled, live-generated reference card of every skill by category.
- `adopt-project` relocates a dot-prefixed knowledge folder such as `.memory/` into grey-matter paths with a bundled script that keeps every link resolving and leaves recorded evidence untouched. It now also sets up Git LFS, untracks sensitive files, completes the `.references/` clone index, and reshapes AGENTS.md around who actually reads it.
- `adopt-project` portfolio mode: survey every sibling repo, rank them by freshness, and adopt the freshest first or all of them in batches, each with its own approval gate.
- `adopt-project` files audit findings as review-first migration findings, so the project's own agent confirms or rejects each one before acting on it.
- User-level standing rules: one short `global/AGENTS.md` (verify before claiming done, keep code minimal, trust observation over docs), installed into kiro-cli, Codex, Claude Code, and OpenCode with `scripts/install-agents-md.mjs`. It replaces always-on steering, stays under a 3 KB budget, and never overwrites a file it didn't install.
- `line-craft` skill: write fiction prose and dialogue so feeling is carried by acts and errands. It includes a revision pass and a self-testing catalog of sentimental shapes, which grows from lines the author rejects, plus a standalone checker. The moves come from a study of LucasArts adventure dialogue.

### Changed
- The standing rules ask agents to classify each check's outcome (pass, assertion failure, skip, infrastructure error, timeout, survivor) rather than trusting exit 0, and to say what remains unknown. The writing guide adds reporting a gain that wasn't measured as "not demonstrated here" and counting distinct faults apart from failing assertions.
- `implement` and `implement-spec` scale review to risk: the full two-axis `code-review` for stateful, public-interface, release, deploy, security or hard-to-reverse changes, and a spec check against the ticket otherwise. Each starts by naming the ticket's observable outcome and its main unresolved assumption, and every review writes its expectations from the ticket or spec before reading the diff.
- `scripts/install-agents-md.mjs` installs the standing rules as a marked block inside each global instructions file, so your own rules can share it: it appends to a file without the block, updates only the block, and `uninstall` leaves the rest. It refuses a block you edited by hand or a file another tool generates (`--force` overrides). Files installed by earlier versions migrate on the next install. `--name` and `--source` install other blocks, such as a repo pointer from `init-project`.
- Reports can retain offline usability with versioned local assets or frozen bundles; intentional self-contained HTML remains supported without making every changing dashboard carry embedded evidence.
- One deployer, `scripts/deploy.mjs`, replaces the installer and the agy packager. It picks skill roots so every harness on the machine sees each skill exactly once, counting an installed Claude or Codex plugin. It takes back copies it left elsewhere, and adds `check` and `audit` (unowned dirs, skills a harness sees twice). `install-skills.mjs` and `build-agy-plugin.mjs` still work and forward to it.
- `install-skills.mjs` won't copy skills where Claude Code already loads them from the grey-matter plugin, and it removes copies it put there before, so a skill is never listed twice. `--allow-dual` overrides.
- Release preparation derives every plugin version from the repository's product version. Publication verifies immutable GitHub assets before stable promotion and reports each channel's status and URL, including incomplete outcomes.
- Code reviews compare repository standards and originating requirements, then require findings to be verified before fixes.
- `adopt-project` treats skills a repo ships to its users as product: it audits them but no longer restructures them. `conformance-audit` reports grey-matter's own layout rules as not applicable on such repos.

### Fixed
- `inspect-footprint.mjs` picks the same configured-root families on Linux and macOS as on Windows; before, a large root was cut in filesystem order, so a symlink escape could go unreported.
- `node scripts/deploy.mjs` removes dead skill links that point into this checkout, left by an earlier deploy of a skill since renamed or removed. Other links, live or dead, are left alone.
- Without the `agy` CLI, `node scripts/deploy.mjs` no longer replaces an Antigravity plugin folder it didn't install: a same-named folder or link is refused (`--force` overrides), and its own copy is marked so later runs can update it. A copy left by an earlier run has no mark yet, so update it once with `--force`. Global rules from `scripts/install-agents-md.mjs` now go to `$CODEX_HOME/AGENTS.md` when `CODEX_HOME` is set, beside the skills Codex loads.
- Local Claude plugin audits use the active checkout rather than stale cache folders. Failed or foreign source checks preserve existing skill copies during deployment.
- Plugin bundles retain referenced scripts/resources and required license notices when extracted away from the source checkout.

## [0.1.0] - 2026-10-19

### Added
- 33 agent skills across three buckets: engineering (build), productivity (think/communicate), and meta (tend the skill set).
- Every active upstream skill from mattpocock/skills reviewed and adapted, with a keep/adapt/drop verdict and a committed review note.
- Game-centric development support: a game/app two-regime split across modeling, architecture, review, and prototyping, so games are built as games, not web apps.
- A cross-client installer that deploys skills into every known agent harness on the machine (kiro-cli, Codex, Claude Code, agy, Crush, OpenCode), idempotently and reversibly.
- Project conventions: tkt as the work tracker, an agent-facing docs layout, report-format and skill-authoring guides, and a router (`compass`) over the whole set.
