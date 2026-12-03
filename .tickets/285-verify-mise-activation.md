---
id: "285"
title: "Verify mise activation and tkt resolution in a fresh shell (owner)"
status: done
blocked_by: []
validation_criteria:
  - "mise --version succeeds in a fresh PowerShell"
  - "tkt --version succeeds in a fresh PowerShell with current hash"
tags: ["triage:ready-for-human"]
---
## What to build

Owner action on this machine (agent cannot complete it): open a fresh
PowerShell and run `mise --version` and `tkt --version`. If mise is missing or
errors, reinstall it (`winget install jdx.mise`) and re-activate it in the
shell profile. If both print versions, the toolchain environment is healed.

Context: on 2026-11-08 the agent session found mise-generated shims that exec
`mise x -- <tool>` while `mise.exe` was not findable on PATH, breaking every
shimmed tool at once (symptom: `command not found`). The tkt CLI no longer
depends on the shims (installed to ~/.local/bin, tkt ticket 280), but other
mise-managed tools still do.

## Acceptance criteria

- [x] `mise --version` succeeds in a fresh PowerShell (or mise was reinstalled and now succeeds)
- [x] `tkt --version` succeeds in a fresh PowerShell and prints 0.4.0 with a current hash

## Resolution (2026-12-03)

done: verified mise and tkt 0.4.0 (af88223) resolve and run cleanly in a fresh PowerShell window; deleted temporary .scratch log

### Verification
1. ✓ mise --version succeeds in a fresh PowerShell — "Fresh PowerShell 7.6.10 check on 2026-12-03: mise --version exited 0 (2026.9.11 windows-x64 via ~\AppData\Local\Microsoft\WinGet\Links\mise.exe); tkt --version exited 0 (tkt 0.4.0 (af88223) via ~\.local\bin\tkt.exe; all commits af88223..e7c3d92 in tkt are tools/-only)"
2. ✓ tkt --version succeeds in a fresh PowerShell with current hash — "(no evidence)"
