# Optional Role Lenses (First-Principles and Operator UX)

Kiro Crew runs separate whole-design `design`, `first-principles`, and `ux` review lanes on PRs (prior art); grey-matter rejects always-on extra lanes and rejects a separate `Design` lens (already covered by `codebase-design`, `improve-codebase-architecture`, and [rubric-app.md](rubric-app.md)), adapting only **First-Principles** and **Operator UX** as opt-in triggers when a diff hits the surfaces below.

These lenses **do not** relax the [Severity and blocking bar](../SKILL.md#severity-and-blocking-bar): style or refactor preferences remain `advisory` or `nit`, and `blocking` still requires `file:line`, a quoted hunk, a concrete trigger, and an observable wrong outcome or one-way door.

## When to run

Run one or both lenses only when the pinned diff touches its trigger surface. Skip them on routine doc tweaks, pure copy edits, or narrow single-function bugfixes without boundary/CLI changes.

| Lens | Trigger surface | Complements |
|---|---|---|
| **First-Principles** | Hard byte/entry/time caps, filesystem/symlink/hardlink walks, filtered views emitting global `complete` flags, serialization order constraints, or doc-enforced schemas | `Spec` and `Standards` |
| **Operator UX** | New/changed CLI flags, `--dry-run` / `--summary` output, JSON stdout contracts, exit codes, or warning-vs-error policies | [visual-critics.md](visual-critics.md) (which covers browser/UI surfaces) |

Do not spawn separate extra agents for low/medium diffs: either include the matching lens question in the `Spec` or `Standards` prompt, or run one dedicated read-only subagent carrying the selected lens on high-risk operator/limit changes so `Standards` and `Spec` stay uncrowded.

## Lens briefs

### First-Principles addendum

> Also check unstated physical and logical assumptions in the diff:
> 1. What hard cap, growth ceiling, or ordering rule breaks on realistic repeated use (for example: whitespace overhead vs file-size limit, error/entry caps hiding per-child failure, chronological sort order vs prepend workflows)?
> 2. Can a filtered slice (`--ticket`, `--path`, partial walk, symlinked root outside repo) falsely report a global `complete: true` or undercount via `lstat`?
> 3. Do documented states or recovery workflows contradict what the validator/schema actually accepts?

### Operator UX addendum

> Also check the operator and automation contract of changed CLI or report surfaces:
> 1. Do `--dry-run`, `--summary`, and JSON vs exit-code paths report projected state accurately and expose newly added metrics/signals?
> 2. Can heuristic warnings block valid workflows without an explicit override, or do error exits (`exit 2`) break a documented `stdout` JSON envelope?
> 3. Can two boolean flags (`census.complete` vs `coverage.complete`) mislead an operator reading summary output?
