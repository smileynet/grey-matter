// Shared test-fixture helpers for cross-platform Windows/POSIX compatibility.
// Directory links use NTFS junctions on win32 (no Developer Mode or admin required);
// genuine file-symlink cases probe capability once and skip with a named reason on EPERM/EACCES.

import {
  chmodSync, lstatSync, mkdtempSync, readdirSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const DIR_LINK_TYPE = process.platform === "win32" ? "junction" : "dir";

/** Create a directory symlink (an NTFS junction on win32, which needs no symlink privilege). */
export function symlinkDir(target, linkPath) {
  if (process.platform === "win32") {
    symlinkSync(resolve(dirname(linkPath), target), linkPath, "junction");
  } else {
    symlinkSync(target, linkPath, "dir");
  }
}

const RETRYABLE_CLEANUP = new Set(["EPERM", "EBUSY", "ENOTEMPTY", "EACCES", "EMFILE"]);

function sleepMs(ms) {
  if (ms > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function removeTreeOnce(targetPath) {
  let stat;
  try {
    stat = lstatSync(targetPath);
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    if (process.platform === "win32" && !stat.isSymbolicLink()) {
      try { chmodSync(targetPath, 0o666); } catch { /* best effort */ }
    }
    try {
      unlinkSync(targetPath);
    } catch (error) {
      if (process.platform === "win32" && (error?.code === "EPERM" || error?.code === "EISDIR")) {
        rmdirSync(targetPath);
      } else {
        throw error;
      }
    }
    return;
  }
  for (const entry of readdirSync(targetPath)) removeTreeOnce(join(targetPath, entry));
  if (process.platform === "win32") {
    try { chmodSync(targetPath, 0o777); } catch { /* best effort */ }
  }
  rmdirSync(targetPath);
}

/**
 * Recursively remove a fixture directory with retries for Windows handle/AV locks.
 * Clears read-only bits and unlinks junctions directly; on final failure, warns with
 * the retained path instead of throwing unless `warn: false`.
 */
export function removeTree(targetPath, { maxRetries = 5, retryDelay = 200, warn = true, onWarn = null } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      removeTreeOnce(targetPath);
      return { ok: true };
    } catch (error) {
      if (error?.code === "ENOENT") return { ok: true };
      lastError = error;
      if (!RETRYABLE_CLEANUP.has(error?.code) || attempt === maxRetries) break;
      sleepMs(retryDelay);
    }
  }
  const message = `Temporary directory cleanup failed; retained ${targetPath}: ${lastError?.message ?? lastError}`;
  if (!warn) throw lastError;
  if (onWarn) onWarn(message);
  else process.stderr.write(`warning: ${message}\n`);
  return { ok: false, retained: targetPath, error: lastError };
}

/** Probe whether file symlink creation works once in a fresh temp dir; catches EPERM/EACCES. */
export function probeFileSymlink(create = symlinkSync) {
  const dir = mkdtempSync(join(tmpdir(), "gm-symlink-probe-"));
  const target = join(dir, "target.txt");
  const link = join(dir, "link.txt");
  try {
    writeFileSync(target, "probe\n");
    create(target, link, "file");
    return true;
  } catch (error) {
    if (error?.code === "EPERM" || error?.code === "EACCES") return false;
    throw error;
  } finally {
    removeTree(dir);
  }
}

let cachedFileSymlink;

/** Memoized capability check: true on POSIX, probed once on win32. */
export function canCreateFileSymlink() {
  if (process.platform !== "win32") return true;
  if (cachedFileSymlink === undefined) cachedFileSymlink = probeFileSymlink();
  return cachedFileSymlink;
}

/** Return a skip reason for node:test when genuine file symlinks cannot be created, or false when supported. */
export function fileSymlinkSkipReason(supported = canCreateFileSymlink()) {
  return supported ? false : "Windows host lacks file-symlink privilege (Developer Mode off)";
}
