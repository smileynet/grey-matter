import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { scanSkills } from "./check-skill-sanitation.mjs";

function withTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), "gm-skill-san-"));
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function write(root, rel, content) {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content, "utf8");
}

test("repo skills/ passes sanitation check cleanly", () => {
  const findings = scanSkills();
  assert.deepEqual(findings, []);
});

test("catches bidi/zero-width unicode, non-home abs paths, and prose raw HTML vectors", () => {
  withTempDir((dir) => {
    write(
      dir,
      "engineering/bad/SKILL.md",
      [
        "---",
        "name: bad",
        "description: seeded fixture",
        "---",
        "Hidden bidi\u202Econtrol here",
        "Zero width\u200Bspace here",
        "Windows path: D:\\code\\secret\\repo",
        "POSIX path: /Users/alice/project",
        "Bad prose: <script>alert(1)</script>",
      ].join("\n"),
    );
    const findings = scanSkills(dir);
    const rules = new Set(findings.map((f) => f.rule));
    assert.ok(rules.has("bidi-or-zw-unicode"));
    assert.ok(rules.has("hardcoded-abs-path"));
    assert.ok(rules.has("raw-html-vector"));
    assert.equal(findings.filter((f) => f.rule === "bidi-or-zw-unicode").length, 2);
    assert.equal(findings.filter((f) => f.rule === "hardcoded-abs-path").length, 2);
    assert.equal(findings.filter((f) => f.rule === "raw-html-vector").length, 1);
  });
});

test("does not false-positive on .mjs templates, fenced code blocks, or portable placeholders", () => {
  withTempDir((dir) => {
    write(
      dir,
      "productivity/clean/SKILL.md",
      [
        "---",
        "name: clean",
        "description: safe template skill",
        "---",
        "Clone lives at `~/code/skills` or `<writing-workspace>/notes`.",
        "```html",
        "<script>console.log('example inside fence')</script>",
        "```",
        "Placeholder path: /Users/<name>/project",
        "Inline code placeholder: `bash -n <script>`",
      ].join("\n"),
    );
    write(
      dir,
      "productivity/clean/scripts/render.mjs",
      "const onError = () => {};\nexport const html = '<script>/* template */</script>';\n",
    );
    const findings = scanSkills(dir);
    assert.deepEqual(findings, []);
  });
});

test("catches symlinks and NTFS directory junctions inside skills/", () => {
  withTempDir((dir) => {
    const outside = mkdtempSync(join(tmpdir(), "gm-skill-outside-"));
    try {
      mkdirSync(join(dir, "engineering"), { recursive: true });
      const linkPath = join(dir, "engineering", "escaped-link");
      symlinkSync(outside, linkPath, process.platform === "win32" ? "junction" : "dir");
      const findings = scanSkills(dir);
      assert.equal(findings.length, 1);
      assert.equal(findings[0].rule, "symlink-or-reparse");
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

test("tracks exact fence delimiter and length so nested fences cannot hide HTML vectors (H6)", () => {
  withTempDir((dir) => {
    write(
      dir,
      "engineering/nested/SKILL.md",
      [
        "---",
        "name: nested",
        "description: nested fence regression fixture",
        "---",
        "````markdown",
        "```html",
        "<script>safeExample()</script>",
        "```",
        "````",
        "<script>evilAfterFourBacktick()</script>",
        "~~~markdown",
        "```html",
        "<script>safeInsideTilde()</script>",
        "```",
        "~~~",
        "<img src=x onerror=evilAfterTilde()>",
      ].join("\n"),
    );
    const findings = scanSkills(dir);
    assert.equal(findings.length, 2);
    assert.deepEqual(
      findings.map((f) => [f.rule, f.line]),
      [
        ["raw-html-vector", 10],
        ["raw-html-vector", 16],
      ],
    );
  });
});
