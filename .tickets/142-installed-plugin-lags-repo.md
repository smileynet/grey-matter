---
id: "142"
title: "Installed plugin lags the repo so orient routes to skills that are not installed"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "Version gap confirmed or rejected"
  - "orient falls back when a routed skill is missing"
tags: ["stream:tooling"]
---

# Installed plugin lags the repo so orient routes to skills that are not installed

## Origin

Field report from philippines-trip, 2026-11-01. `orient` told the session to start the pick with `implement` and to use `compass`, but this session's installed grey-matter plugin did not offer `implement`, `implement-spec`, `handoff` or `wrap-session`, although all exist in `skills/` in this repo. The handoff dead-ended and the agent improvised.

## Acceptance criteria

- [x] Confirm or reject the version gap (installed plugin version vs repo skills) with evidence.
- [x] If confirmed: release, or make orient/compass check the installed skill list and fall back (e.g. to tkt-work) when a routed skill is missing.
- [x] verify-tkt-usage or a similar check flags skills that reference uninstalled skills.

## Field report — 2026-11-01

Observed again: installed tkt 0.4.0 and grey-matter 0.1.0 (both installed Oct 23) were older than the local source checkouts, so features and tickets already upstream weren't available in the session.

## Resolution (2026-12-03)

done: solved by 12h agent-sync timer, deploy.mjs, and SessionStart notice hooks keeping installed plugins aligned with source
