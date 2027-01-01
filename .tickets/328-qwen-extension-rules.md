---
id: "328"
title: "Qwen extension build includes a pack's conditional rules"
status: in_progress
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