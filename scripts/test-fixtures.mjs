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

/** Recursively remove a fixture directory, clearing win32 read-only bits and unlinking junctions directly. */
export function removeTree(path) {
  let stat;
  try {
    stat = lstatSync(path);
  } catch {
    return;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    if (process.platform === "win32") {
      try { chmodSync(path, 0o666); } catch { /* best effort */ }
    }
    try {
      unlinkSync(path);
    } catch (error) {
      if (process.platform === "win32" && (error?.code === "EPERM" || error?.code === "EISDIR")) {
        rmdirSync(path);
      } else {
        throw error;
      }
    }
    return;
  }
  for (const entry of readdirSync(path)) removeTree(join(path, entry));
  if (process.platform === "win32") {
    try { chmodSync(path, 0o777); } catch { /* best effort */ }
  }
  rmdirSync(path);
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
