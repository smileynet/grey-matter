// mcp-guard-utils.mjs — clean-room reference utilities for GS-71:
//   1. Tool description strict < 2,048-char cap check.
//   2. Recursive unknownParams validator pairing word-overlap with Levenshtein <= 2.
//   3. Zero-dependency manual recursive directory copy (safe for Windows non-ASCII paths on Node >=22).
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const DESCRIPTION_CHAR_CAP = 2048;

export function checkToolDescriptionCap(tools, { cap = DESCRIPTION_CHAR_CAP } = {}) {
  const violations = [];
  let maxObserved = 0;
  for (const tool of tools) {
    const desc = String(tool?.description ?? "");
    if (desc.length > maxObserved) maxObserved = desc.length;
    if (desc.length >= cap) {
      violations.push({ name: tool?.name ?? "<unnamed>", length: desc.length, cap });
    }
  }
  return { ok: violations.length === 0, maxObserved, cap, violations };
}

export function levenshtein(a, b) {
  const s = String(a);
  const t = String(b);
  const m = s.length;
  const n = t.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function splitWords(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function suggestClosestKey(unknownKey, allowedKeys) {
  const uWords = new Set(splitWords(unknownKey));
  let bestOverlap = null;
  let bestLev = null;

  for (const key of allowedKeys) {
    const kWords = splitWords(key);
    const overlap = kWords.filter((w) => uWords.has(w)).length;
    if (overlap > 0 && (!bestOverlap || overlap > bestOverlap.overlap)) {
      bestOverlap = { key, overlap, via: "word_overlap" };
    }
    const dist = levenshtein(unknownKey.toLowerCase(), key.toLowerCase());
    if (dist <= 2 && (!bestLev || dist < bestLev.dist)) {
      bestLev = { key, dist, via: "levenshtein" };
    }
  }
  return bestLev ?? bestOverlap ?? null;
}

export function findUnknownParams(params, schema, prefix = "") {
  if (!params || typeof params !== "object" || Array.isArray(params)) return [];
  if (!schema || typeof schema !== "object") return [];
  const allowedKeys = Object.keys(schema);
  const issues = [];

  for (const [key, value] of Object.entries(params)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!Object.hasOwn(schema, key)) {
      issues.push({ path, hint: suggestClosestKey(key, allowedKeys) });
      continue;
    }
    const subSchema = schema[key];
    if (subSchema && typeof subSchema === "object" && !Array.isArray(subSchema) && value && typeof value === "object" && !Array.isArray(value)) {
      issues.push(...findUnknownParams(value, subSchema, path));
    }
  }
  return issues;
}

export function copyDirManual(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const srcPath = join(src, entry.name);
    const dstPath = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirManual(srcPath, dstPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, dstPath);
    }
  }
}
