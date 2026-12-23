# Lens catalogue

Lenses for a game project. Pick the ones that answer the owner's question. Prefixes keep finding IDs unique once the reports
are merged. "Common mistake" is what the coordinator should look for when rechecking.

| Lens (prefix) | Question | Evidence it needs | Common mistake |
|---|---|---|---|
| Architecture and data (ARC) | What makes the next change slow or risky? | Dependency counts, a probe that changes one source and watches the consumer | Reporting size or style with no change it would make easier |
| Interface and controls (UX) | Where do players hesitate, misread or get stuck? | Full tasks on rendered screens through real input (keyboard, controller, touch), in each supported language | Judging from code or a single screenshot |
| Art and 3D assets (ART) | Which assets fall below the project's own standard? | Renders at the distance and lighting players see, moving parts at both ends of their travel, and a coverage list | Auditing only the model files. Counting triangles or draws and calling the count a cost |
| Performance (PERF) | What do players feel, and what causes it? | Repeated runs on one quiet machine, with the worst frames as well as the median | Averages that hide stalls. One device standing in for all. No limit left behind to catch the next slip |
| Tests (TEST) | What would break without anyone noticing? | Faults seeded in a scratch copy, with a clean control | Reading a green suite as protection |
| Conformance (CONF) | Does the game do what was approved? | Approved rules compared with running behavior | Trusting a recorded match, or missing a rule's scope |
| Saves and reliability (REL) | Can it lose, corrupt or duplicate a player's progress? | Interrupted saves, old saves opened by the new build, a half-finished session reloaded in the packaged game | Trying only the clean path |
| Security and privacy (SEC) | What can someone reach that they should not? | Trust boundaries (mods, shared files, online play), permissions, secrets, dependency advisories | Listing theoretical issues with no path to them |
| Docs and onboarding (DOC) | Can a newcomer get from clone to a first change? | Following the instructions on a clean checkout | Checking that pages exist |

Existing skills go deeper on some lenses. Architecture can use
[game-native-design](../../game-native-design/SKILL.md) for the frame loop and the vocabulary in
[codebase-design](../../codebase-design/SKILL.md) for the code around it. Performance can use
[diagnosing-bugs](../../diagnosing-bugs/SKILL.md) once a stall reproduces.

ART covers models, textures, materials, shaders, and meshes the code builds, such as ground, roads,
walls and water. Its **coverage list** names every place that makes a mesh or loads an image, with a
verdict or "not seen" beside each. Build the list from the code and the asset folders before judging
anything. Sound, music, fonts and icons belong to no lens above, so give them a brief when the owner
asks for every asset.

## One finding through each lens

Real findings from two game audits. In each, the evidence the lens calls for decided the outcome.

| Lens | First sign | Evidence that settled it | Decision |
|---|---|---|---|
| ARC | A layout edit might not reach the game | One position changed in the editor's file, and the game kept the old one. TEST made a similar change and every quick test passed | One fix with one test, since both lenses had found the same cause |
| UX | The prompt sounded sure of itself | Played with real input: it said "Fits" in the success color at the wrong rack, and one press later the item turned red | Allowed, unknown and refused actions each get their own look |
| ART | Several models looked slightly off | The same view rendered before and after converting the stored colors in a scratch copy | One conversion for every model instead of repairs one by one |
| PERF | The game paused when play began | Three paired runs: 1.5 to 1.9 s as shipped, under 0.01 s with the music streamed | Stream long music and leave short sounds alone |
| TEST | A shorter suite caught all 44 faults its author chose | 16 fresh faults: the shorter suite caught 4, the full suite 12 | Move the missing checks across before removing anything |
| CONF | A rule's text seemed to allow an early hint | The rule's scope named the levels where the hint must not appear | The finding stands. Read the text and the scope together |

## Boundaries to settle in the briefs

| Subject | Counted or described by | Decided by |
|---|---|---|
| Counts and sizes, such as draw calls or download size | The lens that counted | PERF, with a measurement |
| A rule the interface breaks | CONF | UX decides whether the rule or the interface should change, then the owner |
| Slow tests | TEST | TEST. PERF covers the game |
| Duplicate data sources | ARC | ARC. TEST says whether a check would catch a mismatch |
| Scripts and hooks that run other programs | SEC | SEC if someone hostile could use them, REL if they can hang or fail halfway |

## Recommending fewer tests

For each test to remove, name the test that stays and catches the same fault. Prove it: seed the
fault in a scratch copy and watch the surviving test fail. Then run the whole reduced suite against
faults that today's suite catches. A faster suite that misses one of them is not ready.

Finish with **fresh faults**: new ones, written after the reduced suite is done, by someone who did not
write it. The TEST example above shows what the author's own list can miss.

Before removing anything, time the existing tests side by side. That can save more than removal and
costs no protection.

Moving a test to a suite that nothing runs on a schedule amounts to removing it.
