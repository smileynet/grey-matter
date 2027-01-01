---
id: "323"
title: "Release publisher waits for GitHub to catch up and retries failed reads"
status: done
blocked_by: []
validation_criteria:
  - "A fake GitHub whose release list, asset list or immutable flag lags no longer stops publication, and never yields a second draft"
  - "A failed read is retried a bounded number of times; a write is never repeated"
  - "tkt has synced the shared files and removed its own workaround"
tags: ["stream:tooling", "kind:bug"]
assignee: "claude"
---
## What to build

Two weaknesses in the shared publisher, found by the tkt session's audit on 2026-12-25 and confirmed by reading the code here:

1. `apply()` in scripts/release-publish.mjs inspects once after each write. If GitHub's list lags behind the write, it stops with 'success was not observed'. A resume that runs while the list still lags sees no draft and creates a second one; the next inspection then stops on 'multiple releases match the candidate tag'.
2. scripts/release-github.mjs does not retry a failed read, so one failed request stops the run, possibly after main and the tag are pushed.

Both stops are resumable, so 0.3.0 ships without this (#321). Prior art: tkt commit 8da4e59, tools/publish-reviewed.mjs (retryReads, ciReleaseApi).

## Acceptance criteria

- [x] Lagging lists and flags are waited for, with a bound.
- [x] Failed reads are retried; writes are not.
- [x] tkt uses the shared version.

## Resolution (2027-01-01)

Reads retry, the draft is created through the API so its ID is known, and the publisher waits up to three minutes for GitHub to catch up. A create whose response is lost still needs the draft confirmed by hand before a retry.

### Verification
1. ✓ A fake GitHub whose release list, asset list or immutable flag lags no longer stops publication, and never yields a second draft — "release-publish.test.mjs: lagging lists, flags and uploads are waited for, with one create, two uploads and one publish"
2. ✓ A failed read is retried a bounded number of times; a write is never repeated — "release-github.test.mjs: a read is tried at most 4 times, POST and PATCH once"
3. ✓ tkt has synced the shared files and removed its own workaround — "tkt #353 synced the files and removed its retry, draft, upload and publish overrides"
