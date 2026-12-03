---
date: 2026-12-03
ticket: 222
status: complete
---

# Evaluation of Kiro Crew Role Review Lenses (`#222`)

Evaluates whether adding Kiro Crew's whole-design review role lenses (**Design**, **First-Principles**, **UX**) earns inclusion in [code-review](../../../skills/engineering/code-review/SKILL.md) alongside its existing **Standards** + **Spec** axes.

## 1. Overlap with existing grey-matter skills

Prior art examined: `~/.kiro/crew/skills/kirocrew-dev/kirocrew-prepare-pr/SKILL.md` (Kiro Crew dispatches whole-design review lanes for `design`, `first-principles`, and `ux` alongside `gpt` and `opus` lanes, and tracks `/ai-review override` exemptions in its PR adjudication ledger).

| Kiro Crew role lens | Existing grey-matter coverage | Genuine gap? |
|---|---|---|
| **Design** | [codebase-design](../../../skills/engineering/codebase-design/SKILL.md) (deep modules, seam placement, deletion test), [improve-codebase-architecture](../../../skills/engineering/improve-codebase-architecture/SKILL.md) (design-it-twice, hotspot/YAGNI gate), [rubric-app.md](../../../skills/engineering/code-review/references/rubric-app.md), plus [data-modeling](../../../skills/engineering/data-modeling/SKILL.md) `review-lens.md` | **No.** Deep-module/seam questions and implementation smells are already owned here, and [code-review](../../../skills/engineering/code-review/SKILL.md) intentionally limits design/style blocking to one-way doors. |
| **First-Principles** | Partially touched by Spec ("scope creep / wrong implementation") and Standards (`rubric-app.md`), but neither systematically probes unstated physical limits, boundary inputs, or doc-vs-code assumptions. | **Yes (bounded).** Valuable specifically when diffs encode assumptions about budgets, filesystem semantics, or state invariants. |
| **UX (Operator & UI)** | [visual-critics.md](../../../skills/engineering/code-review/references/visual-critics.md) covers rendered UI/HTML via Playwright/native browser checks, leaving CLI flags, summary output, exit codes, and JSON-output contracts uncovered. | **Yes (bounded).** CLI/operator surfaces fall between `Standards` and visual browser checks. |

## 2. Controlled replay on two consequential commits

Both baseline (`Standards + Spec`) and candidate (`Design + First-Principles + UX`) reviewers ran read-only on frozen commit diffs using the same model family (`gemini-4-hydrogen-high`), without editing any files:

- **Diff A:** `f59b086` (`delivery-dashboard` multi-line JSON serialization, `#287` merge behavior, `add-entry.mjs` CLI/validator, `check-dashboard.mjs` / `snapshot-tickets.mjs`).
- **Diff B:** `7c066f9` (`inspect-footprint.mjs` `census` + 64-child `breakdown`, `repository-artifact-hygiene` Trash vs purged storage docs).

### Telemetry and cost comparison

| Run | Commit | Steps | Wall time (s) | Input tokens | Cache-read tokens | Output tokens | Findings summary |
|---|---|---:|---:|---:|---:|---:|---|
| Baseline (`7ea366b7`) | `f59b086` | 54 | 132.0 | 155,198 | 1,517,147 | 18,206 | 1 blocking, 1 advisory, 2 nit |
| Role Lenses (`944c5388`) | `f59b086` | 27 | 84.0 | 68,955 | 383,132 | 12,708 | 8 points across 3 lenses (0 blocking caught) |
| Baseline (`5d1ed157`) | `7c066f9` | 33 | 120.0 | 109,849 | 517,893 | 18,781 | 0 blocking, 3 advisory, 3 nit |
| Role Lenses (`ed8e8d64`) | `7c066f9` | 24 | 69.0 | 80,812 | 333,148 | 11,566 | 8 points across 3 lenses (combined with overlap) |

*Note:* The candidate single-prompt three-lens pass ran faster than baseline primarily because baseline verified full rubric/test suites (`static-checks.test.mjs`, `delivery-dashboard.test.mjs`), which is **also why Baseline caught a runtime-crashing blocking defect that Role Lenses missed**: `check-dashboard.mjs:84-85` uses `(Array.isArray(e.links) ? e.links : [])` leniently while `dashboard-template.html:255,473` calls `.forEach(...)`, letting malformed truthy non-array `links`/`asks` pass `add-entry.mjs` and throw at render time. Adding Role Lenses in parallel rather than instead of `Standards + Spec` would add ~70–84s and ~70k–80k input tokens per full review.

### Finding verification (confirmed unique vs overlap vs non-defect)

Every point raised by the candidate reviewer was checked directly against source files (`add-entry.mjs`, `check-dashboard.mjs`, `inspect-footprint.mjs`, `delivery-dashboard.test.mjs`, `retention-lifecycle.md`):

