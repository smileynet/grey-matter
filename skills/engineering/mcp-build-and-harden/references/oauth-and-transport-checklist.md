# OAuth 2.1 & MCP Transport Checklist

Target specs: MCP Authorization and Streamable HTTP (`2025-06-18` / `2025-11-25`), OAuth 2.1, RFC 8414, RFC 8707, RFC 9207, RFC 9728, and CIMD.

## 1. Protected Resource Discovery (RFC 9728)

- [ ] Inspect the `401` `WWW-Authenticate` header **first** for `resource_metadata` and `scope` before guessing well-known URLs.
- [ ] Preserve **all** `WWW-Authenticate` headers (`get_all()` / multi-value list); do not collapse them with a single-value getter.
- [ ] Parse **only** the `Bearer` challenge segment. Ignore unrelated schemes such as `Basic realm="Bearer"` or `DPoP`.
- [ ] Fallback order when `resource_metadata` is absent: path-scoped `/.well-known/oauth-protected-resource{path}` first, then root `/.well-known/oauth-protected-resource`.
- [ ] Require `resource` in Protected Resource Metadata (fail closed if missing per RFC 9728 §2).
- [ ] Reject PRM `resource` values containing query strings or fragments.
- [ ] Require PRM `resource` to equal the resource identifier the metadata URL was built from (RFC 9728 §3.3). If you accept root-level metadata for a path endpoint, match `(scheme, host, effective_port)` and whole path segments, so `/mcp` never matches `/mcp-evil`.

## 2. Resource Indicator & Authorization Server Trust (RFC 8707 / 8414 / 9207 / `CVE-2026-115563`)

- [ ] Send RFC 8707 `resource` on **all three** OAuth legs:
  1. authorization request (`/authorize`),
  2. `authorization_code` token exchange,
  3. `refresh_token` grant.
- [ ] Bind stored client credentials and tokens to the issuer they were registered with, and never send them to a different authorization server that an MCP server advertises (`CVE-2026-115563`). With the MCP Python SDK, use 1.30.0 / 2.2.0 or later set `issuer=` on `ClientCredentialsOAuthProvider` and `PrivateKeyJWTOAuthProvider`, and replace the deprecated `RFC7523OAuthClientProvider`, which has no issuer option.
- [ ] Discover authorization server metadata through both RFC 8414 and OpenID Connect Discovery well-known URLs; some providers publish only the second.
- [ ] Enforce **exact** issuer string equality (RFC 8414 §3.3 & RFC 9207 §2.4). Never normalize away trailing slashes with `.rstrip("/")`.
- [ ] Enforce `https://` for all non-loopback MCP targets, metadata URLs, and authorization/token/registration endpoints.
- [ ] Require `"S256" in code_challenge_methods_supported` **before** launching the browser or issuing an auth URL.
- [ ] Verify callback `iss` when the AS advertises `authorization_response_iss_parameter_supported` or when `iss` is present on the callback.
- [ ] Compare OAuth `state` as UTF-8 bytes using `hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))` (avoids `TypeError` on non-ASCII query strings like `%C3%A9`).
- [ ] Use a single-capture loopback listener restricted to the exact `/callback` path (reject favicon/health/duplicate hits cleanly).
- [ ] Merge new query params onto existing authorize URL query strings rather than overwriting them.

## 3. Client Registration: CIMD vs DCR

- [ ] Support optional HTTPS Client ID Metadata Document URLs (`--client-id`): require `https://`, non-root path, no query/fragment, and non-loopback host.
- [ ] Keep RFC 7591 Dynamic Client Registration (DCR) for servers that advertise `registration_endpoint`.
- [ ] Treat missing `registration_endpoint` as a graceful `NO_GO_DCR` probe result instead of crashing or assuming DCR exists (e.g. CIMD-only MCP servers).

## 4. Token Refresh Concurrency & Scope Hygiene

- [ ] Serialize token refreshes behind a file lock.
- [ ] Pass `failed_token` into the refresh helper; once the lock is held, re-read disk and skip the refresh if another process already rotated the access token (protects single-use refresh tokens from AS reuse revocation).
- [ ] Do **not** replay the server-returned `scope` on `refresh_token` grants (avoids provider rejection loops such as Entra `AADSTS70011`).

## 5. Streamable HTTP Transport (`2025-06-18`+)

- [ ] Servers: validate `Origin` on every request and answer `403` when it is present and not allowed (DNS rebinding), and bind local servers to `127.0.0.1`, not `0.0.0.0`.
- [ ] Servers: reject tokens whose audience is not this server, and never forward a client's token upstream. Sending `resource` only helps when the server checks the audience.
- [ ] Offer the latest supported `protocolVersion` in `initialize`.
- [ ] Validate the server's negotiated `protocolVersion` against an explicit client allowlist; fail loudly on unsupported versions.
- [ ] Include `MCP-Protocol-Version: <negotiated>` on every post-`initialize` HTTP request.
- [ ] Always send best-effort `DELETE` with `Mcp-Session-Id` + `MCP-Protocol-Version` in a `finally:` block — including when `notifications/initialized` fails after session creation.
- [ ] Paginate `tools/list` using `nextCursor`. Track seen cursors and a `max_pages` cap; **fail loudly** on cycles or cap exhaustion (never silently return a partial tool catalog).
- [ ] Run reactive `401` refresh-and-retry on post-`initialize` RPC calls (`tools/list`, `tools/call`), not only on `initialize`.

## 6. Local `stdio` MCP Servers

- [ ] Frame stdout with LF-only (`\n`) line endings on every OS (including Windows).
- [ ] Route all logs, tracebacks, and third-party library noise to `stderr` so JSON-RPC stdout is never corrupted.
- [ ] Negotiate `protocolVersion` on `initialize` against an explicit allowlist.
- [ ] Emit `structuredContent` only for dict/object payloads, keeping human-readable text `content` alongside it.
