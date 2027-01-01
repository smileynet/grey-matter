---
id: "326"
title: "Document the Qwen Code extension install and record live 0.32.0 results"
status: in_progress
blocked_by: []
validation_criteria:
  - "README has a Qwen install section that warns against installing the repository directly"
  - "Research note and maintainer docs carry live Qwen 0.32.0 results"
tags: ["kind:enhancement", "stream:tooling"]
assignee: "claude"
---
## What to build

The Qwen Code extension (`deploy.mjs qwen`) was written from v0.28.4 source with no CLI installed. Qwen 0.32.0 is now installed: record what a real run shows, and tell README readers how to install it. The README never mentions Qwen, and installing the repository directly reports success while loading no skills.

## Acceptance criteria

- [ ] README has a Qwen install section that warns against installing the repository directly.
- [ ] The research note and maintainer docs carry the 0.32.0 live results.
