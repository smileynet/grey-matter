# Proposal 28 — CLI-vs-MCP Tool Surface Guidance & Audit Skill

> **Status:** Implemented (`D1`–`D5`, `2026-12-26`)  
> **Date:** 2026-12-26  
> **Interactive decision brief:** [CLI vs. MCP Proposal Brief](../../cli-vs-mcp-proposal-brief.html)  
> **Origin:** Lessons from the 4-machine MCP-to-CLI cleanup, `media-helper` Proposal 21/22, and cross-repo spikes (`sharktank`, `monolith`, `spacejam`, `flamingdragon`).

## 1. Why grey-matter needs this (JTBD & Gap Analysis)

`grey-matter`'s job is to keep agent-assisted development **sharp, portable, low-context-cost, and consistent across projects and harnesses** (currently **52 skills, 0 MCP servers**, standing rules, mechanical checks, and clear promotion boundaries).

Today, `grey-matter` has **zero** operational guidance on choosing, designing, packaging, auditing, or retiring **CLI vs. MCP** tool surfaces — even though it already owns the exact seams where those mistakes happen (`codebase-design`, `conformance-audit`, `init-project`, `adopt-project`, `retro`, `global/AGENTS.md`).

### Six observed failure modes (2026-12-26 4-machine sweep)

