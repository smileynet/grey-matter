import crypto from "node:crypto";
import path from "node:path";
import { buildScrubbedEnv, spawnSafe } from "./process-util.mjs";

const LOCKFILES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lockb",
  "requirements_lock.txt",
  "poetry.lock",
  "uv.lock",
  "cargo.lock",
  "go.sum",
  "module.bazel.lock",
]);

const BINARY_EXTS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico", ".svgz",
  ".mp3", ".wav", ".ogg", ".flac", ".m4a", ".mp4", ".webm", ".mov",
  ".zip", ".gz", ".tar", ".7z", ".rar", ".pdf", ".woff", ".woff2", ".ttf", ".otf",
  ".exe", ".dll", ".so", ".dylib", ".pyd", ".wasm", ".bin", ".blend", ".glb", ".gltf",
  ".sqlite", ".db", ".pyc", ".class", ".o", ".a", ".obj", ".fbx",
]);

const TEXT_EXTS = new Set([
  ".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".go", ".rs",
  ".gd", ".gdshader", ".md", ".txt", ".json", ".toml", ".yaml", ".yml",
  ".sh", ".ps1", ".css", ".html", ".htm", ".xml", ".proto", ".sql", ".ini", ".cfg",
]);

const LICENSE_FILE_RE = /^(licen[cs]e|copying|unlicense)(\..*)?$/i;
const SENSITIVE_FILE_RE = /^\.(env|npmrc|pypirc|netrc|git-credentials|htpasswd|aws|ssh)(\..*)?$/i;
const SENSITIVE_EXT_RE = /\.(pem|key|p12|pfx)$/i;
const SAFE_EXTENSIONLESS_RE = /^(licen[cs]e|copying|unlicense|readme|makefile|dockerfile|justfile|procfile|notice|changelog|authors|contributing|codeowners)(\..*)?$/i;
const ROOT_LICENSE_MAX_BYTES = 65_536;
const MANIFEST_NAMES = new Set(["package.json", "pyproject.toml", "cargo.toml", "go.mod"]);

function gitEnv() {
  return buildScrubbedEnv(["GIT_EXEC_PATH", "GIT_CONFIG_NOSYSTEM"], {
    GIT_OPTIONAL_LOCKS: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_TERMINAL_PROMPT: "0",
  });
}

function classifyPriority(relPath) {
  const parts = relPath.split("/");
  const base = parts[parts.length - 1];
  const isRoot = parts.length === 1;
  if (isRoot && LICENSE_FILE_RE.test(base)) return 0;
  if (isRoot && MANIFEST_NAMES.has(base.toLowerCase())) return 1;
  if (isRoot && /^readme(\.|$)/i.test(base)) return 2;
  if (/^readme(\.|$)/i.test(base)) return 3;
  return 4;
}

export function fingerprintLicenseText(text) {
  const t = text.toLowerCase();
  // Match LGPL and AGPL BEFORE GPL because both texts reference the GPL terms/versions.
  if (t.includes("gnu lesser general public license")) return "LGPL";
  if (t.includes("gnu affero general public license")) return "AGPL-3.0";
  if (t.includes("permission is hereby granted, free of charge") && t.includes("mit license")) return "MIT";
  if (t.includes("permission is hereby granted, free of charge") && t.includes("substantial portions of the software")) return "MIT";
  if (t.includes("apache license") && t.includes("version 2.0")) return "Apache-2.0";
  if (t.includes("gnu general public license") && t.includes("version 3")) return "GPL-3.0";
  if (t.includes("gnu general public license") && t.includes("version 2")) return "GPL-2.0";
  if (t.includes("mozilla public license") && t.includes("2.0")) return "MPL-2.0";
  if (t.includes("this is free and unencumbered software released into the public domain")) return "Unlicense";
  if (t.includes("redistribution and use in source and binary forms")) return "BSD";
  if (t.includes("permission to use, copy, modify, and/or distribute this software")) return "ISC";
  return "Custom/Unknown";
}

function extractManifestLicense(relPath, text) {
  const base = path.posix.basename(relPath).toLowerCase();
  if (base === "package.json") {
    try {
      const obj = JSON.parse(text);
      if (typeof obj?.license === "string" && obj.license.trim()) {
        return { file: relPath, declared: obj.license.trim() };
      }
    } catch {
      return null;
    }
  }
  if (base === "pyproject.toml" || base === "cargo.toml") {
    const m = text.match(/^\s*license\s*=\s*(?:"([^"]+)"|'([^']+)')/m);
    if (m) return { file: relPath, declared: (m[1] || m[2]).trim() };
  }
  return null;
}

function isBinaryBuffer(buf) {
  const sample = buf.subarray(0, Math.min(buf.length, 4096));
  for (let i = 0; i < sample.length; i++) {
    if (sample[i] === 0) return true;
  }
  return false;
}

