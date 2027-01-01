---
id: "321"
title: "Release grey-matter 0.3.0 after tkt 0.6.0 and feat 0.8.0"
status: done
blocked_by: []
priority: high
validation_criteria:
  - "Product, native and upgrade checks pass on Windows, macOS and Linux for the exact candidate, with any accepted gap recorded"
  - "tkt v0.6.0 and feat v0.8.0 are observed published before grey-matter is published"
  - "v0.3.0 is published on GitHub with verified assets and stable points at the candidate"
tags: ["kind:enhancement", "stream:tooling"]
assignee: "claude"
---
## What to build

Prepare, verify, stage and publish grey-matter 0.3.0, the first GitHub release. The user asked for this on 2026-12-25, with publication only after tkt and feat have published their new releases. Version and scope come from docs/plan.md, Next release scope. The staged 0.2.0 candidates were never published and main has moved about 1,480 commits past them.

Follow docs/agents/release-contract.md. The user approved turning on immutable releases for the repository; it is on.

Antigravity: the owner classified the macOS and Linux machines as personal on 2026-12-25, so it is tested on all three systems.

Before any `resume`: if the publisher stops after "create draft", wait until `gh release list` shows the v0.3.0 draft. Resuming while GitHub's list lags would create a second draft (#323).

Upgrade tests start from 0.1.0, the only published version, and from the local 0.2.0 installs.

## Acceptance criteria

- [x] Checks pass for the exact candidate on Windows, macOS and Linux.
- [x] tkt v0.6.0 and feat v0.8.0 are out before publication.
- [x] v0.3.0 is published and verified, and stable points at it.

## Note — 2027-01-01

By: claude

<!-- tkt-note:v1 35624-1798830870237043100 -->
2027-01-01: candidate 9036bdac3308e9daf18ef19f2a2a778c3f13d798 (branch codex/release-grey-matter-0.3.0-cd48de3c, local only) replaces 431198f. Files and logs: D:/code/grey-matter-release-0.3.0-05.
Product (43 of 43) and native (Codex, Claude, Antigravity, Kimi, Qwen) pass on Windows, macOS and Linux. Qwen was 0.32.0 on Windows and 0.36.0 on macOS and Linux.
Upgrade probes, run with the tkt 0.7.1 candidate: Linux agy, bare, Claude, Codex, Kiro pass; macOS agy, bare, Claude, Codex, Crush pass; Windows Codex passes.
Gaps: Kiro on macOS (not signed in), Crush on Linux (not installed), other upgrade probes on Windows (none exist).
First runs that failed and why: c9382ef had a stale OpenCode model in a POSIX-only fixture (fixed in cd48de3) and a bundle without main and v0.1.0; Qwen 0.28.4 ignores hook args (README now asks for 0.29.10 or later); Qwen 1.0.0-preview.2 has no --consent; two macOS probes timed out during Spotlight indexing and passed alone.
Publish after tkt 0.7.1. Not tagged, pushed or published; waiting for the owner's approval.

## Resolution (2027-01-01)

grey-matter 0.3.0 is published on GitHub with 54 skills. Approval record: branch codex/stage-20270101.

### Verification
1. ✓ Product, native and upgrade checks pass on Windows, macOS and Linux for the exact candidate, with any accepted gap recorded — "ff41c792: 43 of 43 product checks, five plugin installs and upgrade tests pass on Windows, macOS and Linux. Accepted gaps: Kimi checked by validator only; Windows upgrade covers Codex only; Kiro, Crush and OpenCode no longer tested"
2. ✓ tkt v0.6.0 and feat v0.8.0 are observed published before grey-matter is published — "tkt v0.7.1 published 2027-01-01T20:34Z on GitHub and crates.io (v0.6.0 earlier); feat v0.8.0 to v0.10.0 tags observed on Forgejo"
3. ✓ v0.3.0 is published on GitHub with verified assets and stable points at the candidate — "v0.3.0 published 2027-01-01T20:51Z, immutable, 7 of 7 assets match the tested files, main, stable and the tag point at ff41c792"
