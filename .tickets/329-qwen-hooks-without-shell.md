---
id: "329"
title: "Qwen hooks run on Windows without Git Bash"
status: in_progress
blocked_by: []
priority: high
validation_criteria:
  - "The built Qwen extension's hooks run with the normal Windows PATH and under Git Bash, with and without a space in the install path"
  - "A build fails when a hook command cannot be expressed without a shell"
  - "The native Qwen release check fails when a session-start hook does not succeed"
  - "The applicable gates and tests pass"
tags: ["kind:bug", "stream:tooling"]
assignee: "claude"
---
The Qwen extension reuses Claude's hooks file, whose command is a quoted shell string. Started from cmd or PowerShell, Qwen 0.32.0 passes the quotes literally to node and every hook fails as a warning (tkt ticket 352).

Setting shell to bash is not a fix: outside Git Bash Qwen starts whatever bash is first on PATH, which is WSL's System32 bash.exe on a normal Windows PATH, and ZCode would run the same field through its own shell. Declaring the hooks inline in qwen-extension.json with command and args uses no shell, and Qwen expands ${extensionPath} there. Generate that form for Qwen only and leave the shared hooks file alone.