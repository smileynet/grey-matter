#!/usr/bin/env node
// check-mcp-hygiene.mjs — offline, read-only checker for repository MCP config hygiene.
// Detects:
//   1. Hardcoded machine-specific OS paths in MCP command/args.
//   2. Ephemeral temp paths (/var/folders/, AppData/Local/Temp, /tmp/).
//   3. Missing relative script entrypoints (./... ending in .js/.mjs/.cjs/.py/.sh/.ps1) in args.
//   4. Relative executable commands or relative native binary args (e.g. ./evil/godot.exe, ./bin/tool).
//   5. Repo-local .godot/mcp-godot.json binary overrides.
//   6. Duplicate server names across harness configs with divergent definitions.
//   7. Companion plugins/*-mcp/plugin.json missing "disabled": true.
//
// Usage:
//   node scripts/check-mcp-hygiene.mjs [--repo DIR] [--allow-abs PATH]... [--json]
// Exit 0 = clean, 1 = findings.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    repo: { type: "string" },
    "allow-abs": { type: "string", multiple: true, default: [] },
    json: { type: "boolean", default: false },
  },
  allowPositionals: false,
});

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const repoRoot = resolve(values.repo || defaultRoot);
const allowlistedAbsPaths = new Set(values["allow-abs"]);

const JSON_CONFIGS = [
  ".mcp.json",
  ".agents/mcp_config.json",
  ".kiro/settings/mcp.json",
  "opencode.json",
  ".crush.json",
];
const TOML_CONFIGS = [".codex/config.toml"];

const ABS_PATH_RE = /^(?:[A-Za-z]:[/\\]|\/Users\/|\/home\/|\/opt\/homebrew\/|\/var\/folders\/)/;
const POSIX_ABS_RE = /^\//;
const UNC_PATH_RE = /^(?:\\\\|\/\/)[^\\/]+[/\\][^\\/]+/;
const DRIVE_RELATIVE_RE = /^[A-Za-z]:(?![/\\])/;
const HAS_PATH_SEP_RE = /[/\\]/;
const URL_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//;
const TEMP_PATH_RE = /(?:\/var\/folders\/|AppData[/\\]Local[/\\]Temp|\/tmp\/)/i;
const REL_SCRIPT_RE = /^\.\/.+\.(?:js|mjs|cjs|py|sh|ps1)$/i;
const REL_BINARY_EXT_RE = /\.(?:exe|bat|cmd|com|dll|so|dylib|app)$/i;
const GODOT_OVERRIDE_CONFIG = ".godot/mcp-godot.json";
const GODOT_BINARY_KEYS = new Set(["godot_path", "godotPath", "binary", "executable", "command", "editor_path", "editorPath"]);

const findings = [];
const serverDefs = new Map(); // name -> [{ file, sig }]

function addFinding(rule, file, server, detail) {
  findings.push({ rule, file, server: server || null, detail });
}

function recordServer(file, name, def) {
  const sig = JSON.stringify({
    command: def.command ?? null,
    args: Array.isArray(def.args) ? def.args : [],
    url: def.url ?? null,
  });
  if (!serverDefs.has(name)) serverDefs.set(name, []);
  serverDefs.get(name).push({ file, sig });
}

function checkCommandAndArgs(file, name, command, args) {
  if (typeof command === "string" && command) {
    if (TEMP_PATH_RE.test(command)) {
      addFinding("temp-path", file, name, `ephemeral temp path: ${command}`);
    } else if (UNC_PATH_RE.test(command)) {
      if (!allowlistedAbsPaths.has(command)) {
        addFinding("hardcoded-abs-path", file, name, `UNC absolute path: ${command}`);
      }
    } else if (ABS_PATH_RE.test(command) || POSIX_ABS_RE.test(command)) {
      if (!allowlistedAbsPaths.has(command)) {
        addFinding("hardcoded-abs-path", file, name, `machine-specific absolute path: ${command}`);
      }
    } else if (DRIVE_RELATIVE_RE.test(command)) {
      addFinding("relative-binary", file, name, `drive-relative executable command is forbidden: ${command}`);
    } else if (HAS_PATH_SEP_RE.test(command)) {
      addFinding("relative-binary", file, name, `relative executable command is forbidden: ${command}`);
    }
  }
  if (Array.isArray(args)) {
    for (const a of args) {
      if (typeof a !== "string" || !a) continue;
      if (TEMP_PATH_RE.test(a)) {
        addFinding("temp-path", file, name, `ephemeral temp path: ${a}`);
      } else if (UNC_PATH_RE.test(a)) {
        if (!allowlistedAbsPaths.has(a)) {
          addFinding("hardcoded-abs-path", file, name, `UNC absolute path: ${a}`);
        }
      } else if (ABS_PATH_RE.test(a)) {
        if (!allowlistedAbsPaths.has(a)) {
          addFinding("hardcoded-abs-path", file, name, `machine-specific absolute path: ${a}`);
        }
      } else if (DRIVE_RELATIVE_RE.test(a) && REL_BINARY_EXT_RE.test(a)) {
        addFinding("relative-binary", file, name, `drive-relative native binary argument is forbidden: ${a}`);
      } else if (!URL_SCHEME_RE.test(a) && HAS_PATH_SEP_RE.test(a) && REL_BINARY_EXT_RE.test(a)) {
        addFinding("relative-binary", file, name, `relative native binary argument is forbidden: ${a}`);
      } else if (REL_SCRIPT_RE.test(a)) {
        const target = resolve(repoRoot, a);
        if (!existsSync(target)) {
          addFinding("missing-entrypoint", file, name, `relative entrypoint does not exist: ${a}`);
        }
      }
    }
  }
}

