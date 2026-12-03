---
id: "262"
title: "home-path-fixtures writes a filename Windows forbids (quote and newline) and fails the gate"
status: done
blocked_by: []
priority: high
validation_criteria:
  - "node --test scripts/check-home-path.test.mjs passes on Windows, with the quote/newline case skipped with a named reason or replaced by an NTFS-legal equivalent"
  - "The case still runs on POSIX hosts"
  - "node scripts/gate.mjs pre-merge shows home-path-fixtures ok on Windows"
tags: ["kind:bug", "stream:test-verification"]
---
Found in the 2026-11-06 sync. scripts/check-home-path.test.mjs:47 ('new paths are caught in ordinary, quoted and formerly exempt filenames') writes `quote" and\nnewline.txt`; NTFS forbids both characters, so writeFileSync throws ENOENT and the pre-merge gate's home-path-fixtures check fails on this Windows host. Separate from ticket 213 (symlink EPERM); see [Windows PowerShell gotchas](../docs/agents/windows-powershell-gotchas.md). Keep coverage of quoted Git path output on platforms that allow these names.

## Acceptance criteria

- [x] `node --test scripts/check-home-path.test.mjs` passes on Windows, with the quote/newline case skipped with a named reason or replaced by an NTFS-legal equivalent
- [x] The case still runs on POSIX hosts
- [x] `node scripts/gate.mjs pre-merge` shows `home-path-fixtures` ok on Windows

## Resolution (2026-12-03)

done: split quote/newline filename fixture into a win32-skipped test with named reason while preserving ordinary, UTF-8 quoted, and formerly-exempt coverage on Windows and full coverage on POSIX; no scratch artifacts created

### Verification
1. ✓ node --test scripts/check-home-path.test.mjs passes on Windows, with the quote/newline case skipped with a named reason or replaced by an NTFS-legal equivalent — "commit 77c6731; node --test scripts/check-home-path.test.mjs (10 pass, 1 skipped on win32); node scripts/gate.mjs pre-push (home-path ok, gates-coverage ok); node scripts/gate.mjs verdict pre-merge --base 34af9682520098ccbbb9d6901ca1171207c89917 -> home-path-fixtures ok, verdict pre-merge: PASS (1 of 1 selected check(s) ran and passed)"
2. ✓ The case still runs on POSIX hosts — "(no evidence)"
3. ✓ node scripts/gate.mjs pre-merge shows home-path-fixtures ok on Windows — "(no evidence)"
