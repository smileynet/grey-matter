---
id: "329"
title: "Qwen hooks run on Windows without Git Bash"
status: done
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

## Resolution (2027-01-01)

4d9f009 declares Qwen hooks inline as command plus args (deploy.mjs 1.17.0) and makes the native release check require a successful session-start hook. Claude Code and ZCode keep the unchanged shared hooks file.

### Verification
1. ✓ The built Qwen extension's hooks run with the normal Windows PATH and under Git Bash, with and without a space in the install path — "Windows, Qwen Code 0.32.0, loopback model: the session-start notice reached the model in 4 of 4 cases (normal Windows PATH and Git Bash, install path with and without a space)"
2. ✓ A build fails when a hook command cannot be expressed without a shell — "deploy.test.mjs: a hook command of 'bash run.sh' fails the build with 'qwen hook command must be node'"
3. ✓ The native Qwen release check fails when a session-start hook does not succeed — "release-native.test.mjs 'hook failed' and 'hook never ran' are both rejected; the real archives of both packs report sessionStartHook success"
4. ✓ The applicable gates and tests pass — "At 4d9f009: pre-push PASS 4 of 4, pre-merge PASS 1 of 1; deploy 74 passed and 2 Windows skips, deploy-validation 5, deploy-policy 8, release-artifacts 33, release-native 22, release-verify 41, 0 failed"
