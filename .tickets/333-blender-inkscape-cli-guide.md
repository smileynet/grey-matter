---
id: "333"
title: "Guide for scripting Blender and Inkscape without silent failures"
status: done
blocked_by: []
priority: medium
validation_criteria:
  - "The guide says how to detect a failed Blender or Inkscape run, and marks which claims were tested"
  - "Every harness package includes it and repository checks pass"
assignee: "claude"
---
## What to build

A model-invoked skill for running Blender and Inkscape from scripts. Both tools exit 0 on
failures that matter, and five of Sam's projects reported crashed runs as successes.
Findings come from a review of Kimi's Blender and Inkscape plugins (MIT, prior art), tested
on Blender 5.3.1 and Inkscape 1.4.3.

## Resolution (2027-01-02)

Added the blender-inkscape-cli skill

### Verification
1. ✓ The guide says how to detect a failed Blender or Inkscape run, and marks which claims were tested — "skills/engineering/blender-inkscape-cli/SKILL.md covers exit codes and output checks; [tested] marks claims observed on Blender 5.3.1 and Inkscape 1.4.3"
2. ✓ Every harness package includes it and repository checks pass — "gate pre-merge verdict: PASS (kimi-plugin-package, skill-intent); gate pre-push: 9 checks ok; plugin-manifest and crew-app report 55 skills"
