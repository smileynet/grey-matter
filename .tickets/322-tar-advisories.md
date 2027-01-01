---
id: "322"
title: "Move the packaging scripts to a tar release without the open advisories"
status: done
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

- [x] npm audit is clean at high severity.
- [x] Release artifact and integration tests pass.

## Resolution (2027-01-01)

tar 8.2.4 in grey-matter and tkt (#353).

### Verification
1. ✓ npm audit reports no high severity finding for the locked dependencies — "npm audit: found 0 vulnerabilities with tar 8.2.4"
2. ✓ Release artifact and integration tests pass with the new version, and rebuilt archives are reproducible — "release-artifacts and release-ci-artifacts tests pass with 8.2.4 (96 tests, 94 pass, 0 fail, 2 skipped), including the reproducible-archive check"
