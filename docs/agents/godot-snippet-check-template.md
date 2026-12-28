# Godot Markdown Snippet Check Template (GS-13 / GS-23)

Repos that ship `gdscript` or `gdshader` Markdown fences (for example `grungebytes`, `rack-shift`, and `we-built-this-city`) should compile those fences against a pinned headless Godot binary instead of trusting prose review. `grey-matter` itself contains no Godot fences, so Godot is **not** a dependency of `grey-matter`'s pre-push stage.

## Mandatory invariants

1. **Strict temporary `override.cfg`:** Write a disposable `override.cfg` in the snippet temp project directory before invoking `godot --headless --check-only`:
   ```ini
   [debug]
   gdscript/warnings/unsafe_method_access=2
   gdscript/warnings/unsafe_property_access=2
   ```
   Empirical finding (Godot `4.8.stable`): typed `var scene: PackedScene; return scene.instance()` passes default `--check-only` with exit `0`, but **fails** with exit `1` under `unsafe_method_access=2`. Leave `unsafe_cast` tuned separately to avoid false noise on valid `as` casts.

2. **Fail-expected negative fences (`gdscript-bad`):** Compile negative examples and assert they **fail** (nonzero exit or diagnostic error). Accidentally passing negative fences fail CI (`FAIL_NEGATIVE_UNEXPECTEDLY_PASSED`).

3. **Reject unlabeled and misspelled fences:** Fail CI on bare ` ``` ` blocks where a language tag is required and on unknown/typo tags (for example `gdscirpt`). Allow explicit opt-out via `# snippet: skip` on runnable-only examples.

4. **Isolate Windows user profile directories:** Redirect `APPDATA`, `LOCALAPPDATA`, `USERPROFILE`, `HOME`, and `XDG_*` to the snippet temp directory (not just `XDG_*`), so headless Godot never writes logs or shader caches into the developer's real `%APPDATA%\Godot`.

5. **Scan stderr for shader failures & match snippet indentation:**
   - Headless Godot can print `SHADER ERROR` and `ERROR: Shader compilation failed.` while still exiting `0`; always scan stderr (or attach an `OS.add_logger()` sink).
   - When wrapping bare GDScript snippets (without `extends`) in a dummy function body, match the snippet's own indentation unit (tabs vs spaces) to avoid false `Mixed use of tabs and spaces` parse errors.
