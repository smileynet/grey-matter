# Publishing later

Needs the owner's separate go-ahead. Nothing below has been run with publishing turned on.

Set `REVIEW` to a clean checkout of this branch, `REVIEW_SHA` to its full commit, `TKT_CANDIDATE`
to a clean checkout of `5da6c489ff66530b0721e6f5fa289ba4cc5b765a`, and `STATE_ROOT` to a folder you keep, outside both checkouts.

Check first (read-only):

```sh
node "$REVIEW/docs/agents/releases/20261225/verify.mjs" "$REVIEW_SHA"
node "$TKT_CANDIDATE/tools/dispatch-publication.mjs" plan \
  --review-repo "$REVIEW" --review-sha "$REVIEW_SHA" \
  --index docs/agents/releases/20261225/index.json --state "$STATE_ROOT/tkt-dispatch.json"
```

Publish once, after approval: run the second command with `dispatch` in place of `plan`, and add
`--execute`. Then use `observe`, without `--execute`, to follow it.

If the response is lost, observe the saved request. Do not send it again. A green workflow is not
proof: check the crate checksum, every GitHub file and the stable branch.
