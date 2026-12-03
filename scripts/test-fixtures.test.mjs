import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  DIR_LINK_TYPE, fileSymlinkSkipReason, probeFileSymlink, removeTree, symlinkDir,
} from "./test-fixtures.mjs";

test("symlinkDir creates directory links for live and dangling targets without privilege", (t) => {
  const root = mkdtempSync(join(tmpdir(), "gm-test-fixtures-dir-"));
  t.after(() => removeTree(root));
  const target = join(root, "target");
  mkdirSync(target);
  writeFileSync(join(target, "note.txt"), "hello\n");
  const liveLink = join(root, "live-link");
  symlinkDir(target, liveLink);
  assert.ok(lstatSync(liveLink).isSymbolicLink());
  assert.equal(readFileSync(join(liveLink, "note.txt"), "utf8"), "hello\n");

  const missing = join(root, "does-not-exist");
  const deadLink = join(root, "dead-link");
  symlinkDir(missing, deadLink);
  assert.ok(lstatSync(deadLink).isSymbolicLink());
  assert.equal(existsSync(deadLink), false);
  assert.equal(DIR_LINK_TYPE, process.platform === "win32" ? "junction" : "dir");
});

test("probeFileSymlink returns true on success, false on EPERM/EACCES, and rethrows unexpected errors", () => {
  assert.equal(probeFileSymlink(() => {}), true);
  for (const code of ["EPERM", "EACCES"]) {
    assert.equal(probeFileSymlink(() => {
      const err = new Error(`simulated ${code}`);
      err.code = code;
      throw err;
    }), false);
  }
  assert.throws(() => probeFileSymlink(() => {
    const err = new Error("disk full");
    err.code = "ENOSPC";
    throw err;
  }), /disk full/);
});

test("fileSymlinkSkipReason returns false when supported and a named reason when unavailable", () => {
  assert.equal(fileSymlinkSkipReason(true), false);
  const reason = fileSymlinkSkipReason(false);
  assert.equal(typeof reason, "string");
  assert.match(reason, /Windows|Developer Mode|symlink/i);
});
