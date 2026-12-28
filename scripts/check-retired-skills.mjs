#!/usr/bin/env node
// check-retired-skills.mjs — validate retired-skills.json rename/retirement ledger (GS-40).
// Enforces:
//   1. Plain JSON object mapping lowercase hyphenated slug -> active target slug string or null.
//   2. No retired slug collides with an active skill directory under skills/.
//   3. No dangling target (non-null target must exist as an active skill under skills/).
//   4. No cycle or self-loop in redirect chains.
//
// Usage:
//   node scripts/check-retired-skills.mjs [--ledger FILE] [--skills DIR] [--json]
// Exit 0 = clean, 1 = errors.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_LEDGER = join(REPO, "retired-skills.json");
const DEFAULT_SKILLS = join(REPO, "skills");
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isDir(p) {
  try { return statSync(p).isDirectory(); } catch { return false; }
}

function isFile(p) {
  try { return statSync(p).isFile(); } catch { return false; }
}

export function discoverActiveSkills(skillsDir = DEFAULT_SKILLS) {
  const active = new Set();
  if (!existsSync(skillsDir)) return active;
  for (const bucket of readdirSync(skillsDir)) {
    const bp = join(skillsDir, bucket);
    if (!isDir(bp)) continue;
    for (const name of readdirSync(bp)) {
      if (isDir(join(bp, name)) && isFile(join(bp, name, "SKILL.md"))) {
        active.add(name);
      }
    }
  }
  return active;
}

export function validateLedger(ledger, activeSkills) {
  const errors = [];
  if (!ledger || typeof ledger !== "object" || Array.isArray(ledger)) {
    return ["ledger must be a JSON object mapping retired slug -> target slug or null"];
  }

  for (const [slug, target] of Object.entries(ledger)) {
    if (!SLUG_RE.test(slug)) {
      errors.push(`invalid retired slug: "${slug}"`);
      continue;
    }
    if (activeSkills.has(slug)) {
      errors.push(`collision: retired slug "${slug}" is still an active skill`);
    }
    if (target === null) continue;
    if (typeof target !== "string" || !SLUG_RE.test(target)) {
      errors.push(`invalid target for "${slug}": ${JSON.stringify(target)}`);
      continue;
    }
    if (slug === target) {
      errors.push(`cycle: "${slug}" redirects to itself`);
      continue;
    }
    // Check cycles by following redirect chain.
    const seen = new Set([slug]);
    let cur = target;
    let cycled = false;
    while (typeof cur === "string" && Object.hasOwn(ledger, cur)) {
      if (seen.has(cur)) {
        errors.push(`cycle: redirect chain starting at "${slug}" loops through "${cur}"`);
        cycled = true;
        break;
      }
      seen.add(cur);
      cur = ledger[cur];
    }
    if (!cycled && !activeSkills.has(target)) {
      errors.push(`dangling target: "${slug}" -> "${target}" is not an active skill`);
    }
  }

  return errors;
}

if (process.argv[1] && existsSync(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      ledger: { type: "string" },
      skills: { type: "string" },
      json: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });
  const ledgerPath = resolve(values.ledger || DEFAULT_LEDGER);
  const skillsDir = resolve(values.skills || DEFAULT_SKILLS);
  const active = discoverActiveSkills(skillsDir);
  let errors;
  try {
    const ledger = JSON.parse(readFileSync(ledgerPath, "utf8"));
    errors = validateLedger(ledger, active);
  } catch (err) {
    errors = [`failed to read ledger ${ledgerPath}: ${err.message}`];
  }
  if (values.json) {
    console.log(JSON.stringify({ ok: errors.length === 0, ledger: ledgerPath, activeCount: active.size, errors }, null, 2));
  } else if (errors.length === 0) {
    console.log(`retired-skills: OK (${ledgerPath}, ${active.size} active skill(s))`);
  } else {
    console.error(`retired-skills: ${errors.length} error(s) in ${ledgerPath}:`);
    for (const e of errors) console.error(`  - ${e}`);
  }
  process.exit(errors.length === 0 ? 0 : 1);
}
