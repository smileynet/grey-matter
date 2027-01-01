---
name: mcp-build-and-harden
description: Build, audit, and harden MCP servers (stdio/Streamable HTTP), OAuth 2.1 bridges, and paid HTTP API clients (SSRF, redirects, retries, private token files, redaction). Defer MCP-vs-CLI audits to tool-surface-audit. Not for interactive MCP UI apps.
---

# MCP Build and Harden

Design and verify MCP servers, OAuth 2.1 client bridges, and paid third-party HTTP/API clients without auth bypasses, silent truncation, secret leaks, or double-billing.

## Boundaries & references

- **Wrong skill?** Deciding whether a surface should be CLI vs MCP, bloat audits, or retirement belongs to `tool-surface-audit`. Interactive MCP UI apps are out of scope.
- Read these one-hop references as needed:
  - [oauth-and-transport-checklist.md](references/oauth-and-transport-checklist.md): MCP `2025-06-18`/`2025-11-25` OAuth 2.1, discovery, RFC `8414`/`8707`/`9207`/`9728`, CIMD vs DCR, Streamable HTTP, and `stdio` framing.
  - [client-hygiene-and-windows.md](references/client-hygiene-and-windows.md): alias canonicalization, billing-safe retries, pre-hop redirect SSRF, private token files locked before writing (POSIX + Windows), and secret redaction.
  - [security-test-matrix.md](references/security-test-matrix.md): mandatory offline negative test fixtures covering real regressions that escaped first-draft fixes.
- Repo-level pointers:
  - Agent bridge reference: [mcp-engineering-and-hardening.md](../../../docs/agents/mcp-engineering-and-hardening.md)
  - Visual blog-style field guide (for humans): [mcp-build-and-harden-guide.html](../../../docs/mcp-build-and-harden-guide.html)

## Branch 1 — Create (Design-First Gate + Build)

1. **Confirm the shape first.** If the integration is stateless, read-only, or needs no OAuth session/live host state, defer to `tool-surface-audit` for a plain agent-first JSON CLI instead.
2. **Pick one mode:**
   - **Local `stdio` server:** LF-only stdout framing, route all logging/warnings to `stderr`, negotiate `initialize` `protocolVersion` against an allowlist, and emit `structuredContent` only for dict/object payloads alongside text `content`.
   - **Remote Streamable HTTP server:** enforce HTTPS on non-loopback hosts, require `MCP-Protocol-Version` on post-`initialize` calls, allocate/clean up `Mcp-Session-Id` cleanly, and serve RFC 9728 protected-resource metadata with exact `resource` binding. Validate the `Origin` header (reject with `403`), bind local servers to loopback, accept only tokens whose audience is this server, and never pass a client's token through to an upstream API.
   - **On-demand OAuth 2.1 client / CLI bridge:** prefer `probe` / `login` / `list` / `schema` / `call` over always-on MCP context; support optional `--client-id` for CIMD-only servers alongside RFC 7591 DCR.
3. **Bake in day-1 invariants** (details in the two checklists):
   - Canonicalize raw endpoint URLs back to known server aliases before checking approval, cost, or mutating-tool guardrails.
   - Send RFC 8707 `resource` on authorize, `authorization_code` exchange, **and** `refresh_token` grants.
   - Auto-mint `idempotency_key` on mutating calls (skipping `dry_run: true`) and reuse the exact key across reactive `401` retry.
   - Validate every redirect hop before connecting; strip auth headers case-insensitively on cross-origin hops.
   - Create the temp file empty, lock it, and only then write the secret and `os.replace`; abort if locking fails (POSIX `0o600`; Windows `%SystemRoot%\System32\whoami.exe` SID + `icacls.exe *<SID>:F`).
   - Redact secrets *before* truncating error bodies; strip URL userinfo/query/fragment from status and doctor outputs.
4. **Write offline mocks before live probing.** Cover happy paths and attack/failure cases from [security-test-matrix.md](references/security-test-matrix.md) with zero live credit spend.

## Branch 2 — Harden / Audit

1. **Read-only pass first.** Check every MCP server, OAuth flow, HTTP redirect path, retry wrapper, subprocess `argv` call, token writer, error formatter, and `doctor`/status command against [oauth-and-transport-checklist.md](references/oauth-and-transport-checklist.md) and [client-hygiene-and-windows.md](references/client-hygiene-and-windows.md).
2. **Phase findings into scoped tickets** (high risk first, blocking edges in order):
   1. Auth, discovery, issuer/resource trust, and refresh locking.
   2. Transport versioning, session `DELETE` teardown, pagination cycle checks, and `stdio` framing.
   3. Secret storage ACLs, redirect SSRF, billing-safe retries, `argv` hygiene, and redact-before-truncate.
   4. Observability (`doctor`/status sanitized summaries, shared User-Agent, error hints).
3. **Require independent review before closing.** For auth, token storage, SSRF, or billing-guard changes, run a parallel two-axis review (Standards/Security + Spec) via `code-review` (plus a cross-family reviewer when available) and fix confirmed blockers before marking tickets closed.

## Branch 3 — Verify (Checkable Completion Bar)

Do not call the work done until every item passes:

- [ ] Offline unit tests pass for **both** happy paths and every relevant negative/attack fixture in [security-test-matrix.md](references/security-test-matrix.md).
- [ ] Automated tests make zero live paid, mutating, or credit-spending API calls.
- [ ] If live testing is authorized, record a separate 0-credit `probe` / `list` smoke check (never `audio-download` or unapproved mutations).
- [ ] Status / `doctor` / error output is verified free of tokens, API keys, signed query params, and URL credentials.
- [ ] Cross-OS checks account for Windows path shadowing (`%SystemRoot%\System32\`) and `icacls` syntax (`:F`; comma lists need parentheses, so never bare `:R,W`).
- [ ] For remote MCP updates: confirm `DELETE` teardown fires on post-`initialize` failures too, and cursor cycles/limits fail loudly instead of returning partial tool lists.
