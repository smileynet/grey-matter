# Publishing later

Needs the owner's separate go-ahead. Nothing below has been run with publishing turned on.

Set `REVIEW` to a clean checkout of this branch, `REVIEW_SHA` to its full commit, `TKT_CANDIDATE`
to a clean checkout of `ce324c97cc24c38863ffd18020fb61d11ee67728`, and `STATE_ROOT` to a folder you keep, outside both checkouts.

Before publishing:

- The smileynet/tkt repository needs a `CARGO_REGISTRY_TOKEN` secret that can publish updates to `tkt`. A missing token stops the job before it changes anything. A wrong or expired one is only noticed partway through.
- Keep the repository's immutable releases setting on, and sign in to `gh` as an owner: the dispatcher reads that setting.

Check first (read-only):

```sh
node "$REVIEW/docs/agents/releases/20261225/verify.mjs" "$REVIEW_SHA"
node "$TKT_CANDIDATE/tools/dispatch-publication.mjs" plan \
  --review-repo "$REVIEW" --review-sha "$REVIEW_SHA" \
  --index docs/agents/releases/20261225/index.json --state "$STATE_ROOT/tkt-dispatch.json"
```

Publish once, after approval: run the second command with `dispatch` in place of `plan`, and add
`--execute`. Then use `observe`, without `--execute`, to follow it.

If the response is lost, observe the saved request. Do not send it again. Do not edit the draft
release while the job runs. A green workflow is not proof: check the crate checksum, every GitHub
file and the stable branch.

To retry a stopped run, first check on GitHub that its draft release shows on the releases page.
Then follow the retry steps in `docs/releasing.md` of the candidate: use a new `--state` file, not
GitHub's Re-run button.
