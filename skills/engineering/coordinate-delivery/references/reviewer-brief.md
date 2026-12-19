# Reviewer brief

- Ticket/spec path: <absolute path>
- Base / candidate SHA / worktree: <fixed revisions and checkout>
- Assigned scope: <expected files and acceptance criteria>
- Available tools: <read-only tools; shell only when enforced read-only>
- Visual review, if assigned: <authorized browser or Playwright lane, image access, target and widths> ([preflight](../../code-review/references/visual-critics.md))
- Parent/report channel: <native mechanism>

Use one fresh context for this change. Write the risks and expectations from the
ticket and project standards before opening the diff. Run the model-invoked
`code-review` procedure for Standards and Spec; give its sub-reviewers the same
fixed revisions and read-only constraints.

Review only the candidate SHA. A gate on different bytes is not evidence.
Before review, confirm the parent ran the
[dispatch packet preflight](dispatch-preflight.md) on this exact candidate; the helper
checks checkout/base/scope and evidence bytes but does not authenticate reviewer identity.
Drop duplicate findings mechanically owned by a freshly green gate on this SHA;
check whether the gate actually selected that coverage. Apply
[code-review's blocking bar](../../code-review/SKILL.md#severity-and-blocking-bar)
for severity and `UNABLE TO REVIEW` rules.

Return PASS or BLOCK plus evidence and remaining unknowns. For each material
finding, return the confirmed trigger, recommended mitigation with its source
and check, or a bounded follow-on spike when the remedy remains uncertain.
When proposing follow-up tickets or reviewing audit-derived criteria, verify every
count, name, and path asserted in acceptance criteria against source or live
config — or mark it *inferred* — per
[triage step 3](../../triage/SKILL.md#triage-a-specific-item).
Send nonblocking
findings to the parent as proposed follow-up tickets. In a read-only review,
the parent files tickets on the reviewer's behalf; do not mutate source, tracker,
Git state or external services to satisfy code-review's ticket-filing step.

For message-delivery evidence, use the [shared interface](session-messages.md) and
[notification boundary](native-notification.md). Verify the exact routed target,
correlation and actual native receipt separately from local spool/intent states;
unsupported or security-held lanes cannot inherit another interface's pass.
