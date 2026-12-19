---
date: 2026-12-03
ticket: 224
status: complete
---

# Evaluation of Kiro Crew Drive-to-Green PR Loop (`#224`)

Evaluates whether Kiro Crew's PR stabilization workflow (`~/.kiro/crew/skills/kirocrew-dev/kirocrew-prepare-pr/SKILL.md` and `references/fallback-charters.md`) adds value for grey-matter's local verification and ticket-close flow now that `gate.mjs verdict pre-merge` (`#223`) exists.

## 1. Separation of Kiro Crew `prepare-pr` mechanics

| Kiro Crew component | Scope & mechanism | Verdict for grey-matter | Rationale |
|---|---|---|---|
| **Remote PR/CI loop** (`pr_status.py`, `pr_findings.py --rounds`, `green_age.py` 3-rebase budget, `enable_automerge.py`) | Polls GitHub CI checks, review threads, mergeability, and base-branch drift. | **REJECT** | Assumes GitHub PRs and hosted CI; grey-matter runs local `gate.mjs` stages and commits directly to trunk or local ticket branches. |
| **Long-lived daemon monitor & high loop cap** (`monitor_start`, 24h / 144 cycles, 10-round auto-fix cap) | Background polling daemon for asynchronous remote bots. | **REJECT** | Conflicts with grey-matter's bounded [convergence.md](../../../skills/engineering/retro/references/convergence.md) (`default: 4` critic rounds) and local synchronous gates. |
| **PR thread ledger & `/ai-review override`** (`ADJUDICATION LEDGER`, `references/fallback-charters.md`) | `> ` blockquotes summarizing external bot comments and exemption tokens. | **REJECT** | Ties to GitHub PR comments and bot-specific override commands; grey-matter records exemptions/findings in tickets and git commits. |
| **Provider fallback on exhausted quota** (`fallback-charters.md`) | Switches model/harness lane on exhaustion. | **REJECT (already governed)** | Must obey [provider-switching.md](../provider-switching.md) and repo `Provider fallback` policy (currently `Off`). |
| **Three Questions finding triage** (`SKILL.md:86-100`) | Asks per finding: (1) *Legitimate & in-scope?* (2) *Proportional?* (3) *Self-added by an earlier round -> compare repairing vs deleting?* | **ADAPT** | Directly prevents round-over-round patch accretion ("band-aids on self-added mechanisms") and out-of-scope ballooning inside [implement](../../../skills/engineering/implement/SKILL.md). |
| **Explicit local `gate -> review -> triage` cycle** | Re-runs full local merge gate and independent review on revised candidate until clean or budget boundary. | **ADAPT** | Pairs naturally with `node scripts/gate.mjs verdict pre-merge` and `convergence.md` (default cap `4` rounds, no extra script/daemon). |

## 2. Two-ticket live pilot

The bounded local loop (**implement -> `gate.mjs verdict` -> independent read-only `research` review -> Three Questions triage -> minimal fix + re-gate**, capped at `4` rounds) was piloted on two multi-file ticket batches:

| Pilot | Commit(s) | Rounds | Review cost (steps / wall / in / cache / out tokens) | Findings triaged (fixed vs rejected) | Scope & policy compliance |
|---|---|---:|---|---|---|---|
| **Pilot 1 (`#245`, `#246`)** `inspect-footprint` census & Trash hygiene | `7c066f9` | 1 | `a6cae605`: 29 steps, 98.0s, 117,379 in / 491,116 cache / 14,770 out | `0 blocking, 2 advisory, 3 nit`: review `PASS`; minor follow-ups kept out of ticket churn (`0` extra repair rounds needed). | Zero edits outside `#245/#246`; obeyed `Provider fallback: Off` and `convergence.md`. |
| **Pilot 2 (`#263`, `#130`)** Deployer projection & Antigravity audit | `e3a2913` (`1ed2a2c`), Round 2 (`bbb2d98`) | 2 | `41b48e38`: 77 steps, 238.0s, 193,290 in / 3,122,937 cache / 29,193 out | `1 blocking` (committed `tkt/tools/deploy.mjs` omitted `tools/deployer-vendor.json` seal -> fixed), `3 advisory` (`sharedFiles` omitted from refused-link BFS + all-refused `hasShared` bug + tighter `#130` inventory assertions -> **fixed**; widening `HARNESSES()`/`knownRoots` -> **rejected**, out of scope), `3 nit` (`".gemini"` project root parity & test `join()` cleanup -> **fixed**; blank plugin-dir warning parity -> **rejected** as host noise). | Zero edits outside `#263/#130` (`scripts/deploy.mjs`, `scripts/deploy.test.mjs`, synced `../tkt/tools/`); obeyed `Provider fallback: Off`, `escalation.md`, and 4-round budget. |

### Observed value from the pilot
- Without the independent Round 1 review on `#263/#130`, the committed `tkt` vendor seal (`deployer-vendor.json`) would have stayed dirty/stale on disk (breaking subsequent `sync-release-tools.mjs --deployer --write`), and two real edge cases in `installRoot` (shared docs linking into refused skills, and `hasShared` staying `true` when all skills are refused) would have shipped untested.
- Conversely, applying Kiro Crew's **Question 1 (legitimate & in-scope)** cleanly rejected widening `HARNESSES()` / `knownRoots`, preventing `#130` from drifting into `#143`.

## 3. Verdict — ADAPT

**Adapt** the bounded local pattern into [implement](../../../skills/engineering/implement/SKILL.md) with **4** as the default round cap (matching [convergence.md](../../../skills/engineering/retro/references/convergence.md#critic-review-budget)) and no standalone driver script or daemon:

1. **Loop sequence:** implement/fix -> `node scripts/gate.mjs verdict pre-merge` -> independent review (per risk tier) -> **Three Questions triage** -> fix only legitimate, proportional, in-scope blockers/advisories (file independent issues separately) -> re-verify before close.
2. **Three Questions triage:** Before fixing any reviewer finding, check (a) is it legitimate on current code and required by this ticket's acceptance criteria, (b) is the fix proportional, and (c) did an earlier round add the mechanism—if so, compare repairing vs deleting it.
3. **Boundaries:** Default cap is **4 rounds** (`Continue` / `Finish` / `Escalate` per `convergence.md`); route exhausted rounds or missing host/human gates through [escalation.md](../../../skills/engineering/coordinate-delivery/references/escalation.md); never override failing gates or bypass repo `Provider fallback` policy.
