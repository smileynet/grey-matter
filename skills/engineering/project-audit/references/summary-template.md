# Combined summary (template)

One file, about 150 lines. The owner should be able to stop after the first table and still know
what to do next. Detail stays in the reports, reached through finding IDs.

---

# <Project> audit: combined findings

<Date>, <platform>. Baseline `<commit>`, `<commit>` at the end. Tracked files changed: <none>.
Reports: <links, with their prefixes>.

## Verdict
<Two or three sentences: what is sound, and the few places where problems concentrate.>

| Area | Grade | In one line |
|---|---|---|

## Recommended order
Effort: S is under half a day, M is one to two days, L is longer.

### Batch 1: visible faults with small fixes
### Batch 2: safety net, before any larger change
### Batch 3: user-facing work
### Batch 4: structure

Each batch is a table:

| # | Change | Findings | Effort | Ticket |
|---|---|---|---|---|

## Where the audits overlap or disagree
<Findings merged, reranked or tied together, with the evidence that decided it.>

## Decisions for the owner

| # | Question | Recommendation |
|---|---|---|

## Tickets to update
<Already done, needs rewording, closed but still wrong. Nothing has been edited.>

## Leave alone
<What works, so nobody tidies it.>

## What the coordinator verified

| Claim | How | Result |
|---|---|---|

Everything else rests on the individual reports.

## Not covered
<Devices, builds, languages, flows and records nobody looked at.>
