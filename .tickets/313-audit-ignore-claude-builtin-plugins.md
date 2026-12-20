---
id: "313"
title: "Ignore Claude @builtin plugins without filesystem paths in deploy.mjs audit"
status: in_progress
blocked_by: []
validation_criteria:
  - "deploy.mjs audit skips or classifies Claude @builtin plugins (id ending in @builtin with no readFromFolder/installPath) without emitting active source path missing findings."
  - "deploy.test.mjs covers enabled @builtin Claude rows alongside a genuine non-builtin row missing its source path (which still produces a finding)."
  - "Vendored tkt/tools/deploy.mjs is synced and node scripts/gate.mjs pre-merge passes."
tags: ["stream:tooling", "kind:bug", "triage:ready-for-agent"]
---
## What to build

`node scripts/deploy.mjs audit --strict` (and `tkt`'s vendored `tools/deploy.mjs audit --strict`) reports false-positive `active source path missing` findings for Claude Code's built-in plugins because `claude plugin list --json` returns `@builtin` rows without `readFromFolder` or `installPath`.

Observed in `D:\code\grey-matter\scripts\deploy.mjs` lines 1484–1493 (`doAudit`) against `claude plugin list --json`:
- `cc-plugin-agents-md@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)
- `cc-plugin-easel@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)
- `cc-plugin-plugin-authoring@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)
- `cc-plugin-privacy@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)
- `cc-plugin-telemetry@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)
- `cc-plugin-verbs@builtin` (`version: "unknown"`, `enabled: true`, no `readFromFolder`/`installPath`)

Update `doAudit` in `scripts/deploy.mjs` to skip or classify enabled `@builtin` Claude plugin rows that have no filesystem path (`readFromFolder`/`installPath`), while continuing to report `active source path missing` for any non-builtin plugin missing its source path. Add regression coverage in `scripts/deploy.test.mjs`, then sync `tkt`'s vendored `tools/deploy.mjs` via `sync-release-tools.mjs --deployer --write`.

## Acceptance criteria

- [ ] `deploy.mjs audit` skips or classifies Claude `@builtin` plugins (id ending in `@builtin` with no `readFromFolder`/`installPath`) without emitting "active source path missing" findings.
- [ ] `deploy.test.mjs` covers enabled `@builtin` Claude rows alongside a genuine non-builtin row missing its source path (which still produces a finding).
- [ ] Vendored `tkt/tools/deploy.mjs` is synced and `node scripts/gate.mjs pre-merge` passes.
