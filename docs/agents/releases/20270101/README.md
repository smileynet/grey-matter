# tkt 0.7.1 and grey-matter 0.3.0: staged 2027-01-01

Two checked release candidates. The owner approved publishing both once every check passed.

- tkt: `43941d85b080eaff610c0fb2acd58f006f27797f`, built by [GitHub Actions run 53193190505](https://github.com/smileynet/tkt/actions/runs/53193190505). [Notes](tkt/release-notes.md)
- grey-matter: `6b8e3676e28afd824b91f2ffbfde7f2bf48be067`. [Notes](grey-matter/release-notes.md)
- Six gate receipts for each in `gates/`, with evidence and limits

Publish tkt first. To check the tkt candidate, in a clean checkout of this branch:

```sh
npm ci --ignore-scripts
node docs/agents/releases/20270101/verify.mjs REVIEW_SHA
```
