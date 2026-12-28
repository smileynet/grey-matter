// mcp-guard-utils.mjs — clean-room reference utilities for GS-71:
//   1. Tool description strict < 2,048-char cap check.
//   2. Recursive unknownParams validator pairing word-overlap with Levenshtein <= 2.
//   3. Zero-dependency manual recursive directory copy (safe for Windows non-ASCII paths on Node >=22).
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const DESCRIPTION_CHAR_CAP = 2048;
export const MAX_LEV_DISTANCE = 2;
export const MAX_SUGGEST_KEY_LEN = 128;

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

export function levenshtein(a, b, maxDistance = Infinity) {
  let s = String(a);
  let t = String(b);
  if (s.length < t.length) [s, t] = [t, s];
  const m = s.length;
  const n = t.length;
  const bounded = Number.isFinite(maxDistance);
  const inf = bounded ? maxDistance + 1 : 0;
  if (bounded && m - n > maxDistance) return inf;
  if (n === 0) return bounded && m > maxDistance ? inf : m;

  let prev = new Int32Array(n + 1);
  let curr = new Int32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    const jStart = bounded ? Math.max(1, i - maxDistance) : 1;
    const jEnd = bounded ? Math.min(n, i + maxDistance) : n;
    curr[0] = i;
    if (jStart > 1) curr[jStart - 1] = inf;
    let rowMin = jStart === 1 ? curr[0] : inf;
    const sc = s[i - 1];
    for (let j = jStart; j <= jEnd; j++) {
      const cost = sc === t[j - 1] ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (bounded && jEnd < n) curr[jEnd + 1] = inf;
    if (bounded && rowMin > maxDistance) return inf;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  const ans = prev[n];
  return bounded && ans > maxDistance ? inf : ans;
}

function splitWords(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function suggestClosestKey(unknownKey, allowedKeys) {
  const unknownStr = String(unknownKey);
  const skipLev = unknownStr.length > MAX_SUGGEST_KEY_LEN;
  const boundedUnknown = skipLev ? unknownStr.slice(0, MAX_SUGGEST_KEY_LEN) : unknownStr;
  const uLower = boundedUnknown.toLowerCase();
  const uWords = new Set(splitWords(boundedUnknown));
  let bestOverlap = null;
  let bestLev = null;

  for (const key of allowedKeys) {
    const keyStr = String(key);
    if (keyStr.length > MAX_SUGGEST_KEY_LEN) continue;
    const kWords = splitWords(keyStr);
    const overlap = kWords.filter((w) => uWords.has(w)).length;
    if (overlap > 0 && (!bestOverlap || overlap > bestOverlap.overlap)) {
      bestOverlap = { key, overlap, via: "word_overlap" };
    }
    if (skipLev || Math.abs(unknownStr.length - keyStr.length) > MAX_LEV_DISTANCE) continue;
    const dist = levenshtein(uLower, keyStr.toLowerCase(), MAX_LEV_DISTANCE);
    if (dist <= MAX_LEV_DISTANCE && (!bestLev || dist < bestLev.dist)) {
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
