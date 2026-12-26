import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const checker = join(dirname(fileURLToPath(import.meta.url)), "check-mcp-hygiene.mjs");

function withTempRepo(fn) {
  const dir = mkdtempSync(join(tmpdir(), "gm-mcp-hygiene-"));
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

function runCheck(repo) {
  const r = spawnSync(process.execPath, [checker, "--repo", repo, "--json"], { encoding: "utf8" });
  return { status: r.status, body: JSON.parse(r.stdout) };
}

test("clean relative config and disabled companion plugin pass", () => {
  withTempRepo((dir) => {
    write(dir, "vendor/tool/index.js", "");
    write(
      dir,
      ".kiro/settings/mcp.json",
      JSON.stringify({ mcpServers: { tool: { command: "node", args: ["./vendor/tool/index.js"] } } }),
    );
    write(
      dir,
      ".codex/config.toml",
      '[mcp_servers.tool]\ncommand = "node"\nargs = ["./vendor/tool/index.js"]\n',
    );
    write(dir, "plugins/sample-mcp/plugin.json", JSON.stringify({ name: "sample-mcp", disabled: true }));
    const res = runCheck(dir);
    assert.equal(res.status, 0);
    assert.equal(res.body.findings.length, 0);
  });
});

test("flags hardcoded OS paths, temp paths, and missing relative entrypoints", () => {
  withTempRepo((dir) => {
    write(
      dir,
      ".kiro/settings/mcp.json",
      JSON.stringify({
        mcpServers: {
          win: { command: "node", args: ["D:/code/repo/vendor/index.js"] },
          mac: { command: "node", args: ["/Users/example/tool/index.js"] },
          tmp: { command: "python", args: ["-m", "bridge", "--dir", "/var/folders/ab/T/bridge"] },
          miss: { command: "node", args: ["./vendor/missing/index.js"] },
        },
      }),
    );
    const res = runCheck(dir);
    assert.equal(res.status, 1);
    const rules = new Set(res.body.findings.map((f) => `${f.rule}:${f.server}`));
    assert.ok(rules.has("hardcoded-abs-path:win"));
    assert.ok(rules.has("hardcoded-abs-path:mac"));
    assert.ok(rules.has("temp-path:tmp"));
    assert.ok(rules.has("missing-entrypoint:miss"));
  });
});

test("flags divergent duplicate server definitions and non-disabled companion plugin", () => {
  withTempRepo((dir) => {
    write(dir, ".mcp.json", JSON.stringify({ mcpServers: { demo: { command: "uvx", args: ["demo==1.0"] } } }));
    write(dir, ".kiro/settings/mcp.json", JSON.stringify({ mcpServers: { demo: { command: "uvx", args: ["demo==2.0"] } } }));
    write(dir, "plugins/extra-mcp/plugin.json", JSON.stringify({ name: "extra-mcp" }));
    const res = runCheck(dir);
    assert.equal(res.status, 1);
    const rules = new Set(res.body.findings.map((f) => f.rule));
    assert.ok(rules.has("divergent-duplicate"));
    assert.ok(rules.has("companion-not-disabled"));
  });
});
