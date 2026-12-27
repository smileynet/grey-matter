---
id: "324"
title: "Canonicalize line-craft shapes.json v2, fix check-shapes guard, sync probe-critic-model, and split glm/deepseek families"
status: done
blocked_by: []
tags: ["type:chore", "triage:ready-for-agent", "kind:bug", "stream:tooling"]
---
Apply three targeted fixes from the 9-repo AI-writing cross-project audit (`main @ 1cfe7791`).

## Verified Seams
1. `skills/productivity/line-craft/scripts/check-shapes.mjs:48`: `import.meta.url.endsWith(...)` main-guard is fragile on relative paths, symlinks, and `%20`-encoded spaces; script is not yet registered in `scripts/gates.json`.
2. `skills/productivity/line-craft/references/shapes.json`: byte-equivalent to `writing/_spikes/suite/data/voice-shapes.json` (`6` rules). Canonicalize as `voice-shapes-catalog` `v2` (shared Stage 0 source of truth for `writing`, `media-helper`, and `stagecraft-studio`).
3. `scripts/probe-critic-model.mjs:21-29,87-88`: stale model ceilings (`gpt-6.1-sol`, `zai-coding-plan/glm-5.3`), missing `qwen`/`agy` entries, and missing `DISQUALIFIED_CRITIC_MODELS`.
4. `skills/engineering/multi-harness-sweep/scripts/verify.mjs:226-234`: `detectVendorFamily` lumps `glm` and `deepseek` into `other`, preventing accurate cross-family separation under `R3`.

## Acceptance Criteria
- [ ] Replace `check-shapes.mjs:48` `endsWith` main-guard with `pathToFileURL(resolve(process.argv[1])).href === import.meta.url`, keep `--self-test` green, and register `check-shapes.mjs --self-test` in `scripts/gates.json`.
- [ ] Evolve `references/shapes.json` schema to `v2` with optional `domains` (`["prose", "spoken", "sung", "ui"]`, default `["prose"]`), RE2-safe regex compatibility constraint (JS/Python/Rust), and `waivable: boolean`.
- [ ] Sync `scripts/probe-critic-model.mjs` ceilings from `media-helper`'s registry (updating `gpt-6.1-sol` / `glm-5.3`, adding `qwen` / `agy` and `DISQUALIFIED_CRITIC_MODELS`).
- [ ] Split explicit `glm` and `deepseek` vendor families in `multi-harness-sweep/scripts/verify.mjs:226-234` and verify `node skills/engineering/multi-harness-sweep/scripts/self-test.mjs` passes.

Source: `agentic-games-research` (`docs/agents/research/research-ai-writing-cross-repo-open-questions.md`, `ai-writing-urgent-bug-fix-packets.md`).

## Resolution (2026-12-27)

Fixed check-shapes.mjs main-guard and registered line-craft-shapes in gates.json; bumped shapes.json to v2 with domains, waivable, and RE2-safe aphoristic-closer; synced probe-critic-model.mjs CEILINGS (gpt-6.3-astra, glm-5.4, qwen4-max, gemini-4-carbon-medium) and exported DISQUALIFIED_CRITIC_MODELS; split glm and deepseek in verify.mjs. All checks green (shapes, mhs, gates coverage, probe Windows tests, tkt validate).
