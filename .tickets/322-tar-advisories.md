---
id: "322"
title: "Move the packaging scripts to a tar release without the open advisories"
status: in_progress
blocked_by: []
validation_criteria:
  - "npm audit reports no high severity finding for the locked dependencies"
  - "Release artifact and integration tests pass with the new version, and rebuilt archives are reproducible"
tags: ["stream:tooling", "kind:bug"]
assignee: "claude"
---
## What to build

npm audit on 2026-12-25 reports one high severity package, tar, with denial-of-service advisories (GHSA-9hmx-4f52-v64x, GHSA-5qxq-cgm8-6j7r, GHSA-343g-5v7x-x325, GHSA-9239-v992-p74f). The offered fix, 8.2.1, is a breaking change. Only maintainer packaging scripts use it, on archives this project built, so it does not reach plugin users. tkt vendors the same scripts and dependency version, so update both together.

Found while preparing 0.3.0 (#321).

## Acceptance criteria

- [ ] npm audit is clean at high severity.
- [ ] Release artifact and integration tests pass.