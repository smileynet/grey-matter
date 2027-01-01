# Client Hygiene, SSRF, Billing Safety & Windows Traps

Applies to MCP clients, on-demand CLI bridges, and adjacent third-party HTTP/API wrappers.

## 1. Guardrail Canonicalization & Mutation Safety

- [ ] **Canonicalize raw URLs to aliases** before evaluating allowlists, approval checks, or mutating-tool guards (so passing `https://api.example.com/mcp` directly cannot bypass checks keyed on alias `example`).
- [ ] **Auto-mint `idempotency_key`** on mutating tool calls (skipping when `dry_run: true`).
- [ ] **Normalize caller-supplied keys** so the key sent over the wire equals the key logged/reported.
- [ ] **Reuse the exact idempotency key** across any reactive `401` refresh-and-retry.

## 2. Method-Aware Retry Safety (Billing Protection)

- [ ] Infer retry safety from the HTTP method when callers do not specify it explicitly:
  - **Idempotent (`GET`, `HEAD`, `OPTIONS`):** may retry transient `5xx` and connection/timeout errors with bounded backoff.
  - **Non-idempotent (`POST` without provider idempotency guarantee, especially paid media/gen endpoints):** retry **only** `409` or `429`. Never retry `500`/`502`/`503`/`504`, `URLError`, or `TimeoutError` — a slow upstream may already have billed and started the job.
- [ ] Honor `Retry-After` cautiously with an upper cap.

## 3. Pre-Hop Redirect SSRF & Header Stripping

Never rely on stdlib default redirect following (`urllib.request.urlopen` follows `https -> http` downgrades and forwards auth headers cross-origin).

- [ ] Install a custom `HTTPRedirectHandler` / redirect hook that validates **every hop before connecting**.
- [ ] Reject `https -> http` protocol downgrades.
- [ ] Reject non-HTTPS targets on non-loopback hosts.
- [ ] Reject non-canonical IPv4 literals that bypass naive string checks (e.g. `127.1`, `2130706433`, `0x7f000001`, octal octets) and unapproved link-local/private ranges.
- [ ] On cross-origin redirects, strip sensitive headers **case-insensitively** (`k.lower() in strip_lower`): `authorization`, `proxy-authorization`, `cookie`, and vendor API keys (`xi-api-key`, `x-api-key`).
  - **Python `urllib` trap:** `Request` normalizes `"xi-api-key"` to `"Xi-api-key"` via `.capitalize()`. Case-sensitive removal silently leaks the key cross-origin.

## 4. Private Token & Credential Storage

Create the temp file empty, restrict it, **then** write the secret and replace the destination path. A secret written before the lock is readable through inherited permissions until the lock lands. Never `chmod` after `os.replace`.

- **POSIX:** create with `tempfile.mkstemp` (already `0o600`) or apply `os.fchmod(fd, 0o600)` before writing to the descriptor, then close and call `os.replace`.
- **Windows:** lock the empty temp file before writing to it:
  1. Resolve both binaries explicitly under `%SystemRoot%\System32\` (`whoami.exe` and `icacls.exe`). Do **not** invoke bare `whoami` — Git Bash puts `/usr/bin/whoami` ahead on `PATH`, which rejects `/user`.
  2. Query the current user SID with `whoami.exe /user /fo csv /nh` (avoids relying on spoofable/unclassified `USERNAME`/`USERDOMAIN` env vars).
  3. Run `icacls.exe <tmp_path> /inheritance:r /grant:r *<SID>:F`.
     - **Syntax trap:** a comma list needs parentheses. `:R,W` fails with exit 87 and leaves the inherited permissions in place; `:(R,W)` is valid. Prefer `:F`, which also grants Delete on the file itself.
  4. Catch `(OSError, subprocess.SubprocessError)` (including `TimeoutExpired`) and treat it, or a non-zero exit, as a failed save: delete the temp file, keep the old credential file, and report the error. Never write the secret to a file that could not be locked.

## 5. Secrets in Subprocess `argv`, Error Bodies & `doctor` Output

- [ ] Do **not** pass API keys or bearer tokens in subprocess `argv` unless empirically required by a third-party binary (document the exception). Prefer env vars or stdin.
- [ ] **Redact before truncating** HTTP error bodies and tracebacks: `redact(body)[:500]`, never `body[:500]` then `redact(...)`. A secret straddling byte 500 leaks half the token or defeats regex matching.
- [ ] Keep redaction regexes synchronized across all HTTP/MCP/audio modules. Cover:
  - API key prefixes (`sk[-_]...`, `mzk_...`), JWTs (`eyJ...`),
  - `Authorization: Bearer ...` / `Basic ...`, `cookie`, `id_token`, `refresh_token`, `access_token`,
  - Signed URL query params (`token`, `sig`, `signature`, `X-Amz-Signature`, `X-Amz-Security-Token`, `X-Amz-Credential`, `X-Goog-Signature`).
- [ ] In `doctor`, `status`, and list summaries, strip URL `userinfo`, `query`, and `fragment` before display, and expose only safe metadata (connected/expired/issuer host/redacted error hint).
- [ ] Send a consistent, package-versioned `User-Agent` across shared HTTP clients (no hardcoded stale version strings).
