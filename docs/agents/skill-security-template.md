# Skill `SECURITY.md` Template (Elevated-Capability Skills)

Elevated-capability skills (those that spawn subprocesses, invoke external CLIs/APIs, mutate Git refs, publish packages, or coordinate workers — for example `multi-harness-sweep`, `release`, `coordinate-delivery`, and `adopt-project`) should carry a concise `SECURITY.md` beside `SKILL.md`.

Do **not** bloat `SKILL.md` frontmatter `description` with security prose; keep trigger descriptions within the pack index budget and place the disclosure in `SECURITY.md`.

## Required sections

Every per-skill `SECURITY.md` must include all four sections below with concrete, non-boilerplate bullets:

```markdown
# Security Notes: `<skill-name>`

## Scope
State what this skill reads, writes, executes, and accesses on disk or network.

## Accepted Risks
Name residual risks accepted by design (for example: inherits caller environment,
invokes user-configured CLI binaries, parses untrusted external repository text).

## Mitigations
List concrete controls enforced in code or process (for example: strict argv arrays,
no shell string interpolation, read-only default mode, secret scrubbing, nonce framing,
realpath allowlists, explicit user approval gates before destructive writes or pushes).

## Not Covered
List threats or environments outside the skill's boundary (for example: compromised
host OS, malicious pre-approved plugins, third-party API server behavior).
```

## Authoring checklist

- Keep it short (target 150–400 words) and specific to the skill's actual scripts and flags.
- Name exact refusal behaviors and fail-closed defaults rather than aspirational statements.
- Revisit whenever a skill gains a new subprocess, network call, write target, or credential path.
