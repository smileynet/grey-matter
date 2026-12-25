---
name: status-report
description: "Write low-cognitive-load status updates focused on outcomes, reviewable links, and next steps. Use when giving a progress report, end-of-task summary, or when asked to re-summarize work without implementation noise."
---

# Status Report

Give the human a fast, scannable read on what changed for them, what to open, and what happens next. Keep cognitive load low: group by **outcome**, not by tool call, file, or commit.

If invoked right after a dense or noisy message, compress that last update into this shape without re-running work.

## Structure (in priority order; omit empty sections)

1. **Needs you** *(only when blocked or awaiting a choice)* — Lead with each decision or approval needed, paired with a concrete recommendation so the reader can answer in a word. Link to the dashboard Decisions tab when one exists. See [asking for a decision](#asking-for-a-decision).
2. **What's done** — 1–5 short bullets in the user's terms: what they can now do, see, or stop worrying about. Combine related edits into one outcome; use the project's `GLOSSARY.md` terms.
3. **To review** — Clickable links to the specific updated artifacts worth opening (dashboard, updated docs/pages, PRs, previews, screenshots). Say *why* to click each link and label fidelity when not live (`draft`, `mocked`, `wireframe`). When `~/.config/grey-matter/hub.json` exists, run `node <delivery-dashboard-skill>/scripts/serve-hub.mjs --url <repo-root> [--path <rel>] [--hash <tab>] --check --markdown` per [report-format.md](../../../docs/agents/report-format.md#html-rules) and include **both** the **LAN (mDNS)** and **Tailscale** links so the reader can pick whichever works on their network.
4. **Next steps** — 1–3 concrete moves: what happens next automatically vs. what waits on the user.
5. **Caveats** *(exception-only)* — Surface checks only when something **failed, skipped, timed out, errored, or was not run**, naming the outcome class and what remains unknown. Omit when required checks ran and passed.

## Asking for a decision

1. **Check it is still open.** Search the project's decisions, tickets and feedback first. If the answer is there, use it and don't ask.
2. **Show the choices side by side.** For anything a person will see, use a picture or mock-up of each option in place, labelled when it isn't real. Select the recommended one and give one line of why.
3. **Use plain names.** Say what a thing is before asking about it ("a page of your wording that agents read first", not "the voice sheet").
4. **Ask once.** An approval covers what was shown. If it was passed over, don't repeat it in every report. Ask again only when something shown was wrong or has changed, and say what.

## Keep the sausage out of chat

- **Route detail to its durable home.** Put commands run, commit hashes, file lists, test counts, ticket IDs, and refactoring notes in ticket resolutions, [delivery-dashboard](../delivery-dashboard/SKILL.md) `details`, or PR bodies — mention a ticket ID or path in chat only when the reader needs it to act or open a file.
- **Scale to the moment.** A single small task takes 3–6 lines (skip section headings if they add clutter); a milestone or multi-ticket wrap uses the sections above.
- **No ceremony.** Skip preambles ("Here is a summary of what I did…") and closing recaps that repeat the bullets.
- **Escalate rich views.** When an update needs interactive decisions, visual comparisons, or a full ticket map, update [delivery-dashboard](../delivery-dashboard/SKILL.md) (or write an HTML report per [report-format.md](../../../docs/agents/report-format.md)) and link it here instead of building large tables in chat.
