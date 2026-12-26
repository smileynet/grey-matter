# tkt 0.6.0: staged 2026-12-25

This folder holds one release candidate, ready for review. **Nothing here is published.**

- Candidate: `ce324c97cc24c38863ffd18020fb61d11ee67728` on `codex/release-tkt-0.6.0-8da4e593` in smileynet/tkt
- Build: [GitHub Actions run 51879820682](https://github.com/smileynet/tkt/actions/runs/51879820682)
- [Release notes](tkt/release-notes.md), [installation](installation.md), [publishing later](publication.md)
- Six gate receipts in `gates/`, each with its evidence and limits

This replaces the branch `codex/stage-tkt-060-20261225` (candidate `5da6c48`), whose publishing
job would have stopped partway. The program is unchanged since then.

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
