---
id: "316"
title: "Gracefully hand off Windows directory-lock errors during Antigravity plugin install"
status: in_progress
blocked_by: []
validation_criteria:
  - "agyDeploy in scripts/deploy.mjs catches Windows directory/file lock errors (Access is denied, EACCES, EPERM, EBUSY, being used by another process) during agy plugin install or non-CLI copy, logs a concise warning with the manual retry command, and preserves existing installed plugin bytes without aborting multi-harness deploy."
  - "Non-lock errors from agy plugin install, strict validation failures, and Antigravity machine-policy blocks still fail loudly with non-zero exit."
  - "scripts/deploy.test.mjs covers both a lock-error handoff and a non-lock install failure, vendored tkt/tools/deploy.mjs is synced, and applicable checks pass."
tags: ["stream:tooling", "kind:enhancement", "triage:ready-for-agent"]
---
## What to build

Even on `agy 1.6.1` and Antigravity App `2.42.0` (observed `2026-12-21`), running `agy plugin install` from inside an active Antigravity App session still fails on Windows with `Access is denied.` while renaming `%USERPROFILE%\.gemini\config\plugins\<name>` aside. Unlike `refreshZcode` and `kirocrewRefusal`, `agyDeploy` in `scripts/deploy.mjs` (lines 849–921) lets that lock error crash the entire multi-harness deploy with a raw stack trace.

See [agy-plugin-updates-20261221.md](../docs/agents/research/agy-plugin-updates-20261221.md) (Option B).

Add `isAgyLockError` and `agyLockHandoff` helpers in `scripts/deploy.mjs` (`1.13.5`):
- Catch lock errors (`EACCES`, `EPERM`, `EBUSY`, `ENOTEMPTY`, `access is denied`, `being used by another process`) during `agy plugin install` and during the non-CLI `rmSync`/`cpSync` fallback.
- Emit a concise warning with the exact manual retry command and note that the staged bundle is validated and the existing install was left intact.
- Keep `antigravityBlock()`, `agy plugin validate --strict`, and non-lock `agy plugin install` failures fatal.
- Add regression tests in `scripts/deploy.test.mjs` and sync vendored `tkt/tools/deploy.mjs`.

## Acceptance criteria

- [ ] `agyDeploy` in `scripts/deploy.mjs` catches Windows directory/file lock errors (`Access is denied`, `EACCES`, `EPERM`, `EBUSY`, `being used by another process`) during `agy plugin install` or non-CLI copy, logs a concise warning with the manual retry command, and preserves existing installed plugin bytes without aborting multi-harness deploy.
- [ ] Non-lock errors from `agy plugin install`, strict validation failures, and Antigravity machine-policy blocks still fail loudly with non-zero exit.
- [ ] `scripts/deploy.test.mjs` covers both a lock-error handoff and a non-lock install failure, vendored `tkt/tools/deploy.mjs` is synced, and applicable checks pass.
