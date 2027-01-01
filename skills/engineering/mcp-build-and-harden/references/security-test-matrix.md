# Security Regression Test Matrix (Offline)

Every rule below maps to a real defect that slipped past a first-draft implementation or mock. Run these completely offline with zero live paid API calls.

| Area | Negative / Attack Fixture | Expected Outcome |
| --- | --- | --- |
| **RFC 9728 / `WWW-Authenticate`** | Multi-header `401`: `Basic realm="Bearer"` plus a valid `Bearer resource_metadata="...", scope="..."` | Parses only the `Bearer` challenge; ignores `Basic` spoof |
| **RFC 9728 `resource` binding** | PRM omits `resource`, adds `?q=1`, adds `#frag`, mismatches target host/port/path, or only shares a prefix (`/mcp` vs `/mcp-evil`) | Fails closed before launching browser or sending tokens |
| **RFC 8707 `resource` on all legs** | Authorize, `authorization_code` exchange, and `refresh_token` request payloads | Exact `resource` parameter present on all three requests |
| **Advertised authorization server swap** | MCP server metadata names a different authorization server from the one the stored credentials belong to | No secret, code, verifier or refresh token is sent to it |
| **Token audience (server side)** | Valid token minted for another resource | Rejected with `401`; never forwarded upstream |
| **`Origin` check (server side)** | Request with `Origin: https://evil.example` | Rejected with `403` |
| **Exact issuer match** | AS metadata or callback `iss` differs only by trailing `/` (e.g. `https://auth.ex/` vs `https://auth.ex`) | Rejected; never normalized with `.rstrip("/")` |
| **Non-ASCII OAuth `state`** | Callback includes `state=%C3%A9` (UTF-8 non-ASCII bytes) | Returns clean mismatch error; no `TypeError` in `hmac.compare_digest` |
| **PKCE downgrade** | AS metadata omits `"S256"` from `code_challenge_methods_supported` | Aborts before opening browser or printing authorize URL |
| **CIMD-only server** | AS metadata lacks `registration_endpoint` | `probe` reports `NO_GO_DCR` cleanly; `--client-id` HTTPS URL accepted; `http://` or query-bearing URL rejected |
| **Concurrent 401 refresh** | Process B holds `failed_token` while on-disk token was already rotated by Process A | Lock re-reads disk and skips refresh; single-use refresh token is preserved |
| **Post-`initialize` 401 retry** | `initialize` succeeds, `tools/call` returns `401` | Refreshes token once, retries `tools/call` reusing exact `idempotency_key` |
| **Session teardown on init error** | Server returns `Mcp-Session-Id` on `initialize`, then `notifications/initialized` fails | `DELETE` still fires in `finally:` with `Mcp-Session-Id` + `MCP-Protocol-Version` |
| **Pagination cycle / exhaustion** | `tools/list` repeats `nextCursor` or exceeds `max_pages` | Fails loudly; never silently returns truncated tool list |
| **URL alias canonicalization** | Caller runs raw endpoint URL (`https://api.example.com/mcp`) instead of alias | Canonicalized to alias so approval/cost/mutation guards still apply |
| **Cross-origin redirect header strip** | `302` redirects to another origin while request carries `"xi-api-key"` (normalized by `urllib` to `"Xi-api-key"`) | `Xi-api-key`, `Authorization`, and `Cookie` all stripped case-insensitively |
| **Redirect SSRF & downgrade** | `302` redirects `https -> http` or to `127.1` / `2130706433` / `0x7f000001` | Blocked before opening connection |
| **Paid `POST` retry safety** | Paid `POST` returns `500`, `502`, `503`, `504`, `URLError`, or `TimeoutError` vs `409`/`429` | Zero retry on `5xx`/network/timeout; bounded retry allowed on `409`/`429` |
| **Windows ACL lock before write** | Mocked lock step on the empty temp file | Invokes `%SystemRoot%\System32\whoami.exe` + `icacls.exe <tmp> /inheritance:r /grant:r *<SID>:F`; on `SubprocessError` or non-zero exit the secret is never written and the old file stays |
| **Redact before truncate** | Secret token sits past byte 500 or straddles the 500-byte slice boundary | Redacted completely before slicing; no partial token prefix leaks |
| **`doctor` URL sanitization** | Stored/error URL contains `user:pass@host/path?token=secret#frag` | Summary strips userinfo, query, and fragment |
