---
name: game-project-audit
description: "Audit a whole game project, not an app or service, through several lenses at once (architecture, interface, art and 3D assets, frame time, tests, approved behavior), then recheck, reconcile and rank the findings into one decision list. Use when asked to \"run a game project audit\" or for this skill by name. A passing \"deep dive\", \"review\" or \"health check\" does not ask for it."
---

# Game Project Audit

Several independent audits look at one game project, each through a different **lens**. A coordinator
rechecks what they found, lets one lens correct another, and hands the owner one ranked list.

The audit is **read-only** from start to finish. Its output is findings and decisions. Fixes,
tickets and commits wait for the owner's answer.

**Games only.** The evidence comes from playing the build, rendered frames, frame times, saved games
and the packaged game. The game's own editors and build tools are in scope. An app, service, library
or command-line tool needs other evidence, so if the project is not a game, say so and stop before
step 1. Offer `improve-codebase-architecture`, which the owner invokes, for an app's structure.

For a diff use [code-review](../code-review/SKILL.md). For a repo's skills and agent guidance use
[conformance-audit](../../meta/conformance-audit/SKILL.md). For one area, run its lens alone from
[the catalogue](references/lenses.md) and skip the coordination.

## 1. Choose the lenses

Start from the areas the owner named. If they named none, pick by what could hurt players most.
For each, write the question the owner wants answered.

Give an area its own audit when it needs its own **kind of evidence**: reading code, playing the
build, timing frames, seeding faults, or comparing against approved rules. Merge two areas that
would use the same evidence. An area with a single open question becomes one check inside the
nearest lens.
[references/lenses.md](references/lenses.md) lists common lenses with the evidence each needs
and the mistake each tends to make.

Running audits in parallel sessions or subagents spends the owner's usage. Do it when they asked
for it. Otherwise run the lenses one after another in this session, using the same rules and report
format, or offer the parallel version with its size.

Done when every lens has one question and its own evidence.

## 2. Scout before briefing

Spend one pass finding what every audit would otherwise find separately, or get wrong:

- the baseline commit, uncommitted work, and who else is changing this checkout
- the version players have today (store build, hosted page), and how far it is behind the baseline
- the engine version, the target platforms, and which of those this machine can stand in for
- the project's own commands to test, launch, package and measure, and how long each takes, or that nobody knows
- everyday commands with side effects: anything that commits, pushes, publishes, sends or writes to
  real saves
- where approved intent lives (requirements, decisions, tickets) and which source wins
- free disk space, and anything only one process can use at a time
- project duties that follow a code change, which do not apply to an audit

When anyone else may change the checkout, make one separate copy at the baseline for all the audits
and remove it at the end. A clone with its remote removed leaves the project untouched. A worktree is
smaller and adds an entry to the project's `.git`, so say so. If the audits must share a live
checkout, have each record the commit it read.

Done when the baseline is recorded and each command the audits will use has been run or read in the
project's own tooling.

## 3. Write one rules file and short briefs

Choose an output folder the owner can open. An ignored build or scratch folder works. Say now if Git
will not keep it.

Fill in [references/audit-rules.md](references/audit-rules.md) once and point every audit at it.
Commands, limits and scales go there. A brief adds its question, scope, overlaps, leads, report path
and finding prefix.

Wherever two lenses touch the same subject, both briefs name the one that owns the conclusion: the
asset audit counts draw calls, and the performance audit decides whether they matter.

Done when every overlap you can name has one owner.

## 4. Collect finished reports

A worker that has stopped may still have a benchmark running. Accept a report when the file has
every section and the worker confirms that nothing it started is still running. Otherwise send
it back to finish.

## 5. Recheck

Read every report in full. Then go back to primary evidence yourself (the code, the raw data, the
rendered frame) for each finding that is high severity, that would lead the summary, or that
contradicts something recorded as done. Record how you checked and what you saw.

- Read a rule whole, including its scope, before accepting or rejecting a claim that it is broken.
- Treat a recorded "pass", "match" or "closed" as a lead. Open what it cites.
- When a leading fix is cheap to try, try it in a scratch copy and measure before and after. A tested
  fix outranks a predicted one. Report what you tried that did not help.
- A claim you did not recheck stays in, marked as resting on its report.

Done when every finding in the top of the ranking has a line in the verification table.

## 6. Reconcile

Go through the findings as one set:

- **Same cause, two lenses:** one item with both IDs. Independent discovery raises confidence.
- **One lens assumed what another measured:** the measurement wins, and the rank changes.
- **Same file or same fix:** plan them together.
- **One depends on another:** order them, and say why.
- **Two lenses disagree:** settle it with evidence, or list it as unknown.

Done when each finding is ranked, merged, or left in its report on purpose.

## 7. Rank and hand over

Write the summary from [references/summary-template.md](references/summary-template.md). Order the
work so that each batch makes the next one safer: small visible faults, then gaps in the safety
net, then larger player-facing work, then structure. Close test gaps before removing tests.

Keep the owner's decisions apart from the findings, and put them first. Each one needs a
recommendation, what changes if they agree, and a picture or a link to try it. Say what works and
should be left alone, and what nobody checked.

With more than a handful of findings, give the owner one page to answer from
([delivery-dashboard](../../productivity/delivery-dashboard/SKILL.md) has the decision format). Give
each finding a plain one-line title and fix, group them in the order of work, and assume agreement so
the owner marks only exceptions. Update the same page as findings are fixed.

Finish by checking that the tracked files are unchanged, removing scratch that no report cites
([artifact hygiene](../../meta/repository-artifact-hygiene/SKILL.md)), and telling the owner whether
the reports sit somewhere durable. Ask which batch to start. Approved work goes to `to-tickets`,
which the owner invokes.
