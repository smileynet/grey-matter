---
id: "264"
title: "deploy.mjs cannot run the kirocrew CLI on Windows, so Kiro Crew apps are built but never installed"
status: done
blocked_by: []
priority: high
validation_criteria:
  - "With Kiro Crew's bin directory on PATH, node scripts/deploy.mjs installs/enables the app (or reports the trust refusal) instead of printing 'kirocrew not on PATH'"
  - "Change lands in the vendored deployer and is synced to tkt with sync-release-tools --deployer --write"
  - "deploy.test.mjs fake-kirocrew fixture covers a .cmd shim on win32"
tags: ["kind:bug", "stream:tooling"]
---
Found in the 2026-11-06 sync. Kiro Crew ships its CLI as resources/backend-dist/kirocrew-backend/bin/kirocrew.cmd (runs bundled python -m kiro_crew); the Scripts/kirocrew.exe launcher beside it exits 1 with no output. scripts/deploy.mjs kirocrewDeploy calls spawnSync('kirocrew', ...) without a shell, which on Windows only resolves .exe/.com, so it gets ENOENT even with bin on PATH and prints 'kirocrew not on PATH; built only'. Resolve kirocrew.cmd on win32 (shell or explicit cmd.exe /c with safe quoting), or accept a KIROCREW_BIN override. Manual install via the .cmd works; enable then stops at Kiro Crew's third-party execution policy (owner trust in Settings, agent.apps_trusted), which the deployer should report as pending. See [distribution maintenance](../docs/agents/distribution-maintenance.md) and [Windows PowerShell gotchas](../docs/agents/windows-powershell-gotchas.md).

## Acceptance criteria

- [x] With Kiro Crew's `bin` directory on PATH, `node scripts/deploy.mjs` installs/enables the app (or reports the trust refusal) instead of printing `kirocrew not on PATH`
- [x] Change lands in the vendored deployer and is synced to tkt with `sync-release-tools --deployer --write`
- [x] `deploy.test.mjs` `fake-kirocrew` fixture covers a `.cmd` shim on `win32`

## Resolution (2026-12-03)

done: added win32 PATH resolution preferring kirocrew.cmd/.bat over broken .exe plus KIROCREW_BIN override and safe cmd.exe /d /v:off /s /c invocation (rejecting unsafe metacharacters) in deploy.mjs 1.13.2, added win32 .cmd shim tests in deploy.test.mjs, and synced vendored deployer to ../tkt; no scratch artifacts created

### Verification
1. ✓ With Kiro Crew's bin directory on PATH, node scripts/deploy.mjs installs/enables the app (or reports the trust refusal) instead of printing 'kirocrew not on PATH' — "grey-matter commit 6dc220d; tkt sync commit e7c3d92 (both tools/deploy.mjs and tools/deployer-vendor.json committed & pushed; tkt check-tools 58/59 pass, 1 POSIX skip); node --test --test-name-pattern=kirocrew scripts/deploy.test.mjs 9/9 pass on win32; live node scripts/deploy.mjs kirocrew install with Kiro Crew bin dir on PATH installed 51-skill grey-matter app via kirocrew.cmd and cleanly reported third-party execution policy refusal (full default node scripts/deploy.mjs stops earlier at refreshCodex because host Codex marketplace is not registered to this checkout); node scripts/gate.mjs pre-push ok; node scripts/gate.mjs verdict pre-merge --base 4e1e54a72b5b6b35103b04bf9c6586286b318a17 --include deployer -> deployer ok (137.2s), verdict pre-merge: PASS (1 of 1 selected check(s) ran and passed)"
2. ✓ Change lands in the vendored deployer and is synced to tkt with sync-release-tools --deployer --write — "(no evidence)"
3. ✓ deploy.test.mjs fake-kirocrew fixture covers a .cmd shim on win32 — "(no evidence)"
