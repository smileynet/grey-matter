---
id: "230"
title: "Deployer suite takes 21 min on Windows vs 92s measured and times out its 600s gate"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "Per-test timings for deploy.test.mjs and deploy-validation.test.mjs on Windows are recorded with the dominant cost named (subprocess, git, copy or AV)"
  - "node scripts/gate.mjs pre-merge --include deployer finishes inside timeout_s on an idle Windows host, or timeout_s/measured are updated with recorded evidence"
tags: ["kind:bug", "stream:test-verification"]
---

# Deployer suite takes 21 min on Windows vs 92s measured and times out its 600s gate

## What to build

Intent source: the 2026-11-03 deployer comparison for ticket 122. On the Windows host, the deployer suite (`node --test --test-timeout=120000 scripts/deploy.test.mjs scripts/deploy-validation.test.mjs`) took **1,286 s on clean `2fd6e4e`** and 1,308 s with the sandbox change (`dc7c134`). `gates.json` records 91.9 s (2026-11-01), so `node scripts/gate.mjs pre-merge --base HEAD --include deployer` timed out at 604 s.

Slowest base tests: "default roots: plugins count as the copy, and stale copies are taken back" 181.6 s; "agy: without the CLI, the deployer replaces only its own earlier copy" 104.6 s; "default roots: each harness gets one copy" 82.4 s; "Codex plugin removes owned copies…" 82.1 s; six more at 54–65 s. Single-test costs of 25–60 s point at per-test subprocess work (git, codex/claude/agy CLI probes, full skill copies), at host load, or at AV scanning of `%TEMP%`. Ticket 217's artifact-hygiene check also ran about 25x slower the same day, so check for a host-wide cause first (Defender exclusions, load) before changing tests.

Related: ticket 122 (deployer intermittency), 137 (slow gate groups), 216 (temp cleanup EPERM).

## Acceptance criteria

- [x] Per-test timings for deploy.test.mjs and deploy-validation.test.mjs on Windows are recorded with the dominant cost named (subprocess, git, copy or AV)
- [x] `node scripts/gate.mjs pre-merge --include deployer` finishes inside timeout_s on an idle Windows host, or timeout_s/measured are updated with recorded evidence

## Note — 2026-12-03

By: anonymous

<!-- tkt-note:v1 1435123-1796300513191482026 -->
#122 merged here during 2026-12-03 triage

## Resolution (2026-12-03)

done: recorded idle Windows per-test timings and bottleneck (repeated win32 node.exe copies in %TEMP% plus subprocess spawns), hard-linked a single shared node.exe copy in homeSandbox (108.6s -> 93.6s standalone, 104.0s in gate), and updated gates.json measured to 123.8s on win; no scratch artifacts created

### Verification
1. ✓ Per-test timings for deploy.test.mjs and deploy-validation.test.mjs on Windows are recorded with the dominant cost named (subprocess, git, copy or AV) — "commits caf6bdd + 05f22d6; idle Windows per-test baseline 108.6s (78 tests: 76 pass, 2 skipped; slowest: default roots plugins 8.2s, kirocrew changed skills 5.3s, Claude default 4.8s, Claude foreign 4.1s, kirocrew first deploy 4.1s; 10x node spawn 1717.5ms, 10x git spawn 277ms, skills copy to TEMP 212.9ms, Defender DisableRealtimeMonitoring=false); bottleneck: repeated win32 node.exe copies (~180 MB per homeSandbox -> ~9 GB new .exe writes in TEMP scanned by AV); after hard-linking single shared node.exe copy: suite 93.6s (slowest 7.3s), gate --record 123.8s, final gate deployer 104.0s (<600s timeout); node scripts/gate.mjs pre-push ok; node scripts/gate.mjs verdict pre-merge --base e336f4ce630c0dab40455836d6df8f1b32e8c4d9 --include deployer -> gate-runner ok, deployer ok (104.0s), verdict pre-merge: PASS (2 of 2 selected check(s) ran and passed)"
2. ✓ node scripts/gate.mjs pre-merge --include deployer finishes inside timeout_s on an idle Windows host, or timeout_s/measured are updated with recorded evidence — "(no evidence)"
