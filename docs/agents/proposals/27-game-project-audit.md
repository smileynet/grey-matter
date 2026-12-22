# Proposal 27 — Audit a whole game project in parallel

Status: approved by the maintainer, 2026-12-22, pending review. Drafted on `claude/project-audit-skill`. Not deployed.

Add a `game-project-audit` skill, for games and not apps. It runs several read-only audits of one game, rechecks what they
found, settles overlaps and gives the owner one ranked list.

## Evidence

One run, on 2026-12-22, on a Godot game with an existing test suite, ticket board and register of
approved rules. Six sessions covered architecture, UI, 3D assets, performance, tests and conformance.
Five reports arrived within 48 minutes. Performance took 99.

| What happened | What the skill does about it |
|---|---|
| The asset audit rated 117 avoidable draw calls medium. The performance audit measured their cost at 0.2 ms at most, so the item fell to low | Briefs name who owns each conclusion. A measurement outranks an assumption |
| Two audits found the same duplicate data source by different routes | Merge into one item. Independent discovery raises confidence |
| A trimmed test suite ran 19% faster and missed five seeded faults that the current one catches | A test goes only when another is shown to catch the same fault |
| A session ended its turn with benchmarks still running | A finished turn is not a finished report |
| One audit's scratch reached 2.7 GB because each launch kept a profile | Measure after the first run, and clear leftovers per run |
| Another agent's edits landed in the shared checkout during later timing runs | Audit a separate copy at the baseline when others may change the checkout |
| 325 recorded "matches" cited one file, and some did not state the condition they claimed | Recorded passes are leads |
| The coordinator nearly rejected a valid finding by reading half of a rule | Read a rule whole, including its scope |

## Second case

A fresh agent followed steps 1 to 3 of the first draft on a command-line tool, without starting any
audits. It chose six lenses, dropped assets, folded performance into one check and merged
documentation into the interface. It also reported 15 places where the draft was unclear or did not
fit. The main corrections:

- List everyday commands that commit or push by themselves. "Change no tracked file" did not cover them.
- Add a reliability lens. Nothing asked whether the tool could lose or damage people's data.
- Say what to do when the owner names no areas, or when an area holds only one question.
- Put severity, effort and source order in the rules file, where the audits can see them.
- Name the output folder and the separate copy before the audits start.

## Third case

The same six-area request ran on a second Godot game a day earlier, without this skill. It went further:
the owner answered every finding from one page in a single message, and 110 of 116 findings were
marked done about 14 hours later. What it added:

| What happened | What the skill does about it |
|---|---|
| A reduced test suite caught all 44 faults its author chose, then 4 of 16 fresh ones | Someone else writes the last set of faults |
| Running the old tests side by side took them from 37 s to 9 s with none removed | Try that before removing tests |
| Four fixes were tried in a scratch copy and took a slow frame from 20 to 12 ms. Three other ideas did not help | Test cheap fixes, and report the ones that failed |
| The hosted game was one build behind, so players still met fixed faults | Scouting records the version people use |
| The owner found the first summary too detailed, and later asked for pictures and links beside each decision | Decisions come first, with a picture or a link to try |

**Not tested:** the revised text in a new session, steps 4 to 7 of this text by anyone but its author, a game
on another engine, a game without tests, and any harness besides Claude Code.

## Why a new skill

- `conformance-audit` measures agent guidance against grey-matter's own standards and applies fixes.
  This one reads the game and changes nothing.
- `code-review` starts from a diff. `improve-codebase-architecture` covers one lens and is invoked by
  the user. `research-audit` checks citations.
- `coordinate-delivery` lands work through tickets. An audit has no tickets, worktree merges or
  integration, and its hard part is reconciling findings.

## Changes

| File | Change |
|---|---|
| `skills/engineering/game-project-audit/` | New skill, with a rules template, lens catalogue and summary template |
| `compass`, engineering README, `GLOSSARY.md`, `CHANGELOG.md`, Kiro Crew manifest | Index entries |
| `conformance-audit` | One line sending questions about a game to the new skill |
| `coordinate-delivery/references/harness-claude.md` | A completion notice can arrive while background work is running |
| `scripts/skill-intent.test.mjs` and its fixture | The pinned catalog gains a list of additions |

## Maintainer decisions

**Games only.** Decided 2026-12-22. The name, the phrase and the first lines all say game, and the skill
declines an app, service, library or command-line tool. Both full runs were games. The planning trial on
a command-line tool had to drop assets, fold performance into one check and use transcripts instead of
rendered screens, which suggests an app audit needs its own lenses.

**Agents may choose this skill themselves, on a distinct phrase.** Decided 2026-12-22. "Run a game project
audit" starts it. "Do a deep dive" does not, because people say that in passing about one bug or file.
The cost is one more description loaded in every session. The skill still starts parallel sessions only
when the user asked for them.

One fresh agent matched 12 messages to the 35 agent-invocable descriptions. The four game project audit
requests chose this skill. Four requests on a web app, a web service and a command-line tool did not, even
with the exact phrase, and neither did a deep dive or a health check on a game.
