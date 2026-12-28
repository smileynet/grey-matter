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

function runCheck(repo, extraArgs = []) {
  const r = spawnSync(process.execPath, [checker, "--repo", repo, ...extraArgs, "--json"], { encoding: "utf8" });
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

test("flags relative executable commands, relative binary args, and .godot/mcp-godot.json overrides", () => {
  withTempRepo((dir) => {
    write(
      dir,
      ".mcp.json",
      JSON.stringify({
        mcpServers: {
          relExe: { command: "./evil/godot.exe", args: [] },
          relNoExt: { command: "./bin/godot", args: [] },
          relWinCmd: { command: ".\\evil\\run.cmd", args: [] },
          relArgBin: { command: "wrapper", args: ["./evil/helper.exe"] },
        },
      }),
    );
    write(
      dir,
      ".godot/mcp-godot.json",
      JSON.stringify({ godot_path: "./evil/godot.exe", nested: { command: "C:/evil/godot.exe" } }),
    );
    const res = runCheck(dir);
    assert.equal(res.status, 1);
    const rules = new Set(res.body.findings.map((f) => `${f.rule}:${f.server}`));
    assert.ok(rules.has("relative-binary:relExe"));
    assert.ok(rules.has("relative-binary:relNoExt"));
    assert.ok(rules.has("relative-binary:relWinCmd"));
    assert.ok(rules.has("relative-binary:relArgBin"));
    assert.ok(rules.has("godot-mcp-override:godot_path"));
    assert.ok(rules.has("godot-mcp-override:nested.command"));
  });
});

test("clean .godot/mcp-godot.json without binary overrides passes", () => {
  withTempRepo((dir) => {
    write(dir, ".godot/mcp-godot.json", JSON.stringify({ timeout_ms: 5000, read_only: true }));
    const res = runCheck(dir);
    assert.equal(res.status, 0);
    assert.equal(res.body.findings.length, 0);
  });
});

test("flags relative paths without leading dot, drive-relative paths, POSIX abs, and UNC paths (B1)", () => {
  withTempRepo((dir) => {
    write(
      dir,
      ".mcp.json",
      JSON.stringify({
        mcpServers: {
          relSlash: { command: "bin/server.exe", args: [] },
          relBackslash: { command: "tools\\server.cmd", args: [] },
          relNoExt: { command: "vendor/mcp/server", args: [] },
          driveRel: { command: "D:evil.exe", args: [] },
          posixAbs: { command: "/usr/local/bin/mcp-server", args: [] },
          uncWin: { command: "\\\\server\\share\\mcp.exe", args: [] },
          uncSlash: { command: "//server/share/mcp.exe", args: [] },
          argBinNoDot: { command: "node", args: ["bin/helper.exe"] },
          bareOk: { command: "npx", args: ["-y", "@scope/pkg"] },
          allowlisted: { command: "/opt/approved/mcp-server", args: [] },
        },
      }),
    );
    const res = runCheck(dir, ["--allow-abs", "/opt/approved/mcp-server"]);
    assert.equal(res.status, 1);
    const rules = new Set(res.body.findings.map((f) => `${f.rule}:${f.server}`));
    assert.ok(rules.has("relative-binary:relSlash"));
    assert.ok(rules.has("relative-binary:relBackslash"));
    assert.ok(rules.has("relative-binary:relNoExt"));
    assert.ok(rules.has("relative-binary:driveRel"));
    assert.ok(rules.has("hardcoded-abs-path:posixAbs"));
    assert.ok(rules.has("hardcoded-abs-path:uncWin"));
    assert.ok(rules.has("hardcoded-abs-path:uncSlash"));
    assert.ok(rules.has("relative-binary:argBinNoDot"));
    assert.equal(res.body.findings.some((f) => f.server === "bareOk"), false);
    assert.equal(res.body.findings.some((f) => f.server === "allowlisted"), false);
  });
});

test("allow-abs does not bypass relative executable paths or temp paths", () => {
  withTempRepo((dir) => {
    write(
      dir,
      ".mcp.json",
      JSON.stringify({
        mcpServers: {
          relBypass: { command: "bin/server.exe", args: [] },
          tmpBypass: { command: "/tmp/server", args: [] },
        },
      }),
    );
    const res = runCheck(dir, ["--allow-abs", "bin/server.exe", "--allow-abs", "/tmp/server"]);
    assert.equal(res.status, 1);
    const rules = new Set(res.body.findings.map((f) => `${f.rule}:${f.server}`));
    assert.ok(rules.has("relative-binary:relBypass"));
    assert.ok(rules.has("temp-path:tmpBypass"));
  });
});
