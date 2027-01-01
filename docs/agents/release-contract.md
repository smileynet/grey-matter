# Coordinated release contract

Adopted in ticket 66, 2026-10-23. Release status (what is prepared, staged or
published) lives in [the plan](../plan.md) and the release carriers, not here.

Preparation, product/native verification, staging and publication tooling exist. The
grey-matter [publication command](release-publication.md) binds reviewed staging
evidence, atomic refs, immutable GitHub reconciliation and stable recovery; default
planning is read-only. Development integration constructs and fully checks the merge
before the three-ref transaction. The
[recovery research](research/publisher-recovery-contract.md) records primary sources
and tested boundaries.

## Allocation compatibility

tkt 0.6.0 is the first tkt release after 0.4.0 and carries the allocation work; the unpublished 0.5.0 was dropped on 2026-12-25. For grey-matter, this guidance remains compatible with older installations through capability detection. Verify both a legacy client and the candidate before recommending reserve mode. Record concurrent creation, interruption recovery, batch, import and offline evidence in the tkt release ticket. Keep deployed versions at their published values until the corresponding release passes verification.

## Release identity and version authority

Each repository releases independently. One product version identifies one immutable
release commit across GitHub and every supported plugin format.

| Product | Authority | Derived surfaces |
| --- | --- | --- |
| grey-matter | `.claude-plugin/plugin.json` version | `.codex-plugin/plugin.json`, `.kimi-plugin/kimi.plugin.json`, `.kiro-crew/app.json`, generated agy plugin.json, `vX.Y.Z` annotated tag, GitHub release and bundle metadata |
| tkt | Cargo.toml package.version | Cargo.lock root package version, crate/binaries, `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`, `.kimi-plugin/kimi.plugin.json`, root plugin.json, generated agy manifest, tag/release and asset metadata |

Marketplace entries use the pack manifest's version; they carry no competing version.
The shared deploy engine's internal version is a vendor-compatibility identifier,
not a product release. A tkt skills-only release still bumps tkt and builds its
normal release assets. Exact tested grey-matter/tkt pairs belong in release metadata;
Claude's `tkt@tkt` dependency remains unversioned until a separate policy change.
Codex, agy, Kimi and Qwen do not inherit that Claude dependency; their documented tkt CLI
prerequisite remains explicit. Kimi ticket workflows also require the `tkt-core` skill.

Kimi currently uses local personal-market registration, not GitHub marketplace installation.
The shared version tools include `.kimi-plugin/kimi.plugin.json`, and the artifact tools build
and verify its self-contained host archive alongside Codex, Claude, agy and Qwen. Also rebuild
`dist/kimi-plugin` and run its package and native checks. A GitHub release does not publish
or refresh a Kimi personal registration.

Before 1.0, compatible fixes and small skill/guidance corrections bump patch;
new capability, new distribution targets, substantial batches and breaking changes
bump minor. Reserve 1.0 for an explicit stability commitment. After 1.0, compatible
fixes bump patch, additions minor and breaks major. Behavior-changing instructions
count as product changes even when no binary changes. The highest applicable bump
wins; purely development-only edits may wait for the next product release.

