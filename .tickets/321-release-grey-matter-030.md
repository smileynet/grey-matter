---
id: "321"
title: "Release grey-matter 0.3.0 after tkt 0.6.0 and feat 0.8.0"
status: in_progress
blocked_by: []
priority: high
validation_criteria:
  - "Product, native and upgrade checks pass on Windows, macOS and Linux for the exact candidate, with any accepted gap recorded"
  - "tkt v0.6.0 and feat v0.8.0 are observed published before grey-matter is published"
  - "v0.3.0 is published on GitHub with verified assets and stable points at the candidate"
tags: ["kind:enhancement", "stream:tooling"]
assignee: "claude"
---
## What to build

Prepare, verify, stage and publish grey-matter 0.3.0, the first GitHub release. The user asked for this on 2026-12-25, with publication only after tkt and feat have published their new releases. Version and scope come from docs/plan.md, Next release scope. The staged 0.2.0 candidates were never published and main has moved about 1,480 commits past them.

Follow docs/agents/release-contract.md. The user approved turning on immutable releases for the repository; it is on.

Open: Antigravity needs an owner classification on the macOS and Linux machines, or an accepted gap.

## Acceptance criteria

- [ ] Checks pass for the exact candidate on Windows, macOS and Linux.
- [ ] tkt v0.6.0 and feat v0.8.0 are out before publication.
- [ ] v0.3.0 is published and verified, and stable points at it.