| Failure Mode | Observed Example | Cost / Risk |
| --- | --- | --- |
| **Always-on tool bloat** | `rea` (288 tools globally), `godot-mcp-pro` (175 tools propagated into every game repo), `media-helper` (4 default servers), `nvidia-app` (12 unused overlay tools = ~3.7k tokens) | Wastes context window on every turn and triggers hard client caps (e.g., Antigravity's 100-tool limit) |
| **Stateless tools wrapped in MCP** | `grungebytes` `tools/review_mcp.py` (6 read-only SQLite + draft tools), `suno-local` (9 ledger/analysis tools) | Unneeded server lifecycle, duplicate code, harder debugging vs. a stdlib JSON CLI |
| **No agent-first CLI contract** | `mh audio suno-analyze --mir` (`5,647 B` on a 16s clip, lacked `--json`), `mh mcp list suno` (`6,059 B` raw stdout), inconsistent exit codes | Forces retry loops and dumps multi-KB JSON blobs straight into chat context |
| **Cross-OS path & config sprawl** | Same server registered in 4–6 harness files; hardcoded `D:/code/...` breaking macOS; dead `/var/folders/...` temp bridge; 3-way CRLF/branch drift | Breaks silently on other machines and leaves orphaned configs |
| **Dormant / zombie tools** | `mempalace` & `recall` untouched for 2–6 months across 4 machines, `~1.72 GB` stale data, disabled `\RecallIngest` task, stale `.codex` trust entries | Wastes disk, clutters configs, confuses agents into thinking deprecated tools are active |
| **Non-interactive auth traps** | `spacejam` `gh` token stored in locked macOS Login Keychain (`User interaction is not allowed.`) blocking SSH pulls | Breaks cross-machine automation silently until diagnosed manually |

## 2. Applying the Promotion Test (Avoiding Skill Bloat)

Per [`docs/agents/doc-conventions.md`](../doc-conventions.md), adding 4–5 narrow MCP/CLI skills would dilute `grey-matter`'s 52-skill trigger precision. Splitting **read-when-relevant** from **do-on-cue** keeps the surface minimal:

1. **Read-when-relevant** → ONE canonical convention doc (`docs/agents/tool-surface-design.md`, **0 always-on tokens**).
2. **Do-on-cue** → ONE new engineering skill (`skills/engineering/tool-surface-audit/SKILL.md` + `references/`).
3. **Existing workflow seams** → Tiny pointer/checklist updates to 5 existing skills (**0 new skills**).
4. **Mechanical failures** → ONE offline `< 1s` checker (`scripts/check-mcp-hygiene.mjs`) + ONE line in `global/AGENTS.md` (14 → 15 lines).

## 3. Proposed Components

### P1 — Canonical Convention Doc: `docs/agents/tool-surface-design.md`

Single source of truth for **CLI vs. MCP creation, packaging, usage, and retirement**:

1. **Decision Rubric (Default: CLI):**
   - **CLI (default):** Stateless read/write ops, local file/DB inspection, batch/media transforms, anything composable in shell pipelines or automated tests.
   - **Opt-In Companion MCP (`"disabled": true` by default):** Only when a surface genuinely needs (a) stateful live attachment (GUI editor, debugger, Ghidra/Frida session), (b) bidirectional streaming / real-time voice, (c) host-managed OAuth UI where CLI PKCE/DCR is unavailable, or (d) shell-less harness sandboxes.
   - **Always-On Global MCP (almost never):** Require explicit user justification, zero overlapping CLI coverage, and a hard tool-count budget (`< 100` tools — use progressive `<domain>_manage` rollups like `godot-ai` v4 if unavoidable).
2. **Agent-First CLI Contract:**
   - `--schema` returning a compact machine-readable JSON contract (`<= 4 KB`).
   - `--out-json <path>` pointer-first mode for large outputs (`> 2 KB`): atomic write to disk + `<= 500 B` stdout summary (measured `-96.7%` stdout in `media-helper`).
   - `--input-json` accepting inline JSON, `@file`, or `-` stdin.
   - Standardized semantic exit codes (`0` ok, `1` runtime/check fail, `2` usage/validation/not-found, `3` probe/precondition fail, `4` guardrail/approval/auth block, `5` remote/transport error).
   - Safety invariants at the boundary (read-only SQLite `mode=ro` + `query_only=ON`, blocked ambient secret env vars, preview-first/dry-run flags, no secret printing).
3. **Cross-OS Config, Plugin & Auth Hygiene:**
   - Relative paths only (`./vendor/...`), never hardcoded `D:/`, `C:\`, `/Users/`, or `/home/` in tracked configs.
   - Split skill plugins (`0` always-on MCPs) from companion MCP plugins (`"disabled": true`, short plugin name keeping `<plugin>_<server>_<tool>` under 64 chars).
   - Document non-interactive SSH credential handling (e.g., `gh` `--insecure-storage` vs. locked macOS Login Keychain) so multi-machine fleets don't silently fail.
4. **Deprecation & Retirement Checklist:**
   - Before deleting or converting: verify `0` running processes, `0` enabled scheduled tasks, `0` active MCP/repo refs, record newest data mtime & disk size, clean trust entries & data dirs with user approval, and preserve git repos as history unless told otherwise.

### P2 — New Skill: `skills/engineering/tool-surface-audit/SKILL.md`

- **Trigger:** Auditing MCP bloat or idle tool schemas, deciding whether to build/keep an MCP vs. CLI, converting a stateless MCP server into a JSON CLI, or verifying whether an old agent tool is still active/deprecated across machines.
- **Two-phase flow** (mirrors `conformance-audit` — audit first, approval gate second):
  1. **Inventory** — Scan global and repo-level harness configs (Antigravity, Claude, Codex, Kiro, OpenCode, Crush) + companion plugins.
  2. **Measure & Classify** — Record exact tool counts, schema byte/token cost, actual repo references, running processes/schedules, data mtimes, and static vs. live-only split.
  3. **Spike Parity** *(optional, non-destructive)* — Test a throwaway CLI prototype against temp DB/fixture copies before proposing replacement.
  4. **Decision Brief** — Surface ranked keep / convert / opt-in / remove / archive verdicts (using `delivery-dashboard` / HTML brief when multi-repo or multi-machine).
  5. **Apply Approved Changes** — Convert cleanly, gate legacy servers opt-in, clean stale configs/markers, verify JSON/TOML parse and tests.
- **`references/`:** Lightweight scripts/checklists moved out of `SKILL.md` so the skill stays crisp and fast to load.

### P3 — Targeted Updates to Existing Skills (0 New Skills)

| Existing Skill | Minimal Addition |
| --- | --- |
| `codebase-design` | Add short "Agent Tool Seams (CLI vs. MCP)" section pointing to `docs/agents/tool-surface-design.md` |
| `conformance-audit` | Extend Artifact Class 2/3 with MCP config checks: **safe-auto-fix** (hardcoded OS paths, dead temp paths, missing relative entrypoints) vs. **needs-judgment** (zero-reference servers, dual overlapping MCPs, stateless MCP wrappers, missing opt-in split) |
| `init-project` & `adopt-project` | Inventory incumbent MCP configs on onboarding and apply the CLI-first rule before copying presets |
| `retro` | Add 1 diagnostic question: *"Did an idle MCP schema bloat context, or did a noisy CLI dump >2 KB raw JSON into chat?"* |
| `compass` & `cheat-sheet` | Register `tool-surface-audit` under *Codebase and docs health* and `tool-surface-design.md` under *Vocabulary underneath* |

### P4 — Offline Mechanical Checker + 1-Line Standing Rule

1. **`scripts/check-mcp-hygiene.mjs`** (pure Node, `< 1s`, zero deps, read-only):
   - Flags hardcoded OS paths (`D:/`, `C:\`, `/Users/`, `/home/`) in tracked `.mcp.json`, `.codex/config.toml`, `.kiro/settings/mcp.json`, `opencode.json`, `.crush.json`.
   - Flags ephemeral temp paths (`/var/folders/`, `AppData/Local/Temp`, `/tmp/`).
   - Flags missing local relative entrypoints (`./vendor/...`).
   - Flags duplicate server keys across harness files in the same repo pointing to divergent args/URLs.
   - Flags companion `*-mcp` plugins missing `"disabled": true`.
2. **`global/AGENTS.md`** (+1 line, 14 → 15 lines total):
   > *"Tool surfaces: default to composable CLIs (`--schema`, `--out-json`, semantic exit codes) over MCP; ship MCPs only for stateful/live/OAuth/shell-less needs, disabled by default (`docs/agents/tool-surface-design.md`)."*

## 4. Proposed Ticket Sequence (Once Approved)

1. `tool-surface-design-doc` — Write `docs/agents/tool-surface-design.md` + register cross-references.
2. `check-mcp-hygiene-script` — Add `scripts/check-mcp-hygiene.mjs` + unit test fixtures (wired into `conformance-audit`, read-only).
3. `tool-surface-audit-skill` — Add `skills/engineering/tool-surface-audit/` + update `compass`, `cheat-sheet`, and bucket README.
4. `wire-tool-surface-hooks` — Add minimal pointers to `codebase-design`, `conformance-audit`, `init-project`, `adopt-project`, `retro`, and (if D5 approved) 1 line in `global/AGENTS.md`, then run `gate.mjs pre-merge` and `node scripts/deploy.mjs`.

## 5. Non-Goals

- Does **not** ban MCP servers (stateful live editors like `godot-ai`, Ghidra/Frida `rea-mcp`, and host-OAuth UIs remain first-class when opt-in).
- Does **not** create separate skills per harness or per vendor (Suno, Godot, ElevenLabs stay in domain repos/plugins).
- Does **not** auto-delete dormant tools or data without explicit approval.