The user approved grey-matter 0.2.0 and tkt 0.5.0 on 2026-10-23, then dropped tkt 0.5.0
for 0.6.0 on 2026-12-25 (tkt #300-302). An approved version
stays approved until published or dropped by the user; preparing it again from newer source is a new
candidate under the same version. No preparation or recovery command silently chooses or increments a version.

The [local draft mechanics](release-preparation.md) and [artifact layer](release-artifacts.md)
exist alongside publication capability. Their source and fixture evidence does not
complete approved-candidate preparation or final release validation.

## Modes and mutation boundaries

The release skill orchestrates these modes through the implemented entry points and
seeded fixtures. The table defines completion requirements; it does not certify
that an approved candidate has passed them.

| Mode | Required result | Permitted mutation |
| --- | --- | --- |
| dry-run (default) | Report scope, versions, proposed identity, gates and planned channel actions | Read-only; no repo, user-install or remote writes |
| prepare | Reviewed candidate tree/commit, notes, closed bundles, checksums and machine-readable identity | Dedicated local candidate branch/worktree and explicit output directory; no tag push, registry, release, stable or install changes |
| verify | Fresh-install/upgrade, syntax, resources, namespace, policy and exactly-once evidence for the exact candidate | Disposable homes/workspaces and local test refs only |
| publish | Publish the already verified identity through its assigned publisher | Explicit later release authorization required; current staging request does not authorize this mode |
| resume | Inspect external state and complete only missing actions for that same identity | Same authorization and publisher boundary as publish; never bump again |

Preparation starts from a fetched, clean, current source tree. It records the scope
of every open ticket in both repos; tkt permits no silently excluded open work.
Unrelated deferrals require the user's explicit decision. Resolve source/platform
blockers and retain notices. After all version and documentation edits, rerun the
full applicable gates on the candidate commit. No success from an earlier source
revision substitutes for candidate evidence.

Prepared metadata records repository, version, candidate commit, tag name, asset
names and SHA-256 values, skill counts, supported tool/platform versions and tested
compatibility. Build inputs come from that commit. Extracted packages include all
runtime resources and required legal artifacts, and exclude credentials, .git,
.tickets, scratch, target, node_modules and unrelated developer output.

## One publisher per repository

**grey-matter:** its local release tooling is the sole GitHub publisher.
**tkt:** the separate manual `.github/workflows/publish.yml` is the sole GitHub
publisher and calls `tools/publish-reviewed.mjs`. The checked cargo-dist wrapper
generates build-only `.github/workflows/release.yml`; maintain those build jobs
through the generator. Publication dispatch carries the review commit produced
after staging. Local `tools/dispatch-publication.mjs` plans, dispatches and observes
CI; it never creates a second GitHub release.
[ADR-0002](decisions/0002-reviewed-ci-staging.md) records the ordering and artifact
retention. The wrapper removes built-in GitHub publication from generated output;
cargo-dist 0.32 hooks are additive and cannot
replace its built-in publisher; [the pinned-source research](research/dist-publisher-hooks.md)
records why a workflow wrapper is necessary. Hand edits to generated output are not
the maintenance interface. Cargo/crates.io, GitHub and stable
promotion are separately observed states; none is assumed atomic with another.

The authorized publication path pushes only the intended branch and annotated tag
atomically. Unsupported atomic pushes stop with recovery instructions. It verifies
the remote tag's commit before GitHub creation and uses `--verify-tag`. The assigned
publisher creates or resumes a matching draft, uploads the complete assets, checks
their hashes, then publishes. Published tags/assets are immutable; corrected bytes
require a new version. Never delete or move a published tag, push all local tags,
or replace a published asset. Verify immutable-release protection before publication.

Resume inspects remote tag/SHA, draft/published release, asset hashes, workflow and
crate publication. Matching completed steps are left intact; missing steps resume;
conflicting identities fail. An API timeout is an unknown outcome until read back.
A failed stable promotion resumes promotion only, not publication or versioning.

## Development, stable and pinned delivery

Development uses main or an explicit checkout. Local maintenance refreshes through
one canonical deploy call, including enabled Codex and agy plugins and owned bare
roots. Legacy wrappers are alternatives, never additional deploy steps. Deployment
is a local operation and never constitutes a product release.

Stable consumers register each marketplace from its `stable` branch. That branch
is release-only, created/promoted only after verified publication, and resolves to
the exact tested release commit. It fast-forwards between releases; a divergent
stable ref stops promotion. The stable channel does not exist merely because this
contract names it. Candidate verification uses local refs/disposable remotes until
real publication is authorized. Pinned consumers select `vX.Y.Z` or the full commit
and stay there until they deliberately change the pin. Version fields do not pin
main for a new install.

A Git marketplace release needs the versioned source and channel promotion; a ZIP
alone does not update a plugin. Reload/restart running chats after refresh. Existing
Claude cached installs need a version change, while local relative marketplace
installs read checkout files. Codex same-version cache rules and automatic cadence
remain undocumented here: report actual tested behavior/version, not Claude-derived
assumptions. Test fresh and previous-release upgrades for every supported harness.

Public plugin-directory submission is optional, separately authorized work with its
own metadata/privacy requirements. GitHub publication does not submit a directory
listing, install a plugin, or publish a crate automatically.

## Verification and staging boundary

Use the [source conformance report](research/plugin-conformance.md),
[notice inventory](research/plugin-notice-inventory.md), grey-matter `gate.mjs pre-release`,
tkt mise run check:release, version/packaging/recovery fixtures and native validators.
Each candidate needs native evidence from every supported platform; unavailable
platforms remain recorded gaps. Install/upgrade tests cover every supported harness,
including project-only roots. A final audit reconciles all findings and decides
go/no-go for staging. Staging updates README, changelog, install/migration guidance
and release-note drafts, then repeats the audit on the final candidate. Its index
records both SHAs, assets/hashes, compatibility, exclusions and exact later
publish/resume commands.

Staged status proves reviewable release inputs. It is not permission to publish tags,
crates, GitHub releases, stable branches or public-directory submissions.

## Rationale and sources

The [release identity decision](decisions/0001-release-identity.md) records trade-offs.
[GitHub mechanics](research/github-release-strategy.md) and
[plugin update semantics](research/plugin-release-semantics.md) retain primary URLs,
warnings, observation dates and known gaps. Re-read the linked source sections when
implementing or changing a host contract; native behavior supplements specifications.

The [pinned staging evidence format](release-staging.md) binds each selected candidate
to a reviewed Git index revision, six gate receipts, notes and sealed local evidence.
