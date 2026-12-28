#!/usr/bin/env node
// check-skill-sanitation.mjs — offline hygiene check for skills/ (GS-27).
// Detects:
//   1. Bidi / zero-width Unicode control characters in text files under skills/.
//   2. Hardcoded non-home OS absolute paths in prose/config docs (.md, .yaml, .yml, .txt).
//   3. Symlinks / Windows NTFS reparse points inside skills/.
//   4. Raw <script / inline event-handler HTML vectors inside SKILL.md prose outside fenced code blocks
//      (intentionally ignores .mjs/.js/.html templates and fenced code examples).
//
// Usage:
//   node scripts/check-skill-sanitation.mjs [--skills DIR] [--json]
// Exit 0 = clean, 1 = findings.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const DEFAULT_SKILLS = resolve(dirname(fileURLToPath(import.meta.url)), "..", "skills");

const TEXT_EXTS = new Set([".md", ".txt", ".yaml", ".yml", ".json", ".mjs", ".js", ".cjs", ".py", ".sh", ".ps1", ".html"]);
const ABS_PATH_EXTS = new Set([".md", ".txt", ".yaml", ".yml"]);

// Bidi isolates/overrides/marks, zero-width spaces/joiners, and embedded BOM.
const BIDI_ZW_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/;

// Generic hardcoded OS paths (excluding template placeholders like <user>).
const ABS_PATH_RE = /(?:\/Users\/(?!<)[A-Za-z0-9._-]+\/|\/home\/(?!<)[A-Za-z0-9._-]+\/|[A-Za-z]:[/\\](?:Users|code|Program Files(?: \(x86\))?)[/\\])/i;

// Raw HTML script/event-handler injection vectors in SKILL.md prose.
const RAW_HTML_VECTOR_RE = /<\s*script\b|on(?:error|load|click|mouseover)\s*=/i;

export function scanSkills(skillsDir = DEFAULT_SKILLS) {
  const findings = [];
  const add = (rule, file, line, detail) => {
    findings.push({ rule, file: relative(skillsDir, file).split("\\").join("/"), line, detail });
  };

  if (!existsSync(skillsDir)) return findings;

  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const stat = lstatSync(full);
      if (stat.isSymbolicLink()) {
        add("symlink-or-reparse", full, 0, "symlinks and NTFS reparse points are forbidden inside skills/");
        continue;
      }
      if (stat.isDirectory()) {
        walk(full);
        continue;
      }
      const ext = extname(entry).toLowerCase();
      if (!TEXT_EXTS.has(ext)) continue;

      const text = readFileSync(full, "utf8");
      const lines = text.split(/\r?\n/);
      const isSkillMd = entry === "SKILL.md";
      let fenceChar = null;
      let fenceLen = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const lineNo = i + 1;

        const bidiMatch = BIDI_ZW_RE.exec(line);
        if (bidiMatch) {
          const cp = bidiMatch[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
          add("bidi-or-zw-unicode", full, lineNo, `invisible/bidi control character U+${cp}`);
        }

        if (ABS_PATH_EXTS.has(ext) && ABS_PATH_RE.test(line)) {
          add("hardcoded-abs-path", full, lineNo, `hardcoded non-home OS path: ${line.trim()}`);
        }

        if (isSkillMd) {
          const fenceMatch = /^\s*(`{3,}|~{3,})(.*)$/.exec(line);
          if (fenceMatch) {
            const marker = fenceMatch[1];
            const rest = fenceMatch[2];
            const ch = marker[0];
            if (fenceChar === null) {
              // Per CommonMark, backtick fence info strings cannot contain backticks.
              if (ch !== "`" || !rest.includes("`")) {
                fenceChar = ch;
                fenceLen = marker.length;
                continue;
              }
            } else if (ch === fenceChar && marker.length >= fenceLen && rest.trim() === "") {
              fenceChar = null;
              fenceLen = 0;
              continue;
            }
          }
          if (fenceChar === null) {
            const proseOnly = line.replace(/`[^`]*`/g, "");
            if (RAW_HTML_VECTOR_RE.test(proseOnly)) {
              add("raw-html-vector", full, lineNo, `raw HTML script/handler vector in SKILL.md prose: ${line.trim()}`);
            }
          }
        }
      }
    }
  };

  walk(skillsDir);
  return findings;
}

if (process.argv[1] && existsSync(process.argv[1]) && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      skills: { type: "string" },
      json: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });
  const skillsDir = resolve(values.skills || DEFAULT_SKILLS);
  const findings = scanSkills(skillsDir);
  if (values.json) {
    console.log(JSON.stringify({ ok: findings.length === 0, skillsDir, findings }, null, 2));
  } else if (findings.length === 0) {
    console.log(`skill-sanitation: clean (${skillsDir})`);
  } else {
    console.error(`skill-sanitation: ${findings.length} finding(s) in ${skillsDir}:`);
    for (const f of findings) {
      console.error(`  - [${f.rule}] ${f.file}${f.line ? `:${f.line}` : ""}: ${f.detail}`);
    }
  }
  process.exit(findings.length === 0 ? 0 : 1);
}
