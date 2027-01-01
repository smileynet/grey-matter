---
id: "332"
title: "Ship the MCP build-and-harden guidance in 0.3.0"
status: done
blocked_by: []
validation_criteria:
  - "The skill, checklists, visual guide and images are committed and the repo gate passes"
  - "The published 0.3.0 archives contain mcp-build-and-harden"
tags: ["kind:enhancement", "stream:tooling"]
assignee: "claude"
---
The owner asked for the MCP guidance to be in the 0.3.0 release. It was finished locally but never committed, and it pointed to a skill this repo does not have.

## Resolution (2027-01-01)

The MCP guidance shipped in 0.3.0 after its security advice was corrected.

### Verification
1. ✓ The skill, checklists, visual guide and images are committed and the repo gate passes — "Commits 23aae9c and a31bc7c; gate.mjs pre-merge passes; two independent reviews found no blocker"
2. ✓ The published 0.3.0 archives contain mcp-build-and-harden — "All five archives on the public v0.3.0 release contain mcp-build-and-harden, and a fresh Claude Code install from GitHub includes it"
