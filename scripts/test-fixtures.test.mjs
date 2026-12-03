import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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

test("removeTree deletes read-only files and dangling directory links", () => {
  const root = mkdtempSync(join(tmpdir(), "gm-test-fixtures-rm-"));
  const readonlyFile = join(root, "loose-object");
  writeFileSync(readonlyFile, "immutable\n");
  chmodSync(readonlyFile, 0o444);
  const deadLink = join(root, "dangling");
  symlinkDir(join(root, "absent-target"), deadLink);
  const result = removeTree(root, { maxRetries: 1, retryDelay: 10 });
  assert.deepEqual(result, { ok: true });
  assert.equal(existsSync(root), false);
});

test("removeTree warns with the retained path instead of throwing when a directory stays locked", {
  skip: process.platform !== "win32" && "Windows holds an exclusive lock on a child process cwd",
}, async () => {
  const locked = mkdtempSync(join(tmpdir(), "gm-test-fixtures-locked-"));
  const ready = join(locked, "ready");
  const holder = spawn(process.execPath, ["-e", `
    const fs = require("node:fs");
    process.chdir(${JSON.stringify(locked)});
    fs.writeFileSync(${JSON.stringify(ready)}, "ready");
    setInterval(() => {}, 1000);
  `], { stdio: "ignore" });
  try {
    const deadline = Date.now() + 5000;
    while (!existsSync(ready) && Date.now() < deadline) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
    assert.ok(existsSync(ready), "precondition: child acquired cwd lock");
    const warnings = [];
    const result = removeTree(locked, { maxRetries: 1, retryDelay: 20, onWarn: (msg) => warnings.push(msg) });
    assert.equal(result.ok, false);
    assert.equal(result.retained, locked);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes(locked), warnings[0]);
  } finally {
    holder.kill();
    await once(holder, "exit");
    removeTree(locked, { maxRetries: 5, retryDelay: 50 });
  }
});
