import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkToolDescriptionCap, copyDirManual, findUnknownParams, levenshtein } from "./lib/mcp-guard-utils.mjs";

test("checkToolDescriptionCap enforces strict < 2,048 chars", () => {
  const ok = checkToolDescriptionCap([{ name: "ok_tool", description: "x".repeat(2047) }]);
  assert.equal(ok.ok, true);
  assert.equal(ok.maxObserved, 2047);

  const exactLimit = checkToolDescriptionCap([{ name: "edge_tool", description: "x".repeat(2048) }]);
  assert.equal(exactLimit.ok, false);
  assert.equal(exactLimit.violations[0].name, "edge_tool");

  const bloated = checkToolDescriptionCap([{ name: "bloated_tool", description: "x".repeat(2150) }]);
  assert.equal(bloated.ok, false);
  assert.equal(bloated.violations[0].length, 2150);
});

test("findUnknownParams catches nested typos (levenshtein <= 2) and truncated keys (word_overlap)", () => {
  assert.equal(levenshtein("parent", "parent_path"), 5);
  assert.equal(levenshtein("save_ptha", "save_path"), 2);
  assert.equal(levenshtein("parnt_path", "parent_path"), 1);

  const schema = {
    parent_path: true,
    options: {
      save_path: true,
      depth: true,
    },
  };
  const issues = findUnknownParams(
    { parent: "/root", options: { save_ptha: "out.png", depth: 2 } },
    schema,
  );
  assert.equal(issues.length, 2);
  assert.deepEqual(issues[0], { path: "parent", hint: { key: "parent_path", overlap: 1, via: "word_overlap" } });
  assert.deepEqual(issues[1], { path: "options.save_ptha", hint: { key: "save_path", dist: 2, via: "levenshtein" } });
});

test("levenshtein bounded rolling-row and findUnknownParams handle long keys without quadratic memory (M3)", () => {
  assert.equal(levenshtein("abcdef", "abcxef", 2), 1);
  assert.equal(levenshtein("abcdef", "abxyef", 2), 2);
  assert.equal(levenshtein("abcdef", "xyzdef", 2), 3);
  assert.equal(levenshtein("a", "abcdef", 2), 3);
  assert.equal(levenshtein("", "", 2), 0);
  assert.equal(levenshtein("ab", "", 2), 2);
  assert.equal(levenshtein("abc", "", 2), 3);

  const longKey = "x".repeat(50_000);
  const schema = { save_path: true, parent_path: true, depth: true };
  const issues = findUnknownParams({ [longKey]: 1 }, schema);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].hint, null);
});

test("copyDirManual preserves bytes across Windows non-ASCII nested directories", () => {
  const root = mkdtempSync(join(tmpdir(), "gm-manual-copy-"));
  try {
    const src = join(root, "src", "tëst_ゲ");
    const nested = join(src, "sub_α");
    mkdirSync(nested, { recursive: true });
    const payload = Buffer.from("clean-room non-ASCII payload 日本語 αβγ\n", "utf8");
    const srcFile = join(nested, "payload.txt");
    writeFileSync(srcFile, payload);

    const dst = join(root, "dst", "tëst_ゲ");
    copyDirManual(src, dst);
    const dstFile = join(dst, "sub_α", "payload.txt");
    const srcHash = createHash("sha256").update(readFileSync(srcFile)).digest("hex");
    const dstHash = createHash("sha256").update(readFileSync(dstFile)).digest("hex");
    assert.equal(dstHash, srcHash);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
