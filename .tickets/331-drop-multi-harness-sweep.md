---
id: "331"
title: "Leave multi-harness-sweep out of 0.3.0 and complete the changelog"
status: in_progress
blocked_by: []
validation_criteria:
  - "No shipped file names multi-harness-sweep as an available skill"
  - "The Unreleased section covers every skill added since 0.1.0 that ships"
assignee: "claude"
---
multi-harness-sweep only points at assay, a private repository, so public users cannot use it. The owner approved leaving it out. The changelog also misses tool-surface-audit and the MCP configuration check.