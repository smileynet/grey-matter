# Tool Surface Design: CLI vs. MCP

Single source of truth for choosing, designing, packaging, auditing, and retiring agent tool surfaces across repositories and harnesses. Load on demand via pointers; keep standing instructions short.

## 1. Decision rubric (default: CLI)

Pick the lightest surface that fits the job:

| Surface | Use when | Rules |
| --- | --- | --- |
| **CLI (default)** | Stateless read/write ops, file/scene/DB inspection, validation, builds, REST/media wrappers, shell-composable workflows | Always preferred. Works in every shell-capable harness, pipelines, scripts, and offline tests with zero idle token cost. |
| **Opt-in companion MCP** (`"disabled": true`) | Genuinely stateful live attachment (GUI editor, debugger, Ghidra/Frida session), bidirectional real-time stream, host-managed OAuth UI where CLI PKCE/DCR is unavailable, or shell-less sandboxes | Ship separately from skill plugins, disabled by default. Keep server/tool names short so `<plugin>_<server>_<tool>` stays under 64 characters. |
| **Always-on global MCP** (almost never) | Explicit owner justification, zero overlapping CLI coverage, used in nearly every session | Enforce a hard tool-count budget (`< 100` tools). Use progressive `<domain>_manage` rollups when a server exposes dozens of operations. |

## 2. Agent-first CLI contract

Make new and converted CLIs cheap, safe, and predictable for agents:

- **`--schema`:** Print a compact machine-readable JSON contract (`<= 4 KB`, exits `0` without positional arguments).
- **`--out-json <path>`:** For outputs larger than ~2 KB, write full JSON atomically to disk and emit a compact pointer summary (`<= 500 B`: `status`, `out_json`, `bytes`, key counts) to stdout.
- **`--input-json`:** Accept an inline JSON object, `@path`, or `-` (stdin) for nested parameters instead of fragile shell quoting.
- **Semantic exit codes:**
  - `0` — ok
  - `1` — runtime or QA check failure
  - `2` — usage, validation, or not-found error
  - `3` — probe or precondition check failed
  - `4` — guardrail, approval, permission, or auth blocked
  - `5` — remote HTTP, MCP transport, or external error
- **Trust-boundary safety:** Open local read-only SQLite databases with `?mode=ro`, `PRAGMA query_only=ON`, and `PRAGMA trusted_schema=OFF`. Block ambient owner/feed credential env vars in agent readers. Support `--dry-run` before paid or mutating calls. Never print secrets.

## 3. Cross-OS config, plugin split, and auth hygiene

- **Relative paths only in tracked configs:** Use `./vendor/...` in `.mcp.json`, `.codex/config.toml`, `.kiro/settings/mcp.json`, `opencode.json`, and `.crush.json`. Never commit machine-specific paths (`D:/...`, `C:\...`, `/Users/<user>/...`, `/home/<user>/...`) or ephemeral temp paths (`/var/folders/...`, `AppData/Local/Temp`, `/tmp/`).
- **Split skill plugins from MCP plugins:** Keep core skill plugins at `0` always-on MCP servers. Bundle optional remote or heavy servers in a sibling `*-mcp` companion plugin with `"disabled": true`.
- **Single source per repo:** Keep harness MCP config files aligned with one canonical definition; avoid divergent duplicate server entries across `.mcp.json`, `.codex/config.toml`, `.kiro/settings/mcp.json`, `opencode.json`, and `.crush.json`.
- **Non-interactive SSH auth:** On multi-machine fleets, avoid storing CLI tokens exclusively in locked desktop keychains (for example, macOS Login Keychain rejects non-interactive SSH sessions with `User interaction is not allowed`). Verify automated pulls work over non-interactive SSH without interactive prompts.

## 4. Deprecation and retirement checklist

Before removing or replacing an old agent tool across machines:

1. Check running processes and background jobs (no live daemons).
2. Check scheduled tasks / cron / launchd / systemd timers (note disabled vs. active OS tasks).
3. Check global and repo-level harness configs for active server entries and leftover trust entries.
4. Check repo last-commit dates and data-directory disk size + newest file timestamp.
5. Get explicit owner approval before deleting dormant data directories or clones. Default to deleting stale data dirs and leftover trust entries while preserving git repos as history unless told otherwise.

## Related

- Audit and conversion procedure: [tool-surface-audit](../../skills/engineering/tool-surface-audit/SKILL.md)
- Automated config hygiene check: `node scripts/check-mcp-hygiene.mjs --repo <target>`
- Deep-module interface vocabulary: [codebase-design](../../skills/engineering/codebase-design/SKILL.md)