const DOC_EXTS = new Set([".md", ".txt", ".rst"]);
const CODE_EXTS = new Set([".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".go", ".rs", ".gd", ".gdshader", ".sh", ".ps1", ".proto", ".sql"]);

function isCodeEntry(relPath) {
  return CODE_EXTS.has(path.posix.extname(relPath).toLowerCase());
}

function isDocLikeEntry(relPath, priority) {
  if (priority <= 3) return true;
  return DOC_EXTS.has(path.posix.extname(relPath).toLowerCase());
}

function rankCodeEntry(relPath) {
  const lower = relPath.toLowerCase();
  if (/(^|\/)(src|lib|scripts|server|bin|cmd|pkg|core|internal)\//.test(lower)) return 0;
  if (/(^|\/)(skills|plugins|app|web\/src)\//.test(lower)) return 1;
  if (/(^|\/)(test|tests|__tests__|gen|apiclient|docs|examples)\//.test(lower)) return 3;
  return 2;
}

/**
 * Collect an immutable, bounded review packet strictly from pinned Git objects
 * at HEAD (never reading the mutable working tree or following symlinks).
 * Uses a two-bucket budget (default 40% docs/manifests/licenses, 60% code,
 * spilling unused bytes across buckets) so large docs never starve key scripts.
 */
export async function collectGitPacket(repoPath, opts = {}) {
  const {
    targetId = path.basename(repoPath),
    maxPacketBytes = 180_000,
    maxFileBytes = 24_000,
    docBudgetRatio = 0.4,
    gitExe = "git",
  } = opts;

  const gitBaseArgs = ["--no-lazy-fetch", "-c", "gc.auto=0", "-C", repoPath];

  const headRes = await spawnSafe(gitExe, [...gitBaseArgs, "rev-parse", "HEAD"], {
    cwd: repoPath,
    env: gitEnv(),
    timeoutMs: 15_000,
  });
  if (headRes.exitCode !== 0) {
    throw new Error(`git rev-parse HEAD failed (${headRes.exitCode}): ${headRes.stderr.trim()}`);
  }
  const fullSha = headRes.stdout.trim();
  if (!/^[0-9a-f]{40}$/i.test(fullSha)) {
    throw new Error(`Unexpected HEAD SHA: ${fullSha}`);
  }

  // Omit -l so sparse/blobless partial clones never lazy-fetch excluded blobs.
  const treeRes = await spawnSafe(gitExe, [...gitBaseArgs, "ls-tree", "-r", "--full-tree", "-z", fullSha], {
    cwd: repoPath,
    env: gitEnv(),
    timeoutMs: 30_000,
    captureRawStdout: true,
    maxStdoutBytes: 16 * 1024 * 1024,
  });
  if (treeRes.exitCode !== 0) {
    throw new Error(`git ls-tree failed (${treeRes.exitCode}): ${treeRes.stderr.trim()}`);
  }
  if (treeRes.stdoutTruncated) {
    throw new Error(`git ls-tree output exceeded 16 MB cap for ${targetId}; refusing silently truncated manifest.`);
  }

  const entries = [];
  const omittedFiles = [];
  const candidates = [];
  const rawEntries = treeRes.stdout.toString("utf8").split("\0").filter(Boolean);

  for (const row of rawEntries) {
    const tabIdx = row.indexOf("\t");
    if (tabIdx === -1) continue;
    const meta = row.slice(0, tabIdx).trim().split(/\s+/);
    const relPath = row.slice(tabIdx + 1).replace(/\\/g, "/");
    if (meta.length < 3) continue;
    const [mode, type, oid] = meta;

    if (mode === "120000") {
      omittedFiles.push({ logicalPath: relPath, reason: "symlink_skipped", bytes: 0 });
      continue;
    }
    if (mode === "160000" || type === "commit") {
      omittedFiles.push({ logicalPath: relPath, reason: "submodule_skipped", bytes: 0 });
      continue;
    }
    if (type !== "blob") continue;

    if (/[\r\n\x00-\x1f]/.test(relPath)) {
      omittedFiles.push({ logicalPath: relPath.replace(/[\r\n\x00-\x1f]+/g, " "), reason: "unsafe_path_skipped", bytes: 0 });
      continue;
    }

    const base = path.posix.basename(relPath);
    const ext = path.posix.extname(relPath).toLowerCase();
    const isRootLicense = !relPath.includes("/") && LICENSE_FILE_RE.test(base);
    if (SENSITIVE_FILE_RE.test(base) || SENSITIVE_EXT_RE.test(base)) {
      omittedFiles.push({ logicalPath: relPath, reason: "sensitive_file_skipped", bytes: 0 });
      continue;
    }
    if (LOCKFILES.has(base.toLowerCase())) {
      omittedFiles.push({ logicalPath: relPath, reason: "lockfile_skipped", bytes: 0 });
      continue;
    }
    if (BINARY_EXTS.has(ext)) {
      omittedFiles.push({ logicalPath: relPath, reason: "binary_ext_skipped", bytes: 0 });
      continue;
    }
    if (!ext && !SAFE_EXTENSIONLESS_RE.test(base)) {
      omittedFiles.push({ logicalPath: relPath, reason: "extensionless_skipped", bytes: 0 });
      continue;
    }
    if (ext && !TEXT_EXTS.has(ext) && !LICENSE_FILE_RE.test(base)) {
      omittedFiles.push({ logicalPath: relPath, reason: "unsupported_ext_skipped", bytes: 0 });
      continue;
    }
    candidates.push({ logicalPath: relPath, oid, priority: classifyPriority(relPath), isRootLicense });
  }

  if (candidates.length > 0) {
    const batchRes = await spawnSafe(gitExe, [...gitBaseArgs, "cat-file", "--batch-check"], {
      cwd: repoPath,
      env: gitEnv(),
      stdinText: candidates.map((c) => c.oid).join("\n") + "\n",
      timeoutMs: 30_000,
      maxStdoutBytes: 16 * 1024 * 1024,
    });
    if (batchRes.exitCode !== 0) {
      throw new Error(`git cat-file --batch-check failed (${batchRes.exitCode}): ${batchRes.stderr.trim()}`);
    }
    if (batchRes.stdoutTruncated) {
      throw new Error(`git cat-file --batch-check output exceeded 16 MB cap for ${targetId}; refusing truncated sizes.`);
    }
    const batchLines = batchRes.stdout.split(/\r?\n/);
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const line = (batchLines[i] || "").trim();
      const parts = line.split(/\s+/);
      if (parts.length < 3 || parts[1] !== "blob") {
        omittedFiles.push({ logicalPath: c.logicalPath, reason: "sparse_not_fetched", bytes: 0 });
        continue;
      }
      const size = Number.parseInt(parts[2], 10) || 0;
      const cap = c.isRootLicense ? Math.max(maxFileBytes, ROOT_LICENSE_MAX_BYTES) : maxFileBytes;
      if (size > cap) {
        omittedFiles.push({ logicalPath: c.logicalPath, reason: "file_over_cap", bytes: size });
        continue;
      }
      entries.push({ logicalPath: c.logicalPath, oid: c.oid, size, priority: c.priority });
    }
  }

  // Partition into docs/licenses/manifests vs code/scripts vs other config/data
  const docQueue = [];
  const codeQueue = [];
  const otherQueue = [];
  for (const e of entries) {
    if (isDocLikeEntry(e.logicalPath, e.priority)) {
      docQueue.push(e);
    } else if (isCodeEntry(e.logicalPath)) {
      codeQueue.push({ ...e, codeRank: rankCodeEntry(e.logicalPath) });
    } else {
      otherQueue.push(e);
    }
  }
  docQueue.sort((a, b) => a.priority - b.priority || a.logicalPath.localeCompare(b.logicalPath));
  codeQueue.sort((a, b) => a.codeRank - b.codeRank || a.logicalPath.localeCompare(b.logicalPath));
  otherQueue.sort((a, b) => a.priority - b.priority || a.logicalPath.localeCompare(b.logicalPath));

  const docSoftCap = Math.floor(maxPacketBytes * docBudgetRatio);
  const codeSoftCap = maxPacketBytes - docSoftCap;
  const files = [];
  const manifestLicenseClaims = [];
  const rootLicenseFiles = [];
  const deferred = [];
  let usedBytes = 0;
  let docBytes = 0;
  let codeBytes = 0;

  async function tryInclude(entry, bucket, softCap) {
    const isRootLicense = entry.priority === 0;
    if (!isRootLicense && usedBytes + entry.size > maxPacketBytes) {
      omittedFiles.push({ logicalPath: entry.logicalPath, reason: "packet_byte_cap", bytes: entry.size });
      return false;
    }
    if (!isRootLicense && softCap !== null) {
      const bUsed = bucket === "doc" ? docBytes : codeBytes;
      if (bUsed + entry.size > softCap) {
        deferred.push({ entry, bucket });
        return false;
      }
    }
    const blobRes = await spawnSafe(gitExe, [...gitBaseArgs, "cat-file", "-p", entry.oid], {
      cwd: repoPath,
      env: gitEnv(),
      timeoutMs: 15_000,
      captureRawStdout: true,
      maxStdoutBytes: (entry.priority === 0 ? Math.max(maxFileBytes, ROOT_LICENSE_MAX_BYTES) : maxFileBytes) + 1024,
    });
    if (blobRes.exitCode !== 0 || blobRes.stdoutTruncated) {
      omittedFiles.push({ logicalPath: entry.logicalPath, reason: "blob_read_failed", bytes: entry.size });
      return false;
    }
    if (isBinaryBuffer(blobRes.stdout)) {
      omittedFiles.push({ logicalPath: entry.logicalPath, reason: "binary_content_skipped", bytes: entry.size });
      return false;
    }
    const text = blobRes.stdout.toString("utf8");
    const lines = text.replace(/\r\n/g, "\n").split("\n");
    const sha256 = crypto.createHash("sha256").update(blobRes.stdout).digest("hex");

    const base = path.posix.basename(entry.logicalPath);
    const isRoot = !entry.logicalPath.includes("/");
    if (isRoot && LICENSE_FILE_RE.test(base)) {
      rootLicenseFiles.push({
        logicalPath: entry.logicalPath,
        detectedSpdx: fingerprintLicenseText(text),
        sha256,
      });
    }
    if (isRoot && MANIFEST_NAMES.has(base.toLowerCase())) {
      const claim = extractManifestLicense(entry.logicalPath, text);
      if (claim) manifestLicenseClaims.push(claim);
    }

    files.push({
      logicalPath: entry.logicalPath,
      oid: entry.oid,
      sha256,
      bytes: blobRes.stdout.length,
      lineCount: lines.length,
      bucket,
      text,
      lines,
    });
    usedBytes += blobRes.stdout.length;
    if (bucket === "doc") docBytes += blobRes.stdout.length;
    else if (bucket === "code") codeBytes += blobRes.stdout.length;
    return true;
  }

  for (const e of docQueue) await tryInclude(e, "doc", docSoftCap);
  for (const e of codeQueue) await tryInclude(e, "code", codeSoftCap);
  // Spill remaining budget into deferred code first, then deferred docs, then other config/data
  deferred.sort((a, b) => (a.bucket === "code" ? 0 : 1) - (b.bucket === "code" ? 0 : 1));
  for (const d of deferred) await tryInclude(d.entry, d.bucket, null);
  for (const e of otherQueue) await tryInclude(e, "other", null);

  // Keep packet file ordering deterministic for hashing/prompts
  files.sort((a, b) => classifyPriority(a.logicalPath) - classifyPriority(b.logicalPath) || a.logicalPath.localeCompare(b.logicalPath));

  const licenseCheck = {
    status: rootLicenseFiles.length > 0
      ? "verified_file"
      : manifestLicenseClaims.length > 0
        ? "manifest_claim_only"
        : "none_found",
    rootLicenseFiles,
    manifestLicenseClaims,
  };

  const approvedPaths = files.map((f) => f.logicalPath);
  const digestInput = JSON.stringify({
    targetId,
    fullSha,
    files: files.map((f) => ({ p: f.logicalPath, h: f.sha256 })),
  });
  const packetDigest = crypto.createHash("sha256").update(digestInput).digest("hex");

  const omittedByReason = {};
  for (const o of omittedFiles) {
    omittedByReason[o.reason] = (omittedByReason[o.reason] || 0) + 1;
  }

  return {
    targetId,
    fullSha,
    packetDigest,
    totalBytes: usedBytes,
    totalTreeEntries: rawEntries.length,
    approvedPaths,
    files,
    omittedFiles,
    omittedByReason,
    licenseCheck,
  };
}

/**
 * Render an in-memory packet object into canonical line-numbered text.
 */
export function formatPacketForPrompt(packet, nonce) {
  const header = [
    `PACKET_TARGET_ID: ${packet.targetId}`,
    `PACKET_FULL_SHA: ${packet.fullSha}`,
    `PACKET_DIGEST: ${packet.packetDigest}`,
    `PACKET_NONCE: ${nonce}`,
    `LICENSE_CHECK_STATUS: ${packet.licenseCheck.status}`,
    `INCLUDED_FILES: ${packet.files.length}`,
    `OMITTED_FILES: ${packet.omittedFiles.length}`,
    "",
  ];
  const body = [];
  const safePath = (p) => String(p || "").replace(/[\r\n]+/g, " ");
  for (const f of packet.files) {
    body.push(`=== FILE: ${safePath(f.logicalPath)} (${f.lineCount} lines, ${f.bytes} bytes) ===`);
    for (let i = 0; i < f.lines.length; i++) {
      body.push(`${i + 1}: ${f.lines[i]}`);
    }
    body.push("");
  }
  if (packet.omittedFiles.length > 0) {
    body.push("=== OMITTED_FILES_MANIFEST ===");
    for (const o of packet.omittedFiles.slice(0, 60)) {
      body.push(`- ${safePath(o.logicalPath)} (${o.reason}, ${o.bytes} bytes)`);
    }
    if (packet.omittedFiles.length > 60) {
      body.push(`- ... (${packet.omittedFiles.length - 60} more omitted files)`);
    }
  }
  return [...header, ...body].join("\n");
}