| Lens | Diff A (`f59b086`) | Diff B (`7c066f9`) | Unique confirmed count | False positives / overlaps / noise |
|---|---|---|---|---|
| **Design** | 2 points: split strictness checks between `add-entry.mjs` and `check-dashboard.mjs` (partially overlaps Standards + `newestDate` nit); unshared `ENTRIES_BLOCK` helper preference (covered by `codebase-design`). | 3 points: 256-error cap masking child unreadability + unreadable child `"unknown"` kind (**both overlapped Baseline**); global `inventoryComplete` nullifying clean bucket allocations & non-unreadable `scopeIssues` inside `buckets.unreadable` (confirmed nuance); child category vs entry category + hardlink `seen` order (design tradeoff already bounded by `codebase-design`). | 1 confirmed nuance + 1 tradeoff (low signal over Standards + `codebase-design`) | 2 overlaps (`256`-cap, `"unknown"` kind); 2 structural style preferences |
| **First-Principles** | 3 points: concurrent prepends conflict at index `0` (**overlapped Baseline**); `JSON.stringify(entries, null, 2)` adds ~25% whitespace leaving only ~24.7 KB headroom below `400 KB` `MAX_FILE` (**unique confirmed**); prepending + `entry.date < newestDate` warning makes historical backfill impossible via `add-entry.mjs` (**unique confirmed**). | 3 points: external symlink `--path` root outside repo bypasses `symlink-escape` check and undercounts via `lstatSync` (**unique confirmed**); `--ticket` slice filters families before `buildCensus` while keeping `census.complete: true` (**unique confirmed**); docs ask for Trash vs purge records while `--cleanup-record` only accepts `scope: "whole-family"` (**unique confirmed**). | **5 unique confirmed** operational constraint / invariant gaps | 1 overlap (`bothPrepend` conflict) |
| **UX (Operator)** | 3 points: heuristic `SAUSAGE` warnings become fatal with no `--allow-warnings` escape hatch (**unique confirmed**); `--dry-run` stats report pre-insert entry/byte counts instead of projected post-insert counts (**unique confirmed**); exit `2` writes plain text to `stderr` instead of JSON despite the stdout JSON contract (**unique confirmed**). | 2 points: `summary()` omits all new `#245` `census`/`breakdown`/`unreadable` signals (**unique confirmed**); `census.complete: true` alongside `coverage.complete: false` + unbacked doc JSON keys (`retention-lifecycle.md:80-96` **partially overlapped Baseline nit**). | **4 unique confirmed** CLI / operator usability gaps (+1 partial overlap) | 1 partial overlap (`retention-lifecycle.md` doc keys) |

## 3. Verdicts (Adopt / Adapt / Reject)

1. **Always-on extra role subagents — REJECT.**
   Running whole-design role lenses on every review adds cost/latency (~69–84s per pass) and—if substituted for `Standards + Spec`—misses `blocking` code defects (`check-dashboard.mjs:84-85`).

2. **Design lens — REJECT.**
   Did not demonstrate consistent unique value beyond `Standards` (`rubric-app.md`, `data-modeling/review-lens.md`), `codebase-design`, and `improve-codebase-architecture`. Adding a third generic design subagent duplicates existing skills and pushes architectural style preferences toward blocking noise.

3. **First-Principles lens — ADAPT (opt-in, risk-triggered).**
   Highest unique confirmed yield (5/6 non-overlapping points confirmed directly in code). Included as an optional addendum in [role-lenses.md](../../../skills/engineering/code-review/references/role-lenses.md) triggered when a diff introduces hard caps/budgets, filesystem/symlink/path invariants, filtered views asserting global completeness, or strict doc-vs-schema contracts.

4. **UX / Operator Experience lens — ADAPT (opt-in, surface-triggered).**
   High unique confirmed yield (4/5 non-overlapping points confirmed directly in code), filling the non-browser gap left by [visual-critics.md](../../../skills/engineering/code-review/references/visual-critics.md). Included as an optional addendum in [role-lenses.md](../../../skills/engineering/code-review/references/role-lenses.md) triggered when a diff changes CLI flags, `--dry-run` / `--summary` output, JSON envelopes, exit codes, or warning/error ergonomics.

### Shared guardrails for both adapted lenses
- Neither lens gets its own permanent parallel agent slot by default; run only when its trigger matches (or fold into `Standards`/`Spec` on medium-risk diffs, or dispatch as a single focused subagent on high-risk operator/limit diffs).
- Neither alters `code-review`'s `blocking` bar: preference/polish stays `advisory` or `nit`; `blocking` still requires `file:line`, quoted hunk, concrete trigger, and observable wrong outcome or one-way door.
