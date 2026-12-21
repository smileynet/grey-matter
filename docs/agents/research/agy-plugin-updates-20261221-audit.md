# Research audit: `agy-plugin-updates-20261221.md`

- **Audited file:** [agy-plugin-updates-20261221.md](./agy-plugin-updates-20261221.md) (commit `214c43b`)
- **Audit date:** `2026-12-21`
- **Auditor:** Independent fresh-context subagent (did not author the findings file)
- **Overall verdict:** **PASS — Trust score: 94% (`15` supported, `1` weak, `0` unsupported out of `16` verified claims)**
- **One-line summary:** Strongly grounded in primary first-party docs, local `agy 1.6.1` output, Microsoft Learn, and live source code, with one overstated claim heading (Claim 2), one missed changelog date (`v2.40.0`), one Option A citation misattribution (`build-plugins.md` vs built-in `plugins.md`), and one un-reproduced destructive-CLI gotcha under audit safety rules.

> **Audit safety:** All external content was treated strictly as untrusted data. No mutating `agy plugin` subcommand (`install`, `uninstall`, `enable`, `disable`, `import`, or `uninstall --help`) was executed, and no host/plugin config or target source file was modified.

---

## Per-claim verdicts (16 numbered findings)

| # | Claim summary | Source tier | Currency | Verdict | Audit notes |
| --- | --- | --- | --- | --- | --- |
| 1 | No `agy plugin update`; `plugins.md` documents 7 subcommands | Primary (`antigravity.google/docs/plugins.md`) | Current (accessed `2026-12-21`) | **supported** | Both verbatim quotes matched live page; subcommands in doc are `disable`, `enable`, `import`, `install`, `list`, `uninstall`, `validate` (no `update`). |
| 2 | Version bumps required for updates; "`plugins.json` supports cross-drive Windows installs as of App `v2.36.0`" | Primary (`build-plugins.md`, `changelog.md` App `v2.36.0`) | Current (`v2.36.0`, `2026-11-27`) | **weak** | Both verbatim quotes match (`changelog.md:396`, heading `L360`, date `L362`). However, the `v2.36.0` note only says *"installed plugins were not found when the active project lived on a different drive than your `.gemini` directory"* — it does **not** mention `plugins.json` or cross-drive `plugins.json` entries. |
| 3 | Rules/skills reread before each turn; App refreshes lists; CLI `/skills reload` | Primary (`customization-discovery.md`) | Current | **supported** | All 3 verbatim snippets matched live page exactly. |
| 4 | `~`, `~/`, `~\` on Windows, one-level scan, no drive-letter syntax documented | Primary (`customization-discovery.md`) | Current | **supported** | Both verbatim snippets matched live page; regex scan confirmed zero `[A-Za-z]:[/\\]` mentions. |
| 5 | App `v2.42.0` (`2026-12-17`) watcher-lock fix + `v2.30.0`, `v2.21.1`, `v2.40.0`, `v2.32.0` | Primary (`changelog.md` App section) | Current (`v2.42.0` is latest hub) | **supported** | All 5 verbatim snippets matched (`L54`, `L845`, `L1252`, `L188`, `L679`). Minor omission: `v2.40.0`'s date is listed as "not extracted", but `changelog.md:175` gives `December 11, 2026`. |
| 6 | CLI `v1.3.1` (`2026-10-07`) stops plugin MCP servers on Windows replace/delete | Primary (`changelog.md:3863` + local `agy changelog`) | Current (matches `1.3.1`) | **supported** | Verbatim snippet matches live `changelog.md` (heading `L3847`, date `L3849`) and local `agy changelog`. |
| 7 | CLI `v1.5.28` (`2026-12-10`) & `v1.5.30` (`2026-12-12`) `plugins.json` cleanup & `~` fixes | Primary (`changelog.md:2354,2225` + local `agy changelog`) | Current | **supported** | Both verbatim snippets match live `changelog.md` and local `agy changelog` exactly. |
| 8 | CLI `1.5.32` watcher-pause fix & `1.6.1` junction/symlink-confinement notes | Primary (local `agy changelog`, `agy 1.6.1`) | Current (ahead of web `v1.5.30`) | **supported** | All 3 verbatim snippets match local `agy changelog` word-for-word; live `releases.json` and `changelog.md` stop at `v1.5.30` (`2026-12-12`). |
| 9 | `agy plugin --help` surface lacks `update`; `uninstall --help` gotcha | Primary (local `agy --version`, `agy plugin --help`, `agy --help`) | Current (`agy 1.6.1`) | **supported** | `agy --version` = `1.6.1`, `agy plugin --help` matches verbatim, and `agy --help` includes `update` and `server`. Runtime gotcha (`uninstall --help` / `install --help`) was **not re-run** per audit safety rules (consistent with `--help` listing no subcommand help except `validate --help`). |
| 10 | Local `json_configs.md` defines absolute paths as starting with `/` | Primary (`~/.gemini/antigravity/builtin/skills/agy-customizations/docs/json_configs.md`) | Current (`agy 1.6.1`) | **supported** | Verbatim match at lines `102–108` (intro line `100`, heading line `98`). |
| 11 | Enable/disable state in `config.json`, survives reinstall, live toggle, no hand-edit | Primary (local `plugins.md:108–109`, `plugin/SKILL.md:32,175–176,186–189,362–367`) | Current (`agy 1.6.1`) | **supported** | All 5 verbatim snippets match installed files within the cited line ranges. |
| 12 | Native plugins do not run extension staging for `hooks/hooks.json` | Primary (local `plugins.md:62–70`) | Current (`agy 1.6.1`) | **supported** | Verbatim match (note block starts at line `61`). See Option A citation note below. |
| 13 | Windows delete and rename require `DELETE` access (`FILE_SHARE_DELETE`) | Primary (Microsoft Learn `CreateFileW`) | Current | **supported** | Verbatim snippets match live page (including `FILE_SHARE_DELETE` `0x00000004`, rename note, and `FILE_FLAG_BACKUP_SEMANTICS`). |
| 14 | `ReadDirectoryChangesW` monitors within a dir via `FILE_LIST_DIRECTORY` + `FILE_FLAG_BACKUP_SEMANTICS` | Primary (Microsoft Learn `ReadDirectoryChangesW`) | Current | **supported** | All 3 verbatim snippets match live page exactly. |
| 15 | `MoveFileExW` cannot atomically replace an existing dir; same-drive rule | Primary (Microsoft Learn `MoveFileExW`) | Current | **supported** | All 3 verbatim snippets match live page exactly. |
| 16 | VS Code uses `.obsolete`, `.vsctmp`, rename-before-delete, 2-min retry on `EACCES`/`EPERM`/`EBUSY` | Primary (`microsoft/vscode` `main` raw source) | Floating `main` (verified `2026-12-21`) | **supported** | All 4 snippets and line numbers match (`extensionManagementService.ts:70,557,676–685,813–819,859–864`; `pfs.ts:546,587–588`). Recommend pinning a commit SHA for long-term durability. |

---

## Spot-check: version skew, prior-art table, `deploy.mjs`, links & hygiene

- **Version skew table:** All 5 rows verified — `agy --version` (`1.6.1`), local `agy changelog` (`1.6.1`, `1.6.0`, `1.5.32`, `1.5.31`, `1.5.30` — exactly 4 releases ahead of web), `releases.json` (`latest.cli` = `1.5.30` / `2026-12-12`, `latest.hub` = `2.42.0` / `2026-12-17`), `changelog.md` (stops at `v1.5.30` / `v2.42.0`), and `cli/reference.md` (mentions `v1.6.1+` in custom color theme row).
- **Prior-art comparison table:** Every row spot-checked against its cited local doc and matched — [agy-plugin-conformance.md](./agy-plugin-conformance.md), [claude-local-refresh.md](./claude-local-refresh.md), [zcode-plugin-compat-20261108.md](./zcode-plugin-compat-20261108.md), [dsh-plugin-compat-20261125.md](./dsh-plugin-compat-20261125.md), [qwen-code-plugin-compat-20261125.md](./qwen-code-plugin-compat-20261125.md), and `tkt` repo `docs/evidence/kimi-plugin-live-update.md`.
- **`scripts/deploy.mjs` (`1.13.4`) citations:** All line numbers (`refreshCodex` `266–291`, `refreshZcode` `354–400`, `refreshDsh` `421–425`, `refreshQwen` `453–458`, `agyDeploy` `849–921`, `kirocrewDeploy` `986–1026`, `kirocrewRefusal` `1045–1054`) match committed `HEAD` (`b1d0f94`) exactly. Note: active in-progress work for ticket `316` is currently modifying `scripts/deploy.mjs` in the working tree (adding `isAgyLockError`/`agyLockHandoff`, shifting `agyDeploy` to `861–945` and `kirocrewRefusal` to `1069–1078`).
- **Relative markdown links from `docs/agents/research/`:** All 5 links resolve (`./agy-plugin-conformance.md`, `./claude-local-refresh.md`, `./dsh-plugin-compat-20261125.md`, `./qwen-code-plugin-compat-20261125.md`, `./zcode-plugin-compat-20261108.md`).
- **Machine-specific path hygiene:** Clean — zero occurrences of host home paths or account usernames in `agy-plugin-updates-20261221.md`.

---

## Findings list for the producer

1. **[Weak] Claim 2 heading overstates App `v2.36.0` scope** (`agy-plugin-updates-20261221.md:39`)
   - *What's wrong:* Says "`plugins.json` supports cross-drive Windows installs as of App `v2.36.0`", but the cited changelog entry describes installed plugins not being found when the active project lives on a different drive than `.gemini` — it does not verify `plugins.json` drive-letter parsing.
   - *Fix:* Reword Claim 2 to match the snippet (e.g., "cross-drive active-project lookup for installed plugins was fixed in App `v2.36.0`") and keep `plugins.json` cross-drive path acceptance strictly in Couldn't Verify #1.
2. **[Minor] Missing `v2.40.0` release date** (`agy-plugin-updates-20261221.md:64,213–214`)
   - *What's wrong:* Marks App `v2.40.0` as `date not extracted` and lists it as Couldn't Verify #6.
   - *Fix:* Fill in `December 11, 2026` (verified at `changelog.md:175`) and remove Couldn't Verify #6.
3. **[Minor] Misattributed `hooks.json` citation in Option A** (`agy-plugin-updates-20261221.md:189`)
   - *What's wrong:* Attributes *"requires `hooks.json` at plugin root"* to `build-plugins.md`, whereas the strict non-staging rule quoted in Claim 12 is from built-in `plugins.md:62–70` (`build-plugins.md` documents `<plugin-root>/hooks.json` and warns `hooks/hooks.json` is not loaded from native plugins).
   - *Fix:* Cite built-in `plugins.md` (Claim 12) or say `plugins.md` & `build-plugins.md`.
4. **[Minor] Floating `main` URLs in Claim 16** (`agy-plugin-updates-20261221.md:151–152`)
   - *What's wrong:* Raw GitHub URLs point at mutable `main`; line numbers match today but will drift.
   - *Fix:* Optionally pin to a specific commit SHA from `microsoft/vscode`.
5. **[Note] Claim 9 `uninstall --help` runtime gotcha not re-executed** (`agy-plugin-updates-20261221.md:101`)
   - *What's wrong:* Not wrong — intentionally skipped during audit to avoid running a mutating `agy plugin` command.
   - *Fix:* No change needed; leave the warning prominent.
6. **[Minor] Line-number drift after ticket `316` lands** (`agy-plugin-updates-20261221.md:179–181`)
   - *What's wrong:* Line numbers are accurate at `HEAD` (`b1d0f94`), before ticket `316` lands `agyLockHandoff`.
   - *Fix:* Optionally add a post-316 note or reference the commit SHA once `316` closes.
