---
name: tool-surface-audit
description: Audit MCP tool bloat, decide CLI vs MCP for a server, convert stateless MCP servers into agent-first JSON CLIs, or verify and retire deprecated agent tools across repos and machines.
---

# Tool Surface Audit

Keep agent context lean, portable, and free of idle or broken MCP servers. Apply the rules in [tool-surface-design.md](../../../docs/agents/tool-surface-design.md) — do not restate or invent a competing rubric.

## Two phases, in order

Run **Audit**, pause at an approval **Gate**, then **Apply** only approved changes. Do not edit configs, delete data, or refactor servers during Phase 1.

### Phase 1 — Audit (read-only)

1. **Inventory configs:** Inspect global and repo-level harness configs (Antigravity, Claude Code, Codex, Kiro, OpenCode, Crush) and companion plugins. From a grey-matter checkout, run `node scripts/check-mcp-hygiene.mjs --repo <target>` (exit `0` clean, `1` findings).
2. **Measure cost and actual use:** For each server, record:
   - exact tool count and serialized schema bytes (~bytes/4 tokens);
   - actual references inside repo scripts, docs, and skills (`0` references flags unused overhead);
   - overlapping servers (e.g., two bridges serving the same engine or domain).
3. **Classify every tool or server:**
   - **Static / headless / read-only** → CLI candidate.
   - **Stateful / live-editor / real-time / host-OAuth / shell-less** → opt-in companion MCP (`"disabled": true`).
   - **Dormant / deprecated check** → inspect running processes, scheduled tasks, repo last commit, and data-directory disk size + newest file mtime (follow the retirement checklist in [tool-surface-design.md](../../../docs/agents/tool-surface-design.md#4-deprecation-and-retirement-checklist)).
4. **Optional parity spike (non-destructive):** When proposing a CLI replacement, prove parity in a scratch directory against temporary database copies or fixtures (reusing `spike-options` or `prototype`). Verify read-only/guardrail rejections and measure stdout reduction with `--out-json`.

### Gate

Present ranked verdicts — **Keep**, **Convert to CLI**, **Move to Opt-In MCP**, **Remove**, or **Archive (Deprecated)** — with tool/token savings and disk reclaimed. When spanning multiple repos or machines, assemble a visual dark-mode interactive decision brief (via `delivery-dashboard` or `docs/agents/report-format.md`) with recommended defaults pre-selected. Wait for explicit approval.

### Phase 2 — Apply (approved items only)

1. **Convert:** Build the stdlib/native JSON CLI honoring the agent-first CLI contract (`--schema`, `--out-json`, `--input-json`, semantic exit codes, boundary guards). Keep an existing MCP wrapper as a thin delegating adapter only if MCP-only sandboxes still need it.
2. **Split / gate:** Move core skill plugins to `0` always-on MCPs and place optional servers in a disabled-by-default `*-mcp` companion plugin.
3. **Fix hygiene:** Replace hardcoded OS paths with relative paths, delete dead temp-dir configs, and remove duplicate/divergent server definitions.
4. **Retire:** Remove approved stale data directories, disabled tasks, and leftover trust entries. Preserve git repositories as history unless the user asks to delete them.
5. **Verify:** Validate every edited JSON/TOML file parses cleanly, re-run `node scripts/check-mcp-hygiene.mjs --repo <target>`, run unit tests for any new CLI, and check live `mh`/CLI `--schema` execution.