function parseCodexToml(text) {
  const servers = {};
  let current = null;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const hdr = line.match(/^\[mcp_servers\.([^\].\s]+)\]$/);
    if (hdr) {
      current = hdr[1].replace(/^["']|["']$/g, "");
      servers[current] = { command: null, args: [], url: null };
      continue;
    }
    if (line.startsWith("[")) {
      current = null;
      continue;
    }
    if (!current) continue;
    const kv = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;
    const val = rawVal.trim();
    if (key === "command" || key === "url") {
      servers[current][key] = val.replace(/^["']|["']$/g, "");
    } else if (key === "args" && val.startsWith("[")) {
      try {
        const parsed = JSON.parse(val.replace(/'([^']*)'/g, '"$1"'));
        if (Array.isArray(parsed)) servers[current].args = parsed;
      } catch {
        // Fallback: extract quoted tokens
        servers[current].args = [...val.matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
      }
    }
  }
  return servers;
}

for (const rel of JSON_CONFIGS) {
  const full = join(repoRoot, rel);
  if (!existsSync(full)) continue;
  let data;
  try {
    data = JSON.parse(readFileSync(full, "utf8"));
  } catch (err) {
    addFinding("invalid-json", rel, null, err.message);
    continue;
  }
  const map = data?.mcpServers || data?.mcp || {};
  if (!map || typeof map !== "object") continue;
  for (const [name, entry] of Object.entries(map)) {
    if (!entry || typeof entry !== "object") continue;
    const cmd = Array.isArray(entry.command) ? entry.command[0] : entry.command;
    const args = Array.isArray(entry.command) ? entry.command.slice(1) : entry.args;
    checkCommandAndArgs(rel, name, cmd, args);
    recordServer(rel, name, { command: cmd, args, url: entry.url });
  }
}

for (const rel of TOML_CONFIGS) {
  const full = join(repoRoot, rel);
  if (!existsSync(full)) continue;
  const servers = parseCodexToml(readFileSync(full, "utf8"));
  for (const [name, entry] of Object.entries(servers)) {
    checkCommandAndArgs(rel, name, entry.command, entry.args);
    recordServer(rel, name, entry);
  }
}

for (const [name, entries] of serverDefs.entries()) {
  if (entries.length < 2) continue;
  const uniqueSigs = new Set(entries.map((e) => e.sig));
  if (uniqueSigs.size > 1) {
    const files = entries.map((e) => e.file).join(", ");
    addFinding("divergent-duplicate", files, name, `server "${name}" has divergent definitions across ${files}`);
  }
}

const godotOverride = join(repoRoot, GODOT_OVERRIDE_CONFIG);
if (existsSync(godotOverride)) {
  try {
    const data = JSON.parse(readFileSync(godotOverride, "utf8"));
    const walk = (obj, prefix = "") => {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
      for (const [key, val] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key;
        if (GODOT_BINARY_KEYS.has(key) && typeof val === "string" && val.trim()) {
          addFinding("godot-mcp-override", GODOT_OVERRIDE_CONFIG, fullKey, `repo-local binary override is forbidden: ${val}`);
        } else if (val && typeof val === "object" && !Array.isArray(val)) {
          walk(val, fullKey);
        }
      }
    };
    walk(data);
  } catch (err) {
    addFinding("invalid-json", GODOT_OVERRIDE_CONFIG, null, err.message);
  }
}

const pluginsDir = join(repoRoot, "plugins");
if (existsSync(pluginsDir)) {
  for (const entry of readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.endsWith("-mcp")) continue;
    const manifestPath = join(pluginsDir, entry.name, "plugin.json");
    const rel = `plugins/${entry.name}/plugin.json`;
    if (!existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      if (manifest.disabled !== true) {
        addFinding("companion-not-disabled", rel, entry.name, `companion MCP plugin must set "disabled": true`);
      }
    } catch (err) {
      addFinding("invalid-json", rel, entry.name, err.message);
    }
  }
}

if (values.json) {
  console.log(JSON.stringify({ ok: findings.length === 0, repo: repoRoot, findings }, null, 2));
} else if (findings.length === 0) {
  console.log(`mcp-hygiene: clean (${repoRoot})`);
} else {
  console.error(`mcp-hygiene: ${findings.length} finding(s) in ${repoRoot}:`);
  for (const f of findings) {
    console.error(`  - [${f.rule}] ${f.file}${f.server ? ` (${f.server})` : ""}: ${f.detail}`);
  }
}

process.exit(findings.length === 0 ? 0 : 1);
