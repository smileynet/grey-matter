---
name: blender-inkscape-cli
description: Script headless Blender (bpy) and Inkscape so failed runs are caught and outputs are proven. Use when writing, launching or reviewing a Blender or Inkscape command, launcher, export or import step. Not for modeling taste, art direction or GUI use.
---

# Blender and Inkscape from the command line

Both tools exit 0 on failures that matter. Treat a run as successful only when its exit code
**and** its output file say so.

Items marked **[tested]** were observed on Windows with Blender 5.3.1 and Inkscape 1.4.3
(2027-01-01). The rest is sound practice that was not tested here. Re-check on another version.

## Launch Blender

```
blender --background [input.blend] --python-exit-code 1 --python script.py -- <args>
```

- **Put `--python-exit-code 1` before `--python` [tested].** After it, or without it, a crashed
  or missing script exits 0. In the right place it also catches syntax errors,
  `SystemExit("message")` and a missing `.blend`.
- Add `--factory-startup` for new scenes and repeatable builds.
- In the launcher, a missing exit status (`null`, a signal, a failed spawn) is a failure. Never
  default it to 0. Set a timeout.
- Delete or rename the expected output first, or write to a new path, so an old file cannot
  pass for a new one. Then check that the file exists and is not empty.

## Launch Inkscape

```
inkscape in.svg --export-type=png --export-width=1024 --export-filename=out.png
```

- **Exit 0 does not prove success [tested].** A missing input, unknown `--export-id` or missing
  output folder exits 0 and writes no file. Remove the old output, run,
  then require the new file. Put stderr in the error.
- **Use `--export-width=1024`, not `-w1024` [tested].** The attached short form fails to parse and exits 1.
- `--export-background-opacity` runs from 0 to 1; `50` is read as nearly transparent **[tested]**.
- A missing font is substituted with no warning **[tested]**. For final art, convert text with
  `--export-text-to-path` on a machine that has the font.
- On Windows call `inkscape.com`, the console build. The installer does not put it on PATH.
- `--query-all` prints `id,x,y,width,height` per object **[tested]**. Use it to check layout.

## Blender traps that do not raise

- **Shape keys:** glTF export with `export_apply=True` drops them and still returns `FINISHED`
  **[tested]**. Export with `export_apply=False`, or stop when a mesh has both shape keys and
  modifiers that must be applied.
- **Names:** a taken name becomes `Chair.001` **[tested]**. Assign, then read it back.
- **Textures:** `images.load(path, check_existing=True)` returns the shared image, so setting
  Non-Color on one use changes every use **[tested]**. Load data maps with
  `check_existing=False`.
- **Geometry Nodes instances:** the evaluated mesh has 0 vertices even when scattering works
  **[tested]**. Count `depsgraph.object_instances`, or realize the instances.
- **Animation:** `action.fcurves` is gone in 5.3 **[tested]**. Read the layered action's channels.
- **Shared data:** several objects can use one mesh or material. Check `users` before editing,
  or use an object-level material slot.

## Edit, import, export

- **Edit the saved file.** "Make it wider" means load the last saved `.blend`, change the named
  objects and save a new version. Rerunning the generator discards manual work.
- **Save explicitly** with `wm.save_as_mainfile`. A background process keeps nothing, and cannot
  see unsaved changes in an open Blender window.
- **Identify imports by difference:** compare `set(bpy.data.objects)` before and after. Stop if
  nothing is new. Do not guess by name.
- **Scale and ground** from world-space bounds (`matrix_world @ corner` for each `bound_box`
  corner), moving a common parent so the parts keep their arrangement.

## Prove the result

1. Reopen the saved `.blend` in a **new** process and check objects, sizes and materials.
2. Re-import an export into an empty scene and check hierarchy, size, orientation, materials,
   shape keys and animation. Loading in Blender does not prove it loads in the game engine.
3. Render and **look at** the image. Check more than one side of a standalone model.
4. Prove the launcher too: run it once on a script that raises. It must fail.

Report what was checked and what was not.

Prior art: Kimi's Blender and Inkscape plugins (MIT). grey-matter kept the findings and left
out their recipe generator and MCP broker, because projects already have their own scripts.
