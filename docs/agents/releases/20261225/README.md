# tkt 0.6.0: staged 2026-12-25

This folder holds one release candidate, ready for review. **Nothing here is published.**

- Candidate: `5da6c489ff66530b0721e6f5fa289ba4cc5b765a` on `codex/release-tkt-0.6.0-3c8a1a54` in smileynet/tkt
- Build: [GitHub Actions run 51850169938](https://github.com/smileynet/tkt/actions/runs/51850169938)
- [Release notes](tkt/release-notes.md), [installation](installation.md), [publishing later](publication.md)
- Six gate receipts in `gates/`, each with its evidence and limits

tkt 0.5.0 was staged on 2026-10-29 and never published. The owner dropped it, and 0.6.0 replaces it.

The index format needs both products, so it also names grey-matter 0.2.0. That entry is a
reference without gates. The publication reader refuses it.

## Check it

In a separate clean checkout of the review commit, with `gh` signed in (2.105 works; 2.89 is too old):

```sh
npm ci --ignore-scripts
node docs/agents/releases/20261225/verify.mjs REVIEW_SHA
```

This publishes nothing. It checks every file here, the evidence, and the files GitHub built.
GitHub deletes those files after a while; if they expire, the candidate must be staged again.
