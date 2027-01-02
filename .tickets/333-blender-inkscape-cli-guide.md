---
id: "333"
title: "Guide for scripting Blender and Inkscape without silent failures"
status: in_progress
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
