---
id: "331"
title: "Leave multi-harness-sweep out of 0.3.0 and complete the changelog"
status: done
blocked_by: []
validation_criteria:
  - "No shipped file names multi-harness-sweep as an available skill"
  - "The Unreleased section covers every skill added since 0.1.0 that ships"
assignee: "claude"
---
multi-harness-sweep only points at assay, a private repository, so public users cannot use it. The owner approved leaving it out. The changelog also misses tool-surface-audit and the MCP configuration check.

## Resolution (2027-01-01)

Removed the pointer skill; assay ships its own plugin. 53 skills remain.

### Verification
1. ✓ No shipped file names multi-harness-sweep as an available skill — "grep finds the name only in retired-skills.json and closed tickets; gate verdict pre-merge: PASS (3 of 3)"
2. ✓ The Unreleased section covers every skill added since 0.1.0 that ships — "The six missing skills now have Added entries"
