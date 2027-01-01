# MCP Engineering and Hardening

Agent-facing pointer connecting `grey-matter`'s tool-surface decisions, build/hardening skill, cross-OS gotchas, and human-facing visual field guide.

## Where each question lives

- **Should this be a CLI or an MCP server?** Read [tool-surface-design.md](./tool-surface-design.md) or invoke `tool-surface-audit`.
- **How do I build or harden an MCP server, OAuth 2.1 bridge, or paid HTTP/API client?** Invoke [`mcp-build-and-harden`](../../skills/engineering/mcp-build-and-harden/SKILL.md). Detailed checklists live beside the skill so installed plugins stay self-contained:
  - [OAuth 2.1 & MCP transport checklist](../../skills/engineering/mcp-build-and-harden/references/oauth-and-transport-checklist.md)
  - [Client hygiene, SSRF, billing safety & Windows traps](../../skills/engineering/mcp-build-and-harden/references/client-hygiene-and-windows.md)
  - [Offline security regression test matrix](../../skills/engineering/mcp-build-and-harden/references/security-test-matrix.md)
- **Human-facing visual field guide (blog-style, dark-mode neon):** [mcp-build-and-harden-guide.html](../mcp-build-and-harden-guide.html)
- **Windows shell/ACL traps:** [windows-powershell-gotchas.md](./windows-powershell-gotchas.md)

## Non-negotiable reminders

- Prefer `tool-surface-audit` before creating any new MCP server; default stateless read-only wrappers to plain JSON CLIs.
- Never ship automated tests that make live paid or mutating API calls.
- Run a two-axis (Standards/Security + Spec) review before closing changes to OAuth, token storage, redirect handling, or billing/retry guards.
