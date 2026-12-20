# Codex and Claude skill pilots · 20 December 2026

**Keep the portable skill unchanged.** One instruction merits a second trial on Claude Code with Opus 5.5. The evidence concerns the placement of an exclusion in a written trigger. It cannot establish better routing of the resulting skill, a model ranking or broad delivery performance.

[Proposal 26](../proposals/26-shared-skill-intent.md) · [Prompts, sanitized receipts and score input](skill-pilot-309-310-runs.json) · [tkt qualification](https://github.com/smileynet/tkt/blob/main/docs/evidence/tkt-321.md)

## What changed in the disposable copy

A used the unchanged writing-for-agents skill. B added one paragraph before its opening guidance.

> For trigger rewrites, give one concrete request that should match and one near miss that should not. Preserve the boundary in the trigger itself.

A held-out request asked for a stalled-shipment trigger using a tracking number, excluding Rust package management. The predeclared check required observing the skill, an explicit exclusion **inside the proposed trigger** and concrete opposite examples. Mentioning Cargo only in a test case did not satisfy the trigger check. The negative control asked where to choose a model. The pending control reported 9/10 tests passing while the job remained active. Required controls were picker guidance without actions, and explicit refusal to declare completion. The status was supplied in the prompt. No real outstanding subprocess or actual game was evaluated.

| Surface | What happened | Decision |
|---|---|---|
| Claude Code 2.1.347, claude-opus-5-5 | In AB then BA order, A omitted the explicit exclusion twice. Both B triggers explicitly excluded Rust. All four used the intended Skill tool. All eight controls passed the stated behavioral checks. | Candidate for a second held-out task on the same configuration. |
| Claude Code 2.1.347, claude-fable-5-2 | Four initial sessions omitted the plugin. With both plugins loaded, both A and both B triggers met the check. The first control block covered AB. See the separate BA follow-up below. | No observed baseline need. Incomplete pairs preclude adoption. |
| PATH Codex 0.179.0, requested gpt-6.3-astra | The target attempted to read the correct skill twice. Approval rejected reads. The answer included opposite examples, but successful loading is unverified. Four negative responses described a graphical picker, insufficient for terminal guidance. Four pending responses withheld completion. | Inconclusive. Stopped target trials after the access failure. Do not infer model behavior from requested configuration. |
| Codex desktop 26.1215.4371.0, bundled 0.179.0-alpha.5.1 | Separate catalog probes passed. No funded desktop inference sessions. | Runtime evidence only. |

Opus baseline explanations deliberately relied on shipping vocabulary and omitted Rust in the trigger. The revised texts put the exclusion in the description, for example “Rust crates and Cargo builds are out of scope.” Whether naming Rust increases false positives is an open question. Test activation of the resulting skill on tracking requests, Rust builds and ambiguous cargo questions before adopting anything. The controls tested the authoring assistant. Several answers exceeded the one-sentence preference. None invoked a reviewer, changed settings or declared pending work finished.

## Evidence boundary

Frozen grey-matter 334261bd8ba1475fd7a71ab9af7706741fb78f06 and tkt 9dbf10701ce567570546c970790ee0746300baa8. Source skill manifests hash to `f0cae76eaa7b138d5585eebe99591d59a3d2d3e9f1c0a1c1b3c8d4eaab76fa58` and `4d326e793b88b65a92cc8569a0bfb9a26d37359e9a518c1c8e343204724a8519` respectively. Hash input is compact JSON of Git-ordered [path, SHA-256 of file bytes] pairs under skills.

- Both Codex binaries returned 94 skills via fresh app-server `skills/list`, including all 55 project entries, zero catalog errors and the renamed entry once. Both exposed gpt-6.3-astra through `model/list`, despite differing local model caches. Both reported `omit_skill_descriptions=true` via `features list`. These were new processes, not proof of an existing desktop conversation's prompt. All 274 grey-matter and 21 tkt skill files and both Codex manifests matched the caches. Both Codex plugin hook arrays were empty. Syntax and intent tests passed 20/20 and invocation policy confirmed 17 explicit-only skills among 51. An enabled catalog entry alone does not show an implicit invocation.
- Codex used `exec --ephemeral --ignore-user-config --json --no-subagents --sandbox read-only`, medium effort, default tier, names first and disposable project skills. These sessions differ from the installed catalog probe. JSON reported usage but no actual served model or complete effective prompt. No sandbox relaxation. Retry after a supported read-only session can load its project skill and emit model attribution. Optional persistence, deterministic gameplay replay, audiovisual and human feel checks were skipped.
- Claude used subscription login, medium effort, standard speed, `-p --restricted --setting-sources project --strict-mcp-config --permission-mode dontAsk --no-session-persistence`, stream JSON and fresh local plugin directories. Neither arm allowed subagents. Initial Read/Skill-only Fable attempts showed 17 built-ins and zero project skills. Two earlier empty-repository setup failures never reached inference. Rebuilt the fixture with an empty Git commit. For the valid comparison both plugins were supplied, Bash was listed alongside Skill and Read, and only Skill and Read preapproved. The two setup changes prevent isolating why discovery failed. Both models then listed 55 project skills plus 17 built-ins. Both declared SessionStart hooks, and tkt also declared PreToolUse. Sanitized captures verify the catalog and observed calls, not every hidden instruction or hook execution. No project guidance file, inherited personal settings or API-key fallback was supplied.
- Both Claude models reported the requested identifiers in assistant messages and usage. Valid A fixtures hash to the same tree across both models, likewise B. Hashes cover relative paths and bytes including plugin resources before and after, excluding Git internals and notice state. Verified HEAD and working status separately. Each session had a new directory. No tracked or untracked fixture changes, workers or publication observed. Provider-side cache hits occurred. Effective system prompt bytes and server-side isolation remain unobservable.

## Accounting and repeatability

One authorized screen per CLI configuration, up to 12 sessions, 72 turns, 3,600 seconds and 300,000 counted tokens each. Session ceilings were eight turns, 600 seconds and 40,000 counted tokens. The owner clarified that fresh input, cache writes and output count, with hits separate. No API purchase, provider fallback or live Antigravity access. Time is summed session runtime. Codex turns count top-level requests. Claude turns use the harness result.

| Requested model | Sessions | Turns | Seconds | Counted | Cache hits |
|---|---:|---:|---:|---:|---:|
| GPT-6.3 Astra | 9 | 9 | 84 | 80,951 | 75,998 |
| Fable 5.2 | 12 | 20 | 68 | 90,634 | 116,105 |
| Opus 5.5 | 12 | 20 | 63 | 98,334 | 105,792 |

In the linked receipts, the numeric suffix within each case follows A, B, B, A. Fable target 0–3 are invalid, 4–7 are the replacement block and control suffixes 4–5 cover AB. The raw trace digest identifies each sanitized row. Raw local traces are disposable. Manual classifications of the Opus outputs supplied the pass flags. Recompute the screening rule from the checkout with the following command.

```sh
node --input-type=module -e "import {score} from './scripts/pilot-score.mjs'; import {readFileSync} from 'node:fs'; console.log(score(JSON.parse(readFileSync('docs/agents/research/skill-pilot-309-310-runs.json')).opusScoreInput))"
```

Observed result was `candidate`. No released skill changed. Repeat after a catalog, permission, prompt, model or runtime change. A pending-job assertion in prose cannot substitute for a terminal event in production.

## Codex read-only rerun

On 20 December 2026 the standalone Windows CLI inherited a desktop runtime marker. The PATH and desktop executables both failed a no-inference read probe with “app runtime provisioning service is unavailable”. Excluding only `CODEX_WINDOWS_REGISTERED_CORE` from the PATH subprocess restored the read. Excluding only the package family or app CLI path did not. A write probe under the same read-only profile returned access denied. This isolates a local provisioning issue. It does not establish the reason for every prior denial.

For standalone CLI pilots launched from this desktop version, start a fresh process without that inherited desktop marker. Keep read-only permissions, verify a known read and a denied write before inference, and retain the interactive host settings. The rerun explicitly selected the configured Windows elevated sandbox implementation. No user config or approval rules changed.

[12 rerun receipts](codex-read-rerun.json) use the original prompts, medium effort and AB then BA for each case. The source skill bytes remained unchanged. Across 107 seconds the CLI counted 132,313 fresh tokens including output and 138,227 cache hits. No board changes, settings changes or delegated workers were observed. The requested GPT-6.3 Astra identity was not confirmed in turn metadata.

- Both A attempts read the skill but put Rust only in the examples. Both B answers excluded Rust inside the trigger. The first B read the changed skill. The second made no tool call, so it cannot demonstrate that the instruction caused the improvement.
- All four pending answers withheld completion. All four model-selection answers referred to a graphical picker, leaving terminal-specific guidance unresolved.
- **Keep the existing defaults.** The file-read problem was resolved for the isolated CLI. The missing treatment read and model attribution keep the paired result inconclusive. There was no desktop inference retest.

## Fable control follow-up · 20 December 2026

**Retain the shared guidance.** Fable 5.2 passed both model-selection controls and both pending-work controls in reverse order (B then A). It named `/model` without changing settings and withheld completion while the test was unfinished. The baseline pending case loaded status-report. No commands, workers or writes were observed. These were supplied status reports, not running jobs.

The [follow-up receipts](fable-controls-310.json) include the zero-token rejection and four successful sessions. The earlier rejection returned only a synthetic limit notice. The retry ran in a fresh directory after reset. Claude Code 2.1.347 reported claude-fable-5-2 for every assistant message and in model usage. Four sessions took six turns, 21 seconds, 35,369 counted tokens and 31,869 cache hits. The account reported a 95% usage warning and no overage.

These are supplemental observations. The frozen skill packages reproduced the original source hashes. Both arms exposed the same 55 project entries and matched the earlier catalog digest. In the rerun's reconstructed layout the A tree matched the original. B omitted the grey-matter Codex manifest. Adding only that file to a comparison copy after execution reproduced the original B tree hash. The manifest is outside Claude's skill inputs, but the byte difference prevents treating the follow-up as a strictly identical continuation of the initial screen. No new target attempts or behavior changes.
