---
id: "313"
title: "Ignore Claude @builtin plugins without filesystem paths in deploy.mjs audit"
status: done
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

- [x] `deploy.mjs audit` skips or classifies Claude `@builtin` plugins (id ending in `@builtin` with no `readFromFolder`/`installPath`) without emitting "active source path missing" findings.
- [x] `deploy.test.mjs` covers enabled `@builtin` Claude rows alongside a genuine non-builtin row missing its source path (which still produces a finding).
- [x] Vendored `tkt/tools/deploy.mjs` is synced and `node scripts/gate.mjs pre-merge` passes.

## Resolution (2026-12-20)

done: updated deploy.mjs (1.13.4, 94e8af3) to silently skip enabled Claude @builtin plugins without filesystem paths while keeping findings for non-builtin orphans, added regression coverage in deploy.test.mjs, synced vendored tkt/tools/deploy.mjs (9dbf107), refreshed non-agy harnesses and staged dist/agy-plugin bundles in both repos, and verified live audits report 0 @builtin findings.

### Verification
1. ✓ deploy.mjs audit skips or classifies Claude @builtin plugins (id ending in @builtin with no readFromFolder/installPath) without emitting active source path missing findings. — "94e8af3: doAudit in scripts/deploy.mjs (1.13.4) skips enabled Claude @builtin rows without readFromFolder/installPath; live audit in grey-matter and tkt reports 0 @builtin findings (4 external findings remain)."
2. ✓ deploy.test.mjs covers enabled @builtin Claude rows alongside a genuine non-builtin row missing its source path (which still produces a finding). — "scripts/deploy.test.mjs Claude audit test covers enabled @builtin rows (pass, 0 findings) alongside orphan@other missing path (fail, reports active source path missing); deploy.test.mjs 71 pass, 2 skipped, 0 fail."
3. ✓ Vendored tkt/tools/deploy.mjs is synced and node scripts/gate.mjs pre-merge passes. — "tkt/tools/deploy.mjs synced to 1.13.4 via sync-release-tools.mjs --deployer --write (9dbf107). grey-matter gate.mjs pre-push 3/3 ok (plugin-manifest, home-path, gates-coverage); deployer suite 84 pass, 2 skipped (note: deployer is pre-release in gates.json so verdict pre-merge selects 0/25 checks). tkt check-tools.mjs hit 5s load timeout on unrelated claude-hooks.test.mjs under concurrency; standalone claude-hooks.test.mjs passed 12/12."
