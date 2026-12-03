#!/usr/bin/env node
// add-entry.mjs: validate one gm-entries object against strict dashboard rules and prepend it on pass.
// Usage: node add-entry.mjs <dashboard.html> <entry.json | -> [--dry-run]
// JSON on stdout: { ok, inserted, id, errors, warnings, stats }.
// Exit 0 = valid (written unless --dry-run), 1 = strict validation failed (dashboard untouched), 2 = bad input.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_FILE, validateEntry } from "./check-dashboard.mjs";

const ENTRIES_BLOCK = /(<script type="application\/json" id="gm-entries">)[\s\S]*?(<\/script>)/;

export function formatEntries(entries) {
  return JSON.stringify(entries, null, 2).replace(/</g, "\\u003c");
}

export function addEntry(dashboardPath, entry, { dryRun = false } = {}) {
  const html = readFileSync(dashboardPath, "utf8");
  const match = html.match(ENTRIES_BLOCK);
  if (!match) throw new Error(`no gm-entries block in ${dashboardPath}; copy it from the template`);
  let existing;
  try {
    existing = JSON.parse(html.slice(match.index + match[1].length, match.index + match[0].length - match[2].length));
  } catch (error) {
    throw new Error(`gm-entries is not valid JSON: ${error.message}`);
  }
  if (!Array.isArray(existing)) throw new Error("gm-entries must be a JSON array");

  const ids = new Set(existing.map((e) => e && typeof e === "object" && e.id).filter(Boolean));
  const { errors, warnings, example } = validateEntry(entry, {
    base: dirname(resolve(dashboardPath)),
    ids,
    index: 0,
  });

  if (example) warnings.push("template example entry; remove the example flag before inserting");
  const newestDate = existing.map((e) => e && e.date).find((d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d));
  if (newestDate && entry && typeof entry.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(entry.date) && entry.date < newestDate) {
    warnings.push(`entry date (${entry.date}) predates newest existing entry (${newestDate}); keep gm-entries newest first`);
  }

  const nextEntries = [entry, ...existing];
  const nextHtml = html.replace(ENTRIES_BLOCK, (_, open, close) => `${open}\n${formatEntries(nextEntries)}\n${close}`);
  if (Buffer.byteLength(nextHtml) > MAX_FILE) {
    errors.push(`file is ${Math.round(Buffer.byteLength(nextHtml) / 1024)} KB; keep the dashboard under ${MAX_FILE / 1024} KB and link media as separate files`);
  }

  const ok = errors.length === 0 && warnings.length === 0;
  const inserted = ok && !dryRun;
  if (inserted) writeFileSync(dashboardPath, nextHtml);

  const id = entry && typeof entry === "object" && !Array.isArray(entry) && typeof entry.id === "string" ? entry.id : null;
  return {
    ok,
    inserted,
    id,
    errors,
    warnings,
    stats: {
      entries: inserted ? nextEntries.length : existing.length,
      bytes: Buffer.byteLength(inserted ? nextHtml : html),
    },
  };
}

function parseArgs(argv) {
  let dryRun = false;
  const positional = [];
  for (const arg of argv) {
    if (arg === "--dry-run") dryRun = true;
    else if (arg.startsWith("--") || (arg.startsWith("-") && arg !== "-")) throw new Error(`unknown option: ${arg}`);
    else positional.push(arg);
  }
  if (positional.length !== 2) throw new Error("usage: add-entry.mjs <dashboard.html> <entry.json | -> [--dry-run]");
  return { dashboardPath: positional[0], entrySource: positional[1], dryRun };
}

// fileURLToPath, not URL.pathname: on Windows the pathname is /D:/..., so the CLI never ran.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { dashboardPath, entrySource, dryRun } = parseArgs(process.argv.slice(2));
    if (!existsSync(dashboardPath)) throw new Error(`dashboard not found: ${dashboardPath}`);
    if (entrySource !== "-" && !existsSync(entrySource)) throw new Error(`entry file not found: ${entrySource}`);
    const raw = entrySource === "-" ? readFileSync(0, "utf8") : readFileSync(entrySource, "utf8");
    const entry = JSON.parse(raw);
    const result = addEntry(dashboardPath, entry, { dryRun });
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
}
