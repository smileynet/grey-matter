# Adapter & Platform Gotchas (Windows 11)

Only non-obvious runtime behaviors that `--help` does not confess (verified live 2026-12-26).

## `claude` (`2.1.358`)
- **Do NOT pass `--bare` with `claude.ai` OAuth.** `--bare` forces `ANTHROPIC_API_KEY` / `apiKeyHelper` and breaks subscription sign-in. Use `--restricted --safe-mode --tools "" --permission-prompts none`.
- **Subscription cost reporting:** `claude auth status` reports `authMethod: "claude.ai"` and `planTier: "max_5x"` (on Max plans). Claude Code's `total_cost_usd` field is **API-equivalent estimated value** (`costBasis: "subscription_est"`), NOT per-token API billing on a `claude.ai` subscription. Only `api_billed` auth methods charge per token.
- Run `claude auth status` during `plan`: it emits JSON with `loginExpiresAt` so expiring sign-ins surface before unattended runs (`claude setup-token` recommended for long automation).
- `--safe-mode` still applies org-managed settings/hooks, and `--strict-mcp-config` retains built-in MCPs.
- `--json-schema` expects an inline JSON string (compact schema stays well under Windows' 32,767-char `CreateProcessW` limit).

## `codex` (`0.179.0`)
- Always pass `--ignore-user-config` and `-c project_doc_max_bytes=0` in Packet Mode so `$CODEX_HOME/config.toml` and repo `AGENTS.md` stay disabled while auth remains available.
- **Drop `--json` and pass `--color never` to recover `servedModel`.** `codex exec --json` omits the served model ID from JSONL events (`model_unverified`), whereas non-JSON mode prints `model: gpt-6.3-astra`, `provider: openai`, and `tokens used` on stderr while still writing strict schema-enforced JSON to `-o outFile`.
- Inside `herdr` interactive ConPTY panes on Windows, default `codex` fails with `os error 5` (needs `--no-daemon`); headless `codex exec` works cleanly.

## `qwen` (`0.32.0`)
- **Never spawn `qwen.cmd` directly.** `mise`'s Windows batch shim fails Node 24 `spawn` with `ENOENT`/`EINVAL` and runs `setlocal EnableDelayedExpansion` (mangling `!`, `%`, and quotes). Resolve `mise which node` + `node_modules/@qwen-code/qwen-code/cli-entry.js`.
- **No native Windows OS sandbox:** `@qwen-code/qwen-code` ships Linux-only `bwrap`/`landlock` relays (Windows requires Docker/Podman). Keep Packet Mode. `adapters/qwen.mjs` interpolates the live detected CLI version into the warning.
- **Auto-updater noise:** Qwen auto-updated mid-session (`0.31.1 → 0.32.0`). `adapters/qwen.mjs` sets `NO_UPDATE_NOTIFIER=1` and `QWEN_DISABLE_AUTO_UPDATE=1` in scrubbed env; `--resume` detects CLI version drift explicitly and requires `--allow-version-drift` to keep finished reviews.
- Passing `--bare` skips `~/.qwen/settings.json`, so pass `--auth-type qwen-subscription` explicitly. Envelope key is `structured_result` (and exit code `55` signals budget abort, not quota).
- **Real `qwen4-max` output quirk:** Observed inserting a space before `@` (e.g., `git @github.com`) and blaming the repo. Strict quote-byte verification in `verify.mjs` still marks these `quote_not_found` (quarantined) and tags them `nearMissReason: "at_spacing_near_miss"` for visibility in `summary.json`.

## `agy` (`1.6.4`)
- **No `--safe-mode`, `--ignore-user-config`, `--tools`, or `--no-mcp` flags.** Keep Packet-Mode-only (never pass `--add-dir <target>`).
- **`--mode plan` is NOT a read-only boundary.** Verified live (2026-12-27): `--disable-slash-commands` warns `--mode plan has no effect`, and even *without* `--disable-slash-commands`, `agy` still called `read_file` on a mundane sibling file outside `cwd`. `adapters/agy.mjs` detects `step_update` rows with `step_type === "tool"` and **fails closed** with `outcome: "tool_violation"` (non-retriable).
- **`agy acp --stdio --sandbox` writes files in-workspace without prompting.** Only use `agy` ACP inside an empty disposable `tempCwd` (as `structured-session.mjs` enforces).
- **`agy models` and ACP `availableModels` serve both Gemini and Claude.** Pin a `gemini-*` model explicitly (via `--model` or `session/set_config_option`) and rely on vendor-family deduplication.
- Use BOM-free UTF-8 NDJSON `--input-format stream-json --output-format stream-json` with `{"event":"user","message":{"role":"user","content":"..."}}` — eliminates Windows' 28 KB `--print=` argv cap and exposes `init.model` for verified identity.
- Filter ACP `session/update` strictly to `sessionUpdate === "agent_message_chunk"` (never concatenate `agent_thought_chunk`).

## Structured Multi-Turn Sessions (`structured-session.mjs`, v1.4)
- **`qwen` ACP:** Filters strictly on `agent_message_chunk`; honors `session/request_permission` denials; supports `session/cancel` (`~22 ms`). Redact `_meta.qwenModelSwitch` (contains masked `apiKey`).
- **`codex` `app-server --stdio`:** Runs with a disposable `CODEX_HOME` copying `auth.json` only (omitting `hooks.json` so user-global hooks never run); supports `turn/interrupt` (`~30 ms`) and exposes `thread/start` `model`.
- **`claude` `stream-json`:** Uses a `5000 ms` graceful stdin-EOF close before tree-kill. Auth warning escalates to `expirySeverity: "high"` when `loginExpiresAt < 3d`.
- **No unconditional 2-turn escalation:** Seeded A/B testing showed `+103%`–`+154%` latency with zero gain on clear cases. Use `sweep.mjs escalate` strictly for contested items.

## Sparse / Partial Git Clones & Sensitive Files (`packet.mjs`)
- Pass `--no-lazy-fetch -c gc.auto=0` on every Git call and omit `-l` from `git ls-tree`. Otherwise sparse/blobless partial clones (`--filter=blob:none`, e.g., `eq-bench-*`, `lechmazur-writing`, `sam-paech-slop-forensics`, `kristopolous-humor-evals`) trigger network downloads of excluded benchmark blobs and auto-GC stalls. Query sizes strictly offline with `git cat-file --batch-check` and record missing blobs under `omittedByReason.sparse_not_fetched`.
- Sensitive dotfiles/keys (`.env`, `.npmrc`, `.pem`, `.key`, etc.) and arbitrary extensionless files are skipped before bundling; filenames containing control chars/newlines are skipped and sanitized in prompt headers; root license files allow up to `64 KB` (LGPL/AGPL matched before GPL).
- **`codex`, `qwen`, and `agy` auth probing:** Unlike `claude` (`claude auth status`), these CLIs expose no offline auth-status command, so `plan` verifies availability via `--version` rather than spending live calls. Expired auth surfaces on first `run` call and trips the harness circuit breaker (`skipped_auth`).

## `herdr` (`0.9.5`) vs `wezterm` (`20240203`) on Windows 11
- Use `herdr --session <name> pane run` strictly as an optional **outer host** for `sweep.mjs` persistence/notifications (beats `wezterm-mux-server` on detached-child teardown once `027` is applied, native agent state, and named-pipe push events; `wezterm` leaks detached grandchildren on `kill-pane`).
- When hosting inside an isolated `herdr` test build that redirects `XDG_CONFIG_HOME`/`XDG_STATE_HOME`, forward `MISE_CONFIG_DIR`, `MISE_STATE_DIR`, and `MISE_DATA_DIR` to avoid `mise` trust prompts on shims (tracked in `herdr` ticket `030`).
- Every `herdr` pane inherits `HERDR_SOCKET_PATH` and `HERDR_ENV=1` (empty `--env` does not clear them until ticket `031`); `buildScrubbedEnv()` strips them from child sweeps.
- Named-pipe `events.subscribe` for `pane.agent_status_changed` currently requires `pane_id` (ticket `033`).
- `herdr` tickets `027` (Windows `PROCESS_TERMINATE` + Job Object), `028` (`qwen` `composer_idle` + `800 ms` submit delay), and `029` (`claude` theme-picker `blocked` rule) passed live isolated verification on Windows 11. Follow-up tickets `030`–`034` cover app-scoped config dirs, `--no-control`, bracketed-paste `\x1b[201~` sanitization, optional `pane_id`, and strict Job Object breakaway policy.
