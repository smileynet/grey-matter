---
id: "246"
title: "Distinguish Trash removal from observed space recovery"
status: done
blocked_by: []
priority: high
validation_criteria:
  - "Hygiene scenarios distinguish reversible Trash moves, exact authorized permanent disposal and unknown batch disposition."
  - "Report examples separately label moved bytes, removed targets, observed same-volume free-space change and unavailable physical attribution."
  - "Applicable documentation and syntax stages pass with independent scenario review."
tags: ["stream:test-verification", "kind:enhancement"]
---
## Intent source

Sam accepted this Tagalog Helper storage-retro follow-up on 2026-11-04. Moving about 3.2 GiB into Trash initially freed no space. Later disappearance of that batch had no attributable purge command in the inspected trace. The project subsequently implemented guarded Trash/purge and honest result metrics; portable hygiene guidance still needs the goal/disposition branch.

Source: https://github.com/smileynet/tagalog-helper/blob/ee4ecc8/docs/storage-retro-fixes-review.html

## Read first

- skills/meta/repository-artifact-hygiene/SKILL.md
- skills/meta/repository-artifact-hygiene/references/retention-lifecycle.md
- skills/meta/repository-artifact-hygiene/references/inspection.md
- docs/agents/report-format.md

## What to build

Judgement improvement with structured reporting support: distinguish a request for reversible removal from a request to free space. Describe the consequences of the project's supported executor dispositions and apply existing exact user authorization. A Trash move is removal from the workspace, not proof of reclaimed capacity. Permanent disposal remains a distinct authorized action; unknown disposition stays unknown.

Report moved bytes, purged target counts, remaining batches and observed same-volume free-space before/after separately. Explain that APFS clones, open files and concurrent writers prevent exclusive physical attribution from du or a volume delta. Prefer a short branch and disclosed examples in the existing hygiene owner, not more global instructions.

## Judgement and portability

Use the existing artifact-hygiene skill for purpose, ownership, useful evidence, retention and acceptance decisions. Tools supply measured facts, coverage and changed-input observations; they do not infer disposability from names, age, size, ticket status or a complete scan. Keep examples portable across build systems and storage layouts. Incident-specific formats are scenario inputs, not a required global taxonomy or policy engine. Prefer a short skill/reference improvement over new automation when the decision requires context.

## Acceptance criteria

- [x] Guidance identifies the cleanup goal and supported disposition before executing approved targets.
- [x] A Trash-only scenario reports moved data without claiming freed disk space.
- [x] A missing batch with no observed purge is reported as unattributed, not credited to the agent.
- [x] A permanent-disposal scenario uses exact existing authorization and preserves unrelated Trash contents.
- [x] Report examples separate candidate allocation from observed volume change and disclose concurrency limits.
- [x] Applicable documentation checks and independent scenario review pass.

## Out of scope

A new generic purge executor, blanket Trash emptying, duplicate implementation of Tagalog Helper's completed repair, or new approval steps when authorization already exists. Local ticket 212 owns archive proof/recovery-consumer preflight, not this disposition-reporting contract.

## Resolution (2026-12-03)

done: added cleanup goal vs supported disposition guidance to repository-artifact-hygiene SKILL.md and three worked scenarios (Trash-only, unattributed missing batch, targeted permanent disposal preserving unrelated Trash + candidateLogicalBytes/candidateAllocatedBytes vs volume delta + CoW/open-file/concurrency limits) to references/retention-lifecycle.md; independent reviewer PASS (0 blocking); pre-push 7/7 and verdict pre-merge: PASS (1 of 1)
