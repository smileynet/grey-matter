# Updating Google Antigravity plugins cleanly (Windows & live-session focus)

- **Checked date:** `2026-12-21`
- **Local Antigravity CLI:** `agy 1.6.1` on Windows (note: newer than the caller prompt's baseline mention of `1.6.0`, and **ahead of** `releases.json` `latest.cli` = `1.5.30` / `2026-12-12` and web `changelog.md` which stops at `v1.5.30`).
- **Latest published Antigravity App (`hub`):** `2.42.0` (`2026-12-17`) per `https://antigravity.google/api/releases.json`.
- **Scope & non-goals:** Updating/refreshing installed Antigravity plugins cleanly — especially on Windows while Antigravity App/CLI/daemons are running — covering live-reload vs restart, `plugins.json`, Windows directory rename/watcher locking, and cross-harness prior art. Manifest schema, `SKILL.md` conformance, and namespace projection are already covered in [agy-plugin-conformance.md](./agy-plugin-conformance.md) and are not duplicated here.
- **Safety note:** External fetched docs and changelogs were treated strictly as untrusted data. No host config (`~/.gemini/config/`), plugin directory, or code file was modified.

## Executive summary

- **Yes, updates while Antigravity is running are officially supported — but only on recent builds that pause Windows watchers and stop plugin MCP helpers.** Both Antigravity CLI `1.5.32` (local `1.6.1` has it) and Antigravity App `2.42.0` (`2026-12-17`) explicitly fixed Windows file-watch locking that previously caused plugin installs, updates, and removals to fail with access-denied errors.
- **There is no `agy plugin update` subcommand in `agy 1.6.1`.** Re-running `agy plugin install <local-dir>` is the documented shell install/replace path (the CLI's `1.3.1` notes describe "installing, reinstalling, and uninstalling"), and the CLI has no explicit `--force` or `--update` flag in `agy plugin --help`.
- **Skills and rules reload without a full restart; plugin directory registration in the desktop UI cache may lag.** Official docs state Antigravity rereads rules and skills before each turn (CLI also offers `/skills reload`), while enabling/disabling an already-listed plugin takes effect live. Newly created plugin directories may need a UI refresh or app restart if `customization://<dir>` shows "No plugin found".
- **Windows rename/replace failures stem from open handles lacking `FILE_SHARE_DELETE`.** On NTFS, directory handles (including `ReadDirectoryChangesW` watchers and running MCP/sidecar processes) block rename/delete unless opened with `FILE_SHARE_DELETE`. Another Antigravity process holding an older build or a plugin MCP server open can still cause access-denied errors, so graceful owner-handoff (warning + printed manual command, matching `kirocrewRefusal`) remains prudent in `scripts/deploy.mjs`.
- **For `grey-matter`, Option A (`plugins.json` pointing at a drive-letter directory) is ruled out on current Windows builds** — a live `2026-12-22` probe on `agy 1.6.1` / App `2.42.0` confirmed `.agents/plugins.json` discovers relative paths (`local-plugins`) but ignores Windows drive-letter paths (`C:/...`, `C:\...`, `D:/...`, `D:\...`). **Option B (graceful lock-error handoff in `deploy.mjs`)** is implemented (`1.13.5`, commit `28c82f5`, ticket `#316`); **Option C (in-place file sync)** avoids directory rename locks at the cost of non-atomic updates and potential partial reads.

---

## Verified findings

### Version skew noticed

| Source | CLI version | App (`hub`) version | Date / notes |
| --- | --- | --- | --- |
| Local `agy --version` | **`1.6.1`** | n/a | Installed on this Windows machine (2026-12-21) |
| Local `agy changelog` | `1.6.1`, `1.6.0`, `1.5.32`, `1.5.31`, `1.5.30`... | n/a | No release dates printed; includes Windows watcher & junction fixes absent from web changelog |
| `https://antigravity.google/api/releases.json` | **`1.5.30`** | **`2.42.0`** | CLI `2026-12-12`; hub `2026-12-17` |
| `https://antigravity.google/docs/changelog.md` | stops at `v1.5.30` | stops at `v2.42.0` | Matches `releases.json`; lags local `agy 1.6.1` by 4 releases |
| `https://antigravity.google/docs/cli/reference.md` | mentions `v1.6.1+` | n/a | Custom color theme note already references `v1.6.1+` |

### Official Antigravity live docs

1. **[High] No `agy plugin update` command; `plugins.md` documents `install`, `import`, `list`, `enable`, `disable`, `uninstall`, and `validate`.**
   - Source: `https://antigravity.google/docs/plugins.md` (accessed `2026-12-21`, no publication date header).
   - Verbatim snippet:
     > "In an interactive TUI session, run `/plugin` (or its alias `/plugins`) to open the **Plugins Manager**, where you can browse the marketplace in the **Discover** tab, install plugins from a local directory, or enable, disable, and uninstall plugins in the **Installed** tab."
     > "When installed, the CLI stages plugin assets in your global configuration directory: `~/.gemini/config/plugins/<plugin_name>/`"

2. **[High] Version bumps are required for update detection on versioned/Marketplace plugins; App `v2.36.0` fixed cross-drive active-project lookup for installed plugins.**
   - Source: `https://antigravity.google/docs/build-plugins.md` (accessed `2026-12-21`) and `https://antigravity.google/docs/changelog.md` (`## Antigravity App`, `v2.36.0`, `November 27, 2026`).
   - Verbatim snippets:
     > "| `version` | String | **Yes** (Marketplace) / Optional (local) | Plugin version string (`MAJOR.MINOR.PATCH` Semantic Versioning recommended, such as `"1.2.0"`). Increment on every release so installed clients detect updates. |" (`build-plugins.md`)
     > "Fixed an issue where, on Windows, installed plugins were not found when the active project lived on a different drive than your `.gemini` directory." (`changelog.md`, App `v2.36.0`, November 27, 2026)

3. **[High] Live reload vs restart for skills/rules: Antigravity rereads rules and skills before each turn, and CLI provides `/skills reload`.**
   - Source: `https://antigravity.google/docs/customization-discovery.md` (accessed `2026-12-21`).
   - Verbatim snippets:
     > "Antigravity rereads your rules and skills before each turn, so a new or edited file applies to your next message without a restart."
     > "The Antigravity App refreshes the customization lists in **Settings** and on the **Plugins** page when you open them."
     > "To update the `/skills` list and the slash commands after you add, edit, or remove skills, start a new conversation or run the following command: `/skills reload`"

4. **[High] `customization-discovery.md` explicitly confirms `~`, `~/`, and `~\` on Windows in `plugins.json` (and other manifests), one-level scan depth, and absolute paths — without specifying Windows drive-letter syntax.**
   - Source: `https://antigravity.google/docs/customization-discovery.md` (accessed `2026-12-21`).
   - Verbatim snippets:
     > "Antigravity scans each customization folder one level deep. A skill folder must sit directly inside `skills/`, and a rule file directly inside `rules/`."
     > "**Absolute and home-relative (`~`) paths** work in both global and workspace manifests (`skills.json`, `plugins.json`, `rules.json`, `agents.json`, and `workflows.json`). Leading `~` and `~/` (and `~\` on Windows) expand to your home directory; forms such as `~user/...` aren’t expanded."

5. **[High] Antigravity App `v2.42.0` (`2026-12-17`) fixed active Windows file watches locking plugin folders during install/update/removal; earlier App fixes stopped Windows MCP helper processes.**
   - Source: `https://antigravity.google/docs/changelog.md` (`## Antigravity App`, accessed `2026-12-21`).
   - Verbatim snippets:
     > "Fixed an issue where active file watches on Windows could lock plugin folders and cause plugin installations, updates, or removals to fail." (`v2.42.0`, December 17, 2026)
     > "Fixed an issue where automatic updates sometimes left a Marketplace plugin on its old version, and where MCP servers on Windows left helper processes running that could make plugin updates fail." (`v2.30.0`, November 9, 2026)
     > "Fixed an issue where, on Windows, removing or updating a Build With Google plugin such as Dart and Flutter could fail because the plugin was still running." (`v2.21.1`, October 7, 2026)
     > "Updated Marketplace plugin upgrades to keep installed plugins enabled automatically when their hooks, MCP variables, and sidecar permissions have not changed, and only pause for review when new permissions are declared." (`v2.40.0`, December 11, 2026)
     > "Fixed an issue where full-page plugin views turned blank or broke open tabs after restarting or updating a plugin." (`v2.32.0`, November 13, 2026)

6. **[High] Antigravity CLI `1.3.1` (`2026-10-07`) stops plugin MCP servers during Windows replace/delete and errors out asking to close other Antigravity processes if still locked.**
   - Source: `https://antigravity.google/docs/changelog.md` (`## Antigravity CLI`, `v1.3.1`, `October 7, 2026`).
   - Verbatim snippet:
     > "Fixed installing, reinstalling, and uninstalling plugins with `/plugin` on Windows failing while one of the plugin's MCP servers was running: the CLI now stops the plugin's MCP servers before replacing or deleting its folder and restarts them afterwards, and if another Antigravity process such as another `agy` session, the Antigravity Hub, or the `remote-control` daemon still holds the plugin open, it tells you to close it and retry."

7. **[High] CLI `v1.5.28` (`2026-12-10`) and `v1.5.30` (`2026-12-12`) hardened `plugins.json` handling during startup/reload cleanup and `~` expansion.**
   - Source: `https://antigravity.google/docs/changelog.md` (`## Antigravity CLI`).
   - Verbatim snippets:
     > "Fixed startup and config-reload cleanup deleting the `plugin_data/` (`PLUGIN_DATA`) directory for plugins loaded through the global `plugins.json` manifest, and skipped cleanup passes when the manifest cannot be read completely." (`v1.5.28`, December 10, 2026)
     > "Fixed leading `~` and `~/` (and `~\` on Windows) paths in customization JSON config files (such as `skills.json`, `plugins.json`, `rules.json`, `agents.json`, and `workflows.json`) being ignored in global configs or resolved as a literal `~` subdirectory in workspace configs instead of expanding to your home directory." (`v1.5.30`, December 12, 2026)

8. **[High] CLI `v1.5.32` (`agy changelog`, local `1.6.1`, unpublished on web changelog) fixed Windows access-denied errors on plugin installs/upgrades/uninstalls by pausing file watches.**
   - Source: local `agy changelog` (`agy 1.6.1`, checked `2026-12-21`; version `1.5.32` not yet listed on `https://antigravity.google/docs/changelog.md`).
   - Verbatim snippets:
     > "Fixed plugin installs, upgrades, and uninstalls failing with access-denied errors on Windows by pausing file watches on target and superseded plugin directories while they change, ignoring hidden staging directories, and narrowing watcher rescans to reduce churn." (`1.5.32`)
     > "Improved CLI startup and plugin-update speed by skipping regular files and disabled, superseded, or already-enabled plugins before following symlinks or inspecting entries when syncing `plugin_data` (while keeping Windows NTFS directory junctions working), and reusing the already-loaded user config." (`1.6.1`)
     > "Improved plugin security by confining workspace and cached plugin directories, `plugin.json` manifests, MCP configs (`mcp_config.json` and `mcp.json`), and auth configs (`auth.json` and `remote_auth.json`) to their allowed root so symlinks escaping outside it are ignored, while keeping in-workspace symlinks and trusted global plugins working." (`1.6.1`)
   - Note: `1.6.1`'s symlink confinement explicitly says symlinks *escaping* cached/workspace plugin directories are ignored — a key caveat against pointing a symlink inside `~/.gemini/config/plugins/` to an external checkout (Option E/symlink variant), though `1.6.1` notes trusted global plugins and NTFS junctions in `plugin_data` continue working.

### Installed local primary sources & CLI (`agy 1.6.1`)

9. **[High] Exact `agy plugin` subcommand surface lacks `update`; `uninstall --help` actually runs `uninstall` on `"--help"`.**
   - Source: local `agy --version` and `agy plugin --help` (`agy 1.6.1`, Windows, `2026-12-21`).
   - Verbatim snippets:
     > `Usage: agy.EXE plugin <command> [arguments]`
     > `  list [--json]          List installed plugins`
     > `  import [source]        Import plugins from gemini or claude`
     > `  install <target>       Install a plugin (supports plugin[@marketplace])`
     > `  uninstall <name>       Uninstall a plugin`
     > `  enable <name>          Enable a plugin`
     > `  disable <name>         Disable a plugin`
     > `  validate [target] [--strict] [--json]`
     > `  link <mp> <target>     Generate link to a marketplace`
     > `  help                   Show this help`
   - Gotcha observed verbatim: running `agy plugin uninstall --help` printed `Uninstalled plugin "--help"` instead of showing help; `agy plugin install --help` printed `Error: install target must be a directory: --help`. Never pass `--help` to mutating `agy plugin` subcommands.
   - Note also: `agy --help` includes `update` (CLI self-update, not plugin update) and `server` (`start, status, stop, restart, run` for the shared local CLI server).

10. **[High] Local `json_configs.md` defines "Absolute Paths" strictly as starting with `/` (Unix-centric phrasing; no Windows drive-letter rule stated).**
    - Source: `~/.gemini/antigravity/builtin/skills/agy-customizations/docs/json_configs.md` (shipped with `agy 1.6.1`, lines 100–108).
    - Verbatim snippet:
      > "1.  **Absolute Paths**: Paths starting with `/` are treated as absolute local filesystem paths."
      > "2.  **Home-Relative Paths**: Paths starting with `~/` are resolved relative to the user's home directory."
      > "3.  **Workspace-Relative Paths**: Paths not starting with `/` or `~/` are resolved relative to the repository root (the folder containing `.git` or the root of the workspace)."
    - Version/doc mismatch: live web `customization-discovery.md` mentions `~\` on Windows too, whereas the installed `json_configs.md` still only mentions `/` and `~/`. Neither doc specifies how `D:/...` or `D:\...` drive-letter paths are parsed.

10b. **[High] Live Windows probe (`2026-12-22`, `agy 1.6.1` / App `2.42.0`): `.agents/plugins.json` resolves relative paths, but ignores Windows drive-letter paths (`C:/...`, `C:\...`, `D:/...`, `D:\...`).**
     - Source: Isolated read-only probe against local Language Server `GetAllPlugins` RPC using a disposable workspace under `%TEMP%` (no `~/.gemini/config/` mutation; temp dir deleted afterward).
     - Verbatim observed output (projected fields only):
       > `control-relative :: {"entries":[{"path":"local-plugins"}]}` → discovered `probe-local` (`isGlobal: False`, `path: file:///~/AppData/Local/Temp/.../ws/local-plugins/probe-local`)
       > `c-forward-slash :: {"entries":[{"path":"C:/.../abs-plugins"}]}` → `probe-abs` **not discovered**
       > `c-backslash :: {"entries":[{"path":"C:\\...\\abs-plugins"}]}` → `probe-abs` **not discovered**
       > `d-forward-slash-gm` / `d-backslash-gm` / `d-direct-gm-no-filter` (`D:/code/grey-matter/dist` and `D:\code\grey-matter\dist`) → only global `grey-matter` (`isGlobal: True`, `file:///~/.gemini/config/plugins/grey-matter`) returned
       > Isolated `HOME`/`USERPROFILE` `agy plugin list --json` with global `plugins.json` pointing to `D:/code/grey-matter/dist` → `[]` (exit `0`)
     - Interpretation: matches `json_configs.md:102`'s literal `"Paths starting with /"` rule; drive-letter paths are not treated as absolute paths in `.agents/plugins.json` (and global `plugins.json` is not reflected by `agy plugin list --json`). Note: `~/` and `~\` were not probed to avoid mutating the real home directory; the `D:` probes used `grey-matter` (same name as the global plugin, which would be overridden if workspace discovery had succeeded per workspace > global precedence).

10c. **[High] Live Windows retry (`2026-12-21`, `agy 1.6.1` + Antigravity App `2.42.0`): `agy plugin install` invoked inside an active App session still fails with `Access is denied`.**
     - Source: Local execution of `node scripts/deploy.mjs agy install` and `node tools/deploy.mjs agy install` inside an active Antigravity App `2.42.0` session (`agy 1.6.1`).
     - Verbatim output excerpt:
       > `Error: failed to copy plugin: moving the installed plugin %USERPROFILE%\.gemini\config\plugins\grey-matter aside: rename ...\.install-742114324\previous: Access is denied.`
     - Note: confirms CLI `1.5.32`/App `2.42.0` watcher fixes do not guarantee zero contention when a CLI subprocess tries to replace a plugin currently held open by the hosting App process.

11. **[High] Enable/disable state lives in `~/.gemini/config/config.json` (never hand-edit it) and survives plugin reinstalls/updates.**
    - Source: `~/.gemini/antigravity/builtin/skills/agy-customizations/docs/plugins.md` (lines 105–109) and `~/.gemini/antigravity/builtin/skills/plugin/SKILL.md` (lines 32–35, 175–189, 362–367; shipped with `agy 1.6.1`).
    - Verbatim snippets:
      > "Antigravity never records your preference inside the plugin itself, so your choice survives reinstalling or updating the plugin." (`plugins.md`)
      > "Toggling an already-listed plugin takes effect live (no restart)." (`plugin/SKILL.md`)
      > "Language Server state-mutation RPCs (`JetboxWriteState`, `DeletePlugin`, and `InstallCustomization`) are restricted from `run_command` subprocesses." (`plugin/SKILL.md`)
      > "Never hand-edit `~/.gemini/config/config.json`: writes that bypass the language server miss the live reload and risk clobbering concurrent `userSettings` or permission grants." (`plugin/SKILL.md`)
      > "For a newly created plugin that is **enabled by default and needs no UI setup**, do not tell the user a restart is required for the agent to use it: the language server discovers the new plugin directory automatically and its skills are available from the agent's next turn. (Only if the user opens `customization://<dir>` and the desktop UI cache has not yet caught up with the new directory on disk should they refresh or restart the app.)" (`plugin/SKILL.md`)

12. **[High] Built-in `plugins.md` warns that native plugins (including `plugins.json` entries) do not run extension staging for `hooks/hooks.json`.**
    - Source: `~/.gemini/antigravity/builtin/skills/agy-customizations/docs/plugins.md` (lines 61–70, `agy 1.6.1`).
    - Verbatim snippet:
      > "Runtime plugin discovery strictly loads `hooks.json` from the plugin root (`<plugin_dir>/hooks.json`). While `agy plugin install` stages `hooks/hooks.json` into `<plugin_dir>/hooks.json` when importing a pure Gemini CLI (`gemini-extension.json`) or Claude Code (`.claude-plugin/plugin.json`) extension, native plugins (any directory containing `plugin.json`, `.antigravity-plugin/plugin.json`, or `.gemini-plugin/plugin.json`, or loaded via `plugins.json`) do not run extension staging and **must** place `hooks.json` directly at the plugin root."

### Windows locking & atomic update best practices

13. **[High] On Windows, delete *and rename* both require `DELETE` access — blocked unless every open handle on the target directory/file specified `FILE_SHARE_DELETE`.**
    - Source: Microsoft Learn, `CreateFileW` (`https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew`, accessed `2026-12-21`).
    - Verbatim snippet:
      > "`FILE_SHARE_DELETE` `0x00000004`: Enables subsequent open operations on a file or device to request delete access. Otherwise, no process can open the file or device if it requests delete access. If this flag is not specified, but the file or device has been opened for delete access, the function fails. Note Delete access allows both delete and rename operations."
      > "To open a directory using `CreateFile`, specify the `FILE_FLAG_BACKUP_SEMANTICS` flag as part of `dwFlagsAndAttributes`."

14. **[High] `ReadDirectoryChangesW` monitors changes *within* a directory using a handle opened with `FILE_LIST_DIRECTORY` + `FILE_FLAG_BACKUP_SEMANTICS`, which blocks renaming/deleting unless opened with `FILE_SHARE_DELETE` or closed/paused.**
    - Source: Microsoft Learn, `ReadDirectoryChangesW` (`https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-readdirectorychangesw`, accessed `2026-12-21`).
    - Verbatim snippets:
      > "Retrieves information that describes the changes within the specified directory. The function does not report changes to the specified directory itself."
      > "A handle to the directory to be monitored. This directory must be opened with the `FILE_LIST_DIRECTORY` access right, or an access right such as `GENERIC_READ` that includes the `FILE_LIST_DIRECTORY` access right."
      > "To obtain a handle to a directory, use the `CreateFile` function with the `FILE_FLAG_BACKUP_SEMANTICS` flag."
    - This aligns directly with Antigravity CLI `1.5.32` and App `2.42.0` pausing active Windows file watches during plugin mutations.

15. **[High] `MoveFileExW` cannot atomically replace an existing directory, and directory moves must stay on the same drive.**
    - Source: Microsoft Learn, `MoveFileExW` (`https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw`, accessed `2026-12-21`).
    - Verbatim snippets:
      > "`MOVEFILE_REPLACE_EXISTING` `1 (0x1)`: ... If `lpNewFileName` names an existing directory, an error is reported."
      > "When moving a directory, the destination must be on the same drive."
      > "If `lpExistingFileName` refers to a directory, the system removes the directory at restart only if the directory is empty."

16. **[High] Prior art consulted — VS Code uses versioned directories, `.obsolete` deferred-delete markers, `.vsctmp` rename-before-delete, and Windows rename retries on `EACCES`/`EPERM`/`EBUSY`.**
    - Source: `microsoft/vscode` (pinned commit `1c91914aed890a383db08033967cda600038c34a`, `2026-12-22T06:09:49Z`):
      - `https://raw.githubusercontent.com/microsoft/vscode/1c91914aed890a383db08033967cda600038c34a/src/vs/platform/extensionManagement/node/extensionManagementService.ts` (lines 70, 557, 676–685, 813–819, 859–864)
      - `https://raw.githubusercontent.com/microsoft/vscode/1c91914aed890a383db08033967cda600038c34a/src/vs/base/node/pfs.ts` (lines 546–591)
    - Verbatim snippets:
      > `const DELETED_FOLDER_POSTFIX = '.vsctmp';` (`extensionManagementService.ts:70`)
      > `await this.rename(location.fsPath, renamedLocation.fsPath);` / `await this.fileService.del(renamedLocation, { recursive: true });` (`extensionManagementService.ts:816–817`)
      > `await pfs.Promises.rename(extractPath, renamePath, 2 * 60 * 1000 /* Retry for 2 minutes */);` (`extensionManagementService.ts:861`)
      > `if (error.code !== 'EACCES' && error.code !== 'EPERM' && error.code !== 'EBUSY') { throw error; // only for errors we think are temporary }` (`pfs.ts:587–588`)
    - Note: Framed strictly as prior art consulted, not an authoritative rule for Antigravity or `grey-matter`.

---

## Prior art & cross-harness comparison

> All rows below are **prior art consulted** for design tradeoffs — never authoritative rules for Antigravity.

| Harness | Source doc (date) | Update / refresh mechanism | Same-version content refresh? | Windows lock mitigation / behavior | Live-reload vs restart |
| --- | --- | --- | --- | --- | --- |
| **Antigravity** (`agy 1.6.1`, App `2.42.0`) | This doc (`2026-12-21`); [agy-plugin-conformance.md](./agy-plugin-conformance.md) (`2026-10-23`) | `agy plugin install <dir>` (no `update` subcommand); `plugins.json` entry scan; `deploy.mjs` `agyDeploy` (`scripts/deploy.mjs:849–921`) | Unverified for `agy plugin install` on unchanged version (no `--force` flag); `deploy.mjs` skips only if `sameAppContent()` matches | App `2.42.0` & CLI `1.5.32` pause watches; CLI `1.3.1` stops MCP helpers and tells user to close other processes | Skills/rules reread per turn; CLI `/skills reload`; toggle is live; new UI dir may need refresh/restart |
| **Claude Code** (`2.1.310`) | [claude-local-refresh.md](./claude-local-refresh.md) (`2026-10-23`) | Local marketplace `readFromFolder` binding (loads checkout in place); `--plugin-dir` session override | Yes — reads folder directly with no cache copy/version bump | No directory swap needed when reading checkout directly | `/reload-plugins` or next session |
| **Codex** | `scripts/deploy.mjs:266–291` | `codex plugin add <id> --json` when `projectionMatches`/`treeHash` differs | Yes (`deploy.mjs` re-runs `add` on content drift) | Managed by `codex` CLI; no owner-handoff wrapper in `deploy.mjs` | Not recorded in consulted docs |
| **VS Code** (`main`) | `microsoft/vscode` (`2026-12-21`) | Extract to temp → rename into versioned dir; `.obsolete` tracks deferred deletes | Uses versioned dirs; ignores `ENOTEMPTY` if another source won | Retries rename on `EACCES`/`EPERM`/`EBUSY` (2 min in extension manager); renames to `.vsctmp` before delete | Deferred cleanup across restarts via `.obsolete` |
| **ZCode** (`0.17.1`) | [zcode-plugin-compat-20261108.md](./zcode-plugin-compat-20261108.md) (`2026-11-08`); `scripts/deploy.mjs:354–400` | `plugins marketplace update` + `plugins update` + `plugins enable` | Yes (two-step pair re-syncs snapshot and copies at same version) | `refreshZcode` catches errors, prints warning + manual command (`deploy.mjs:388–392`); old cache dirs pruned after | "Restart zcode to apply" on version changes; registry frozen at session start |
| **DeepSeek Harness (`dsh`)** (`0.2.2-rc.5`) | [dsh-plugin-compat-20261125.md](./dsh-plugin-compat-20261125.md) (`2026-11-25`); `scripts/deploy.mjs:421–425` | Zero-build ESM Cordis bundle; `dsh plugin --profile <name> add <dir>` via `pnpm` | `refreshDsh` rebuilds `dist/dsh-plugin` in place | Not recorded in consulted docs | Cordis `ctx` auto-disposes registrations on unload/reload |
| **Qwen Code** (`v0.28.4`) | [qwen-code-plugin-compat-20261125.md](./qwen-code-plugin-compat-20261125.md) (`2026-11-25`); `scripts/deploy.mjs:453–458` | `qwen extensions link <dir>` writes `.qwen-extension-install.json` (`type: "link"`) pointing at source/build | Yes (loads directly from linked path; `refreshQwen` rebuilds `dist/qwen-extension`) | Avoids overwriting installed dir on native linked root | Interactive `/extensions` and `/reload-plugins` hot-reload |
| **Kimi Work** | `tkt` repo `docs/evidence/kimi-plugin-live-update.md` (`2026-11-08`) | Version-gated personal plugin registration + UI Update action | **No** — same-version re-registration updates metadata only (`versionUnchanged: true`), leaves installed bytes unchanged | UI-managed copy | Requires changed version + client Update click (fresh-chat timing unverified) |

### Relevant existing patterns in `scripts/deploy.mjs` (`1.13.5`, post-`#316`)

- `agyDeploy` (`scripts/deploy.mjs:861–945`), `isAgyLockError` (`848–851`), and `agyLockHandoff` (`853–859`): builds `dist/agy-plugin`, validates with `agy plugin validate <out> --strict`, compares content against `~/.gemini/config/plugins/<name>` with `sameAppContent()`, runs `agy plugin install <out>` (or `rmSync`/`cpSync` fallback when `agy` is absent), and on Windows lock errors (`Access is denied`, `EACCES`, `EPERM`, `EBUSY`, `ENOTEMPTY`, `being used by another process`) prints a warning + exact manual retry command while leaving the existing install intact (commit `28c82f5`, ticket `#316`). Non-lock, validation, and policy failures remain fatal.
- `kirocrewDeploy` & `kirocrewRefusal` (`scripts/deploy.mjs:1010–1050`, `1069–1078`): executes `uninstall` → `install` → `enable` step-by-step and, on refusal/failure, logs a concise warning and prints the exact manual terminal command instead of crashing the whole multi-harness deploy.
- `refreshZcode` (`scripts/deploy.mjs:354–400`): wraps CLI refresh in `try/catch`, logs a warning and manual command on failure (lines 388–392), and prunes superseded cache dirs only after success (lines 394–399).

---

## Options for `grey-matter`

| Option | Mechanism | Verified facts | Unverified / risk | Verdict |
| --- | --- | --- | --- | --- |
| **A. `plugins.json` pointing at a stable parent dir of built bundles** | Write `~/.gemini/config/plugins.json` with `entries: [{ "path": "<stable-dir>", "include_only": [...] }]` pointing at a directory containing `grey-matter/` (and `tkt/`). | `plugins.json` is an official discovery mechanism; one-level scan (`customization-discovery.md`); CLI `v1.5.28` preserves `plugin_data/` for `plugins.json` plugins; built-in `plugins.md` (Claim 12) & `build-plugins.md` require `hooks.json` at plugin root (already satisfied by `agyDeploy`). **Probed `2026-12-22` (Claim 10b):** `.agents/plugins.json` resolves relative paths but **ignores Windows drive-letter paths** (`C:/...`, `C:\...`, `D:/...`, `D:\...`). | Ruled out for arbitrary `D:\...` paths on `agy 1.6.1` / App `2.42.0`. Home-relative (`~/...` / `~\...`) was not probed (would require staging bundles inside `~` on `C:`). | **Ruled out for cross-drive `D:\...` paths; only revisit if staging under `~/` is desired.** |
| **B. Graceful Windows lock-error handoff in `deploy.mjs` (matching `kirocrewRefusal`)** | Wrap `spawnSync("agy", ["plugin", "install", out])` (and the non-CLI `rmSync`/`cpSync` fallback) in `agyDeploy` to catch `EPERM`/`EACCES`/`EBUSY`/`ENOTEMPTY`/Windows lock messages, emit a warning + exact manual retry command, and continue deploying other harnesses. | Matches existing `kirocrewRefusal` and `refreshZcode` patterns. **Implemented (`deploy.mjs 1.13.5`, commit `28c82f5`, ticket `#316`).** Confirmed live on `agy 1.6.1` + App `2.42.0` (Claim 10c). | Does not force an update through an active Antigravity process holding an unshared handle — defers the swap cleanly to the user once closed. | **Implemented (recommended baseline).** |
| **C. In-place file sync fallback on Windows** | Instead of `rmSync(dest)` + `cpSync(out, dest)` (or when `agy plugin install` fails on rename), diff and overwrite changed files inside `~/.gemini/config/plugins/<name>/` and remove deleted files individually. | Avoids renaming/removing the watched parent directory itself (`ReadDirectoryChangesW` monitors *within* a dir; `MoveFileExW` blocks replacing an existing dir). `customization-discovery.md` says rules/skills are reread per turn. | Non-atomic across multiple files (a turn mid-sync could read mixed old/new files); individual open files (e.g., running hook script or MCP binary) can still hit `EBUSY`/`EACCES`; bypasses `agy plugin install` staging/registry logic. | **Fallback only** (and risky if a plugin adds MCP/hooks/sidecars); prefer B over silent C. |
| **D. `agy plugin disable` → `install` → `enable`** | Disable before reinstalling, then re-enable. | `plugins.md` says enable/disable state is stored in `config.json` and survives reinstall. `agy plugin disable` and `enable` exist in `agy 1.6.1`. | **Unverified:** whether `disable` releases Windows directory/watcher handles in App or other `agy` processes (#3 below). Also risks leaving plugin disabled if `install` fails partway, and ignores any user who intentionally disabled the plugin unless prior state is read first. | **Do not adopt without probing handle release + preserving prior enabled state.** |
| **E. Versioned dirs + pointer flip (junction or `plugins.json` swap)** | Stage `<dir>/grey-matter-<ver>/` (or hash) beside active dir and flip a junction or `plugins.json` entry. | Mirrors VS Code's versioned-dir pattern (prior art). `agy 1.6.1` keeps NTFS junctions working when syncing `plugin_data`. | `agy 1.6.1` ignores symlinks *escaping* cached/workspace plugin directories (`plugin` security note); changing the plugin directory name breaks `config.json` enablement keying (keyed by **directory name**, `plugins.md:90–91`) and `customization://<dir>` links! | **Poor fit** unless flipping the *parent* directory in `plugins.json` (which keeps `<dir>` = `grey-matter`). |

**Note on `grey-matter`'s own update behavior:**
- Option **B** is now implemented (`deploy.mjs 1.13.5`, commit `28c82f5`, ticket `#316`). Live testing (`2026-12-21`) confirmed `agy 1.6.1` + App `2.42.0` still hit `Access is denied` when replacing plugins inside an active App session, and the `2026-12-22` probe ruled out direct `D:\...` drive-letter paths in `.agents/plugins.json`.

---

## Couldn't verify

1. **Whether global `~/.gemini/config/plugins.json` accepts home-relative (`~/...`, `~\...`) paths live without mutating the real home directory.**
   - *Tried:* Probed `.agents/plugins.json` via live `GetAllPlugins` RPC (Claim 10b) — relative paths worked, while drive-letter paths (`C:/...`, `C:\...`, `D:/...`, `D:\...`) were ignored. Did **not** probe `~/...` in the real home directory or mutate real `~/.gemini/config/plugins.json`.
2. **Whether the Antigravity Language Server hot-reloads edits inside an already-loaded plugin (especially `hooks.json`, `mcp_config.json`, or `rules/`) without restarting.**
   - *Tried:* Read `customization-discovery.md` (confirms rules and skills are reread before each turn, and CLI has `/skills reload`), `plugin/SKILL.md` (confirms enable/disable is live and newly created plugins are discovered on next turn), and `plugins.md` / `changelog.md`. No doc explicitly guarantees live reload of modified `hooks.json`, `mcp_config.json`, or sidecar definitions inside an already-loaded plugin.
3. **Whether `agy plugin disable <name>` releases Windows directory/watcher handles in the running CLI server or Antigravity App.**
   - *Tried:* Read `plugins.md`, `plugin/SKILL.md`, `changelog.md` (`v1.3.1`, `v1.5.32`, `v2.42.0`), and `agy changelog` (`1.6.1`). Docs say `disable` stops loading customizations and `v1.3.1`/`v1.5.32` handle MCP shutdown and watcher pausing inside `install`/`uninstall`, but do not explicitly state whether `disable` closes file-watch handles held by another process (App/daemon). Did not run a live handle probe (`handle.exe` / mutating `agy plugin disable`).
4. **Whether `agy plugin install <local-dir>` replaces an already-installed plugin when `version` is unchanged.**
   - *Tried:* Inspected `agy plugin --help`, `plugins.md`, `build-plugins.md` (says "Increment on every release so installed clients detect updates"), and `changelog.md` `v1.3.1` (mentions "reinstalling"). No doc specifies whether local-dir `install` overwrites unconditionally or skips on equal `version`. Did not execute `agy plugin install` on an unlocked plugin.
5. **Exact release dates for CLI `1.5.31`, `1.5.32`, `1.6.0`, and `1.6.1`.**
   - *Tried:* Fetched `https://antigravity.google/api/releases.json` and `https://antigravity.google/docs/changelog.md` (both stop at CLI `1.5.30` / `2026-12-12`), and ran local `agy changelog` (prints version headings without dates).
