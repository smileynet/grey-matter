---
id: "326"
title: "Document the Qwen Code extension install and record live 0.32.0 results"
status: done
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

- [x] README has a Qwen install section that warns against installing the repository directly.
- [x] The research note and maintainer docs carry the 0.32.0 live results.

## Resolution (2027-01-01)

documented the existing Qwen extension and verified it live on 0.32.0

### Verification
1. ✓ README has a Qwen install section that warns against installing the repository directly — "README.md 'Qwen Code extension' section gives deploy.mjs qwen install and warns against qwen extensions install on this repo (0 skills loaded live); tkt:tkt form verified live to load 4 skills"
2. ✓ Research note and maintainer docs carry live Qwen 0.32.0 results — "qwen-code-plugin-compat-20261125.md 'Live results on 0.32.0' table plus distribution-maintenance.md and harnesses.md; verdict pre-merge: PASS (1 of 1 selected), pre-push doc-links and home-path ok"
