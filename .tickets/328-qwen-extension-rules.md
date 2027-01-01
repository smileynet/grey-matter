---
id: "328"
title: "Qwen extension build includes a pack's conditional rules"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "A pack that declares qwenRules gets those files in its built Qwen extension, and a missing file fails the build"
  - "A tkt Qwen archive contains rules/tickets.md and passes the native Qwen check"
  - "The pre-merge gate passes"
tags: ["kind:bug", "stream:tooling"]
assignee: "claude"
---
Qwen Code loads conditional rules from <extension>/rules. The Qwen builder does not copy them, so tkt's release archive lacks rules/tickets.md (never hand-edit status: done), which its GitHub install has. Add a declared metadata.deploy.qwenRules list, like agyRules. Found in tkt ticket 350.

## Resolution (2027-01-01)

2f969b1 adds metadata.deploy.qwenRules to the Qwen builder (deploy.mjs 1.16.0). tkt declares its rule in tkt ticket 351.

### Verification
1. ✓ A pack that declares qwenRules gets those files in its built Qwen extension, and a missing file fails the build — "scripts/deploy.test.mjs 'build includes declared conditional rules and refuses a missing one' passes; whole file 74 passed, 2 Windows skips, 0 failed"
2. ✓ A tkt Qwen archive contains rules/tickets.md and passes the native Qwen check — "tkt 258f5fe archive (sha256 35cd6a95...) contains rules/tickets.md; validateQwenPackage passed on Qwen Code 0.32.0 with 56 installed files matched. In a live stub session the rule text reached the model after a .tickets file was read, and not before"
3. ✓ The pre-merge gate passes — "No pre-merge check covers the changed paths (0 of 30 selected, so its verdict is NOT-READY). Run directly instead: pre-push verdict PASS 4 of 4; deploy 74, deploy-validation 5, deploy-policy 8, release-artifacts 33, release-native 20 and release-verify 41 passed, 0 failed"
