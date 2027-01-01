#!/usr/bin/env node
// Regression tests for deploy.mjs (proposal 08): the foreign-skill safety contract
// (ticket 26), the plugin dual-deploy guards (tickets 62, 210), and root selection.
//
// Run: node --test scripts/deploy.test.mjs
//
// These tests NEVER touch a real harness skill root. Each test builds an
// isolated throwaway root under the OS temp dir, runs the installer against it
// with --root, and asserts on the filesystem + manifest. The installer is
// driven as a subprocess (its functions aren't exported), which is exactly the
// surface a user hits.

import { createHash } from "node:crypto";
import { test, before, after, afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync,
  readdirSync, chmodSync, cpSync, linkSync, lstatSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, delimiter } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { symlinkDir, removeTree } from "./test-fixtures.mjs";
import { machineBinding, resolveKirocrewBin, runKirocrew } from "./deploy.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const PACK_VERSION = JSON.parse(readFileSync(join(HERE, "..", ".claude-plugin", "plugin.json"), "utf8")).version;
const SKILL_COUNT = readdirSync(join(dirname(HERE), "skills"), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile() && entry.name === "SKILL.md").length;
const INSTALLER = join(HERE, "deploy.mjs");
const MANIFEST_NAME = ".installed-by-grey-matter.json";

function smallPack(home) {
  const pack = join(home, "source"), skill = join(pack, "skills", "example");
  mkdirSync(skill, { recursive: true });
  mkdirSync(join(pack, ".claude-plugin"));
  writeFileSync(join(pack, ".claude-plugin/plugin.json"), JSON.stringify({ name: "example", version: "1.0.0" }));
  writeFileSync(join(skill, "SKILL.md"), "---\nname: example\ndescription: Fixture\n---\nRead [reference](../../AGENTS.md).\n");
  writeFileSync(join(pack, "AGENTS.md"), "Reference only.\n");
  return pack;
}

test("agy reference guidance stays inert and its rewritten link resolves", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "package");
    const r = runWithEnv(["agy", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.equal(existsSync(join(out, "AGENTS.md")), false);
    const markdown = readFileSync(join(out, "skills/example/SKILL.md"), "utf8");
    const link = markdown.match(/\[reference\]\(([^)]+)\)/)[1];
    assert.equal(readFileSync(join(out, "skills/example", link), "utf8"), "Reference only.\n");
    assert.equal(existsSync(join(out, "rules")), false);
  } finally { removeTree(sb.home); }
});

test("rerunning a deploy preserves current roots and repairs a changed output", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), dest = join(sb.home, "dest");
    const args = ["--pack", pack, "--root", dest];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    const manifest = join(dest, ".installed-by-example.json");
    const before = readFileSync(manifest, "utf8");
    const repeat = runWithEnv(args, sb.env);
    assert.equal(repeat.status, 0, repeat.stdout);
    assert.match(repeat.stdout, /up to date/);
    assert.equal(readFileSync(manifest, "utf8"), before);
    const output = join(dest, "example/SKILL.md");
    writeFileSync(output, "changed outside installer");
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.match(readFileSync(output, "utf8"), /name: example/);
    rmSync(output);
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.ok(existsSync(output));
    writeFileSync(join(pack, "AGENTS.md"), "Updated reference.\n");
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.equal(readFileSync(join(dest, ".resources-example/AGENTS.md"), "utf8"), "Updated reference.\n");
  } finally { removeTree(sb.home); }
});

test("package validation failure leaves every installed root untouched", { skip: process.platform === "win32" }, () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const pack = smallPack(sb.home);
    mkdirSync(join(sb.home, ".gemini"));
    const cli = join(sb.home, "bin/agy");
    writeFileSync(cli, `#!${process.execPath}\nif (process.argv.includes("--version")) process.exit(0);\nconsole.error("fixture package rejected"); process.exit(1);\n`);
    chmodSync(cli, 0o755);
    const result = runWithEnv(["--pack", pack], sb.env);
    assert.notEqual(result.status, 0, result.stdout);
    assert.equal(existsSync(join(sb.home, ".kiro/skills/example")), false);
  } finally { removeTree(sb.home); }
});

test("an Antigravity retry skips an already-current owned plugin", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "package");
    const args = ["agy", "install", "--pack", pack, "--out", out];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    const builtAt = lstatSync(join(out, "plugin.json")).mtimeMs;
    const repeat = runWithEnv(args, sb.env);
    assert.equal(repeat.status, 0, repeat.stdout);
    assert.match(repeat.stdout, /agy plugin example is up to date/);
    assert.equal(lstatSync(join(out, "plugin.json")).mtimeMs, builtAt);
    writeFileSync(join(sb.home, ".gemini/config/plugins/example/skills/example/SKILL.md"), "edited");
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.match(readFileSync(join(sb.home, ".gemini/config/plugins/example/skills/example/SKILL.md"), "utf8"), /name: example/);
  } finally { removeTree(sb.home); }
});

test("agy build packages logo, suggestedPrompts, agyHooks, and agyRules when declared", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "package");
    mkdirSync(join(pack, ".claude-plugin", "hooks"), { recursive: true });
    mkdirSync(join(pack, ".claude-plugin", "agy-rules"), { recursive: true });
    writeFileSync(join(pack, ".claude-plugin", "icon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>\n");
    writeFileSync(join(pack, ".claude-plugin", "agy-hooks.json"), JSON.stringify({ "demo-start": { SessionStart: [{ type: "command", command: "node ./hooks/start.mjs" }] } }) + "\n");
    writeFileSync(join(pack, ".claude-plugin", "hooks", "start.mjs"), "#!/usr/bin/env node\n");
    writeFileSync(join(pack, ".claude-plugin", "agy-rules", "tickets.md"), "---\ntrigger: glob\nglobs: \".tickets/*.md\"\n---\nUse tkt close.\n");
    const manifest = JSON.parse(readFileSync(join(pack, ".claude-plugin", "plugin.json"), "utf8"));
    manifest.metadata = {
      deploy: {
        agySuggestedPrompts: ["Show ready tickets"],
        agyHooks: { manifest: ".claude-plugin/agy-hooks.json", files: [".claude-plugin/hooks/start.mjs"] },
        agyRules: [".claude-plugin/agy-rules/tickets.md"],
      },
    };
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify(manifest, null, 2));
    const res = runWithEnv(["agy", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(res.status, 0, res.stdout);
    const built = JSON.parse(readFileSync(join(out, "plugin.json"), "utf8"));
    assert.equal(built.logo, "assets/logo.svg");
    assert.deepEqual(built.suggestedPrompts, ["Show ready tickets"]);
    assert.ok(existsSync(join(out, "assets/logo.svg")));
    assert.ok(existsSync(join(out, "hooks.json")));
    assert.ok(existsSync(join(out, "hooks/start.mjs")));
    assert.ok(existsSync(join(out, "rules/tickets.md")));
  } finally { removeTree(sb.home); }
});

test("portfolio validates later packages before updating the first pack", { skip: process.platform === "win32" }, () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const first = smallPack(sb.home), second = smallPack(join(sb.home, "later"));
    writeFileSync(join(second, ".claude-plugin/plugin.json"), JSON.stringify({ name: "other", version: "1.0.0" }));
    writeFileSync(join(second, "skills/example/SKILL.md"), "---\nname: peer\ndescription: Fixture\n---\n");
    // Different skill names avoid a real portfolio collision masking the validation check.
    const old = join(second, "skills/example"), peer = join(second, "skills/peer");
    cpSync(old, peer, { recursive: true }); rmSync(old, { recursive: true });
    mkdirSync(join(sb.home, ".gemini"));
    const cli = join(sb.home, "bin/agy");
    writeFileSync(cli, `#!${process.execPath}\nif (process.argv.includes("--version")) process.exit(0);\nif (process.argv.includes("install")) throw Error("unexpected install");\nif (process.argv.some(a => a.includes("later"))) { console.error("later package rejected"); process.exit(1); }\n`);
    chmodSync(cli, 0o755);
    const portfolio = join(sb.home, "packs.json");
    writeFileSync(portfolio, JSON.stringify({ packs: [{ name: "example", path: first }, { name: "other", path: second }] }));
    const result = runWithEnv(["--pack", first, "--portfolio", portfolio], sb.env);
    assert.notEqual(result.status, 0, result.stdout);
    assert.match(result.stdout, /later package rejected/);
    assert.equal(existsSync(join(sb.home, ".kiro/skills/example")), false);
  } finally { removeTree(sb.home); }
});

test("a current Codex plugin is observed without another refresh; cache drift requires refresh", () => {
  const sb = homeSandbox({ harnesses: ["codex"], codex: true });
  try {
    const pack = smallPack(sb.home), cached = join(sb.home, "current-cache");
    const manifest = { name: "grey-matter", version: PACK_VERSION, skills: "./skills/" };
    writeFileSync(join(pack, ".claude-plugin/plugin.json"), JSON.stringify(manifest));
    mkdirSync(join(pack, ".codex-plugin"));
    writeFileSync(join(pack, ".codex-plugin/plugin.json"), JSON.stringify(manifest));
    // Untracked and history folders must not reach the folder Codex copies whole (#319).
    for (const dir of [".git", ".references", ".scratch"]) { mkdirSync(join(pack, dir)); writeFileSync(join(pack, dir, "private.txt"), "no\n"); }
    const staged = join(pack, "dist", "local-plugin"), log = join(sb.home, "codex-calls.jsonl");
    const from = (path) => ({ ...sb.env, TEST_PACK: pack, TEST_PLUGIN_LIST: JSON.stringify({ installed: [{ pluginId: "grey-matter@grey-matter", enabled: true, installedPath: cached, source: { source: "local", path } }] }) });
    const moved = runWithEnv(["--pack", pack, "--no-agy"], from(pack));
    assert.equal(moved.status, 0, moved.stdout);
    assert.deepEqual(readFileSync(log, "utf8").trim().split("\n").map(JSON.parse), [
      ["plugin", "list", "--marketplace", "grey-matter", "--json"],
      ["plugin", "marketplace", "remove", "grey-matter"], ["plugin", "marketplace", "add", staged], ["plugin", "add", "grey-matter@grey-matter", "--json"]]);
    assert.deepEqual(readdirSync(staged).sort(), [".claude-plugin", ".codex-plugin", "AGENTS.md", "skills"]);
    rmSync(log);
    cpSync(staged, cached, { recursive: true });
    const env = from(staged);
    const result = runWithEnv(["--pack", pack, "--no-agy"], env);
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /Codex plugin grey-matter@grey-matter is up to date/);
    assert.ok(readFileSync(log, "utf8").trim().split("\n").map(JSON.parse).every((args) => args[1] === "list"));
    rmSync(join(cached, "skills/example/SKILL.md"));
    assert.equal(runWithEnv(["--pack", pack, "--no-agy"], env).status, 0);
    assert.ok(readFileSync(log, "utf8").trim().split("\n").map(JSON.parse).some((args) => args[1] === "add"));
  } finally { removeTree(sb.home); }
});

let root;

function runInstaller(args) {
  // Returns { stdout, status }. Never throws on nonzero exit — we assert on it.
  try {
    const stdout = execFileSync("node", [INSTALLER, ...args], {
      encoding: "utf8",
    });
    return { stdout, status: 0 };
  } catch (e) {
    return { stdout: (e.stdout || "") + (e.stderr || ""), status: e.status ?? 1 };
  }
}

function readManifest() {
  const p = join(root, MANIFEST_NAME);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8"));
}

// A foreign skill the installer does NOT own: a same-named directory a user
// installed from elsewhere. We use a name that collides with a real grey-matter
// skill so the installer's installOne() will try to write it.
const FOREIGN_NAME = "orient";
const FOREIGN_SENTINEL = "FOREIGN - installed by someone else, must not be touched\n";

function seedForeignSkill() {
  const dest = join(root, FOREIGN_NAME);
  mkdirSync(dest, { recursive: true });
  writeFileSync(join(dest, "SKILL.md"), FOREIGN_SENTINEL);
}

function foreignIntact() {
  const p = join(root, FOREIGN_NAME, "SKILL.md");
  return existsSync(p) && readFileSync(p, "utf8") === FOREIGN_SENTINEL;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "gm-installer-test-"));
});

afterEach(() => {
  // beforeEach makes a fresh root for every test, so each one is removed after its test.
  if (root && existsSync(root)) removeTree(root);
});

test("refused foreign destination is absent from the written manifest (AC1)", () => {
  seedForeignSkill();
  const r = runInstaller(["install", "--root", root]);
  assert.equal(r.status, 0, "install should not hard-fail on a refused foreign dir");

  const manifest = readManifest();
  assert.ok(manifest, "a manifest should be written");
  assert.ok(
    !manifest.installed.includes(FOREIGN_NAME),
    `refused "${FOREIGN_NAME}" must NOT be recorded as owned, got: ${JSON.stringify(manifest.installed)}`,
  );
});

test("repeat install then uninstall leave a refused foreign dir byte-for-byte intact (AC2)", () => {
  seedForeignSkill();
  runInstaller(["install", "--root", root]); // 1st: refuses foreign
  assert.ok(foreignIntact(), "foreign dir intact after first install");

  runInstaller(["install", "--root", root]); // 2nd: must still refuse, not adopt+clobber
  assert.ok(foreignIntact(), "foreign dir intact after second install");

  runInstaller(["uninstall", "--root", root]); // must not remove a dir it never owned
  assert.ok(foreignIntact(), "foreign dir intact after uninstall");
});

test("forced replacement is the only path that replaces a foreign dir (AC3)", () => {
  seedForeignSkill();
  runInstaller(["install", "--root", root]);
  assert.ok(foreignIntact(), "without --force, foreign dir is preserved");

  const r = runInstaller(["install", "--force", "--root", root]);
  assert.equal(r.status, 0);
  assert.ok(!foreignIntact(), "with --force, the foreign dir is replaced by ours");
  // And now it IS owned, so uninstall should remove it.
  const manifest = readManifest();
  assert.ok(manifest.installed.includes(FOREIGN_NAME), "forced skill is now owned");
});

test("a clean install into an empty root owns what it installed and uninstall removes only those (AC4 happy path)", () => {
  // No foreign seed. Install, then uninstall, and confirm the root is left clean
  // of our skills but the manifest accounting is correct throughout.
  const r1 = runInstaller(["install", "--root", root]);
  assert.equal(r1.status, 0);
  const manifest = readManifest();
  assert.ok(manifest.installed.length > 0, "installed something");
  assert.ok(manifest.installed.includes("orient"), "orient is among installed");
  // Every recorded skill exists on disk.
  for (const name of manifest.installed) {
    assert.ok(existsSync(join(root, name, "SKILL.md")), `${name} present on disk`);
  }

  const r2 = runInstaller(["uninstall", "--root", root]);
  assert.equal(r2.status, 0);
  assert.ok(!existsSync(join(root, MANIFEST_NAME)), "manifest removed on uninstall");
  assert.ok(!existsSync(join(root, "orient")), "owned skill removed on uninstall");
});

test("an unrelated foreign dir (no name collision) is never touched (AC2 corollary)", () => {
  const bystander = join(root, "someone-elses-skill");
  mkdirSync(bystander, { recursive: true });
  writeFileSync(join(bystander, "SKILL.md"), "bystander\n");

  runInstaller(["install", "--root", root]);
  runInstaller(["uninstall", "--root", root]);

  assert.ok(
    existsSync(join(bystander, "SKILL.md")),
    "an unrelated foreign dir must survive install+uninstall",
  );
});

// --- Dual-deploy guard: a Claude plugin install means no copies where Claude reads ---
// Each case uses its own temp tree: a fake plugins dir (CLAUDE_CODE_PLUGIN_CACHE_DIR)
// holding installed_plugins.json, and temp roots named like real harness roots.
function dualSandbox({ plugin }) {
  const { home: base, env } = homeSandbox();
  const plugins = join(base, "plugins");
  mkdirSync(plugins, { recursive: true });
  const ids = plugin ? { [plugin]: [{ scope: "user", version: PACK_VERSION }] } : {};
  writeFileSync(join(plugins, "installed_plugins.json"), JSON.stringify({ version: 2, plugins: ids }));
  return { base, env: { ...env, CLAUDE_CODE_PLUGIN_CACHE_DIR: plugins, CODEX_HOME: join(base, ".codex") } };
}

function runWithEnv(args, env) {
  try {
    return { stdout: execFileSync("node", [INSTALLER, ...args], { encoding: "utf8", env }), status: 0 };
  } catch (e) {
    return { stdout: (e.stdout || "") + (e.stderr || ""), status: e.status ?? 1 };
  }
}

test("plugin installed: a .claude/skills root is skipped and nothing is copied", () => {
  const { base, env } = dualSandbox({ plugin: "grey-matter@grey-matter" });
  try {
    const claudeRoot = join(base, ".claude", "skills");
    const r = runWithEnv(["--root", claudeRoot], env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /skipped: Claude plugin grey-matter@grey-matter is installed/);
    assert.ok(!existsSync(join(claudeRoot, "orient")), "no skill copied into a root Claude reads");
  } finally { removeTree(base); }
});

test("plugin installed: earlier copies are removed, a foreign dir is left alone", () => {
  const { base, env } = dualSandbox({ plugin: null });
  const claudeRoot = join(base, ".claude", "skills");
  try {
    assert.equal(runWithEnv(["--root", claudeRoot], env).status, 0); // copies, no plugin yet
    assert.ok(existsSync(join(claudeRoot, "orient")), "precondition: copy installed");
    mkdirSync(join(claudeRoot, "someone-elses"), { recursive: true });
    writeFileSync(join(env.CLAUDE_CODE_PLUGIN_CACHE_DIR, "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "grey-matter@grey-matter": [{}] } }));
    const r = runWithEnv(["--root", claudeRoot], env);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(!existsSync(join(claudeRoot, "orient")), "our earlier copy removed");
    assert.ok(!existsSync(join(claudeRoot, MANIFEST_NAME)), "our manifest removed");
    assert.ok(existsSync(join(claudeRoot, "someone-elses")), "foreign dir untouched");
  } finally { removeTree(base); }
});

test("plugin installed: a project .agents/skills root is skipped too", () => {
  const { base, env } = dualSandbox({ plugin: "grey-matter@grey-matter" });
  try {
    const projectRoot = join(base, "proj", ".agents", "skills");
    const r = runWithEnv(["--root", projectRoot], env);
    assert.match(r.stdout, /skipped: Claude plugin/);
    assert.ok(!existsSync(join(projectRoot, "orient")));
  } finally { removeTree(base); }
});

test("plugin installed: roots Claude doesn't read still install; --allow-dual overrides", () => {
  const { base, env } = dualSandbox({ plugin: "grey-matter@grey-matter" });
  try {
    const kiroRoot = join(base, ".kiro", "skills");
    assert.equal(runWithEnv(["--root", kiroRoot], env).status, 0);
    assert.ok(existsSync(join(kiroRoot, "orient")), "non-Claude root unaffected by the guard");
    const claudeRoot = join(base, ".claude", "skills");
    assert.equal(runWithEnv(["--root", claudeRoot, "--allow-dual"], env).status, 0);
    assert.ok(existsSync(join(claudeRoot, "orient")), "--allow-dual copies anyway");
  } finally { removeTree(base); }
});


test("Codex plugin removes owned copies, preserves foreign skills, and honors disable/override", () => {
  const { base, env } = dualSandbox({ plugin: null });
  try {
    const root = join(base, ".codex", "skills");
    const config = join(base, ".codex", "config.toml");
    assert.equal(runWithEnv(["--root", root], env).status, 0);
    mkdirSync(join(root, "foreign"));
    writeFileSync(config, '[plugins."grey-matter@grey-matter"]\nenabled = true\n');
    const skipped = runWithEnv(["--root", root], env);
    assert.equal(skipped.status, 0, skipped.stdout);
    assert.match(skipped.stdout, /skipped: Codex plugin/);
    assert.ok(!existsSync(join(root, "orient")));
    assert.ok(existsSync(join(root, "foreign")));
    assert.equal(runWithEnv(["--root", root, "--allow-dual"], env).status, 0);
    assert.ok(existsSync(join(root, "orient")));
    writeFileSync(config, '[plugins."grey-matter@grey-matter"]\nenabled = false\n');
    assert.equal(runWithEnv(["--root", root], env).status, 0);
    assert.ok(existsSync(join(root, "orient")));
    writeFileSync(config, '[plugins."grey-matter@grey-matter"]\nenabled = true\n');
    const shared = join(base, ".agents", "skills");
    assert.match(runWithEnv(["--root", shared], env).stdout, /skipped: Codex plugin/);
  } finally { removeTree(base); }
});

test("ZCode plugin installed: a --root the harness reads is skipped", () => {
  const sb = homeSandbox({ harnesses: ["zcode"], zcode: true });
  try {
    const root = join(sb.home, ".zcode", "skills");
    const r = runWithEnv(["--root", root], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /skipped: ZCode plugin grey-matter@grey-matter is installed/);
    assert.ok(!existsSync(join(root, "orient")), "no skill copied into a root ZCode reads");
  } finally { removeTree(sb.home); }
});

test("ZCode plugin is the harness's copy in root selection; explicit false means bare copies", () => {
  const sb = homeSandbox({ harnesses: ["kiro", "zcode"], zcode: true });
  try {
    const r = runWithEnv([], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /zcode\s+<- ZCode plugin grey-matter@grey-matter/);
    assert.ok(sb.has(".kiro/skills"), "kiro keeps its own copies");
    assert.ok(!sb.has(".zcode/skills"), "nothing copied where the plugin is ZCode's copy");
    writeFileSync(join(sb.home, ".zcode", "cli", "config.json"),
      JSON.stringify({ plugins: { enabledPlugins: { "grey-matter@grey-matter": false } } }));
    const disabled = runWithEnv([], sb.env);
    assert.equal(disabled.status, 0, disabled.stdout);
    assert.ok(sb.has(".zcode/skills"), "a disabled plugin means ZCode gets bare copies again");
  } finally { removeTree(sb.home); }
});

test("audit: counts a ZCode plugin's cached skills when reporting duplicates", () => {
  const sb = homeSandbox({ harnesses: ["zcode"], zcode: true });
  try {
    const shared = join(sb.home, ".agents", "skills");
    mkdirSync(join(shared, "compass"), { recursive: true });
    writeFileSync(join(shared, "compass", "SKILL.md"), "---\nname: compass\ndescription: stray duplicate\n---\n");
    const r = runWithEnv(["audit"], sb.env);
    assert.match(r.stdout, /zcode sees 1 skill\(s\) twice: compass \(plugin grey-matter@grey-matter/);
  } finally { removeTree(sb.home); }
});

test("refreshZcode: marketplace+plugin update via the CLI, superseded cache dirs pruned; absent CLI skips cleanly", () => {
  const sb = homeSandbox({ harnesses: ["zcode"], zcode: true });
  try {
    const skipped = runWithEnv([], sb.env);
    assert.equal(skipped.status, 0, skipped.stdout);
    assert.match(skipped.stdout, /zcode CLI not found.*plugin refresh skipped/);
    const log = join(sb.home, "zcode-calls.jsonl");
    const cli = join(sb.home, "zcode-cli.cjs");
    writeFileSync(cli, `#!${process.execPath}
require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify(process.argv.slice(2)) + "\\n");
`);
    const base = join(sb.home, ".zcode", "cli", "plugins", "cache", "grey-matter", "grey-matter");
    mkdirSync(join(base, "0.0.1"), { recursive: true });
    const refreshed = runWithEnv([], { ...sb.env, ZCODE_CLI: cli });
    assert.equal(refreshed.status, 0, refreshed.stdout);
    assert.match(refreshed.stdout, /refreshing ZCode plugin grey-matter@grey-matter/);
    assert.deepEqual(readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)),
      [["plugins", "marketplace", "update", "grey-matter"], ["plugins", "update", "grey-matter@grey-matter"], ["plugins", "enable", "grey-matter@grey-matter"]]);
    assert.deepEqual(readdirSync(base).sort(), [PACK_VERSION], "only the newest cache dir remains");
    const fail = join(sb.home, "zcode-cli-fail.cjs");
    writeFileSync(fail, `#!${process.execPath}
process.exit(1);
`);
    const refused = runWithEnv([], { ...sb.env, ZCODE_CLI: fail });
    assert.equal(refused.status, 0, refused.stdout);
    assert.match(refused.stdout, /ZCode plugin refresh did not finish/);
    assert.match(refused.stdout, /installed \d+ skills\.\n\nstill on an older copy:\n  ZCode \(grey-matter\): its refresh did not finish\n    node [^\n]*\n$/);
    assert.match(refused.stdout, /node .*zcode-cli-fail\.cjs plugins marketplace update grey-matter && node .* plugins update grey-matter@grey-matter/);
  } finally { removeTree(sb.home); }
});

test("refreshZcode: falls back to app-server --stdio when CLI rejects plugins marketplace", () => {
  const sb = homeSandbox({ harnesses: ["zcode"], zcode: true });
  try {
    const log = join(sb.home, "zcode-rpc-calls.jsonl");
    const cli = join(sb.home, "zcode-cli-subset.cjs");
    writeFileSync(cli, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "plugins" && args[1] === "marketplace") {
  process.stderr.write("Unknown plugins command: marketplace\\n");
  process.exit(1);
}
if (args[0] === "app-server" && args[1] === "--stdio") {
  const msg = JSON.parse(fs.readFileSync(0, "utf8").trim());
  fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ method: msg.method, params: msg.params }) + "\\n");
  process.stdout.write(JSON.stringify({ id: msg.id, result: { diagnostics: [] } }) + "\\n");
  process.exit(0);
}
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(args) + "\\n");
`);
    const base = join(sb.home, ".zcode", "cli", "plugins", "cache", "grey-matter", "grey-matter");
    mkdirSync(join(base, "0.0.1"), { recursive: true });
    const refreshed = runWithEnv([], { ...sb.env, ZCODE_CLI: cli });
    assert.equal(refreshed.status, 0, refreshed.stdout);
    assert.match(refreshed.stdout, /refreshing ZCode plugin grey-matter@grey-matter/);
    assert.doesNotMatch(refreshed.stdout, /ZCode plugin refresh did not finish/);
    const calls = readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    const packDir = dirname(HERE);
    assert.deepEqual(calls, [
      { method: "plugins/marketplace/update", params: { workspace: { workspacePath: packDir, workspaceKey: packDir }, marketplace: "grey-matter" } },
      { method: "plugins/update", params: { workspace: { workspacePath: packDir, workspaceKey: packDir }, pluginId: "grey-matter@grey-matter" } },
      ["plugins", "enable", "grey-matter@grey-matter"],
    ]);
    assert.deepEqual(readdirSync(base).sort(), [PACK_VERSION], "only the newest cache dir remains");

    // A marketplace still registered from the whole checkout is moved to the staged folder.
    writeFileSync(join(sb.home, ".zcode", "cli", "plugins", "known_marketplaces.json"),
      JSON.stringify({ version: 1, marketplaces: [{ id: "grey-matter", source: { source: "directory", path: packDir } }] }));
    rmSync(log);
    assert.equal(runWithEnv([], { ...sb.env, ZCODE_CLI: cli }).status, 0);
    assert.deepEqual(JSON.parse(readFileSync(log, "utf8").split("\n")[0]),
      { method: "plugins/marketplace/add", params: { workspace: { workspacePath: packDir, workspaceKey: packDir }, source: join(packDir, "dist", "local-plugin") } });

    const cliErr = join(sb.home, "zcode-cli-rpc-err.cjs");
    writeFileSync(cliErr, `#!${process.execPath}
const fs = require("node:fs");
const args = process.argv.slice(2);
if (args[0] === "plugins" && args[1] === "marketplace") {
  process.stderr.write("Unknown plugins command: marketplace\\n");
  process.exit(1);
}
if (args[0] === "app-server" && args[1] === "--stdio") {
  const msg = JSON.parse(fs.readFileSync(0, "utf8").trim());
  process.stdout.write(JSON.stringify({ id: msg.id, error: { code: -32000, message: "boom" } }) + "\\n");
  process.exit(0);
}
`);
    const failed = runWithEnv([], { ...sb.env, ZCODE_CLI: cliErr });
    assert.equal(failed.status, 0, failed.stdout);
    assert.match(failed.stdout, /ZCode plugin refresh did not finish \(boom\)/);
    assert.match(failed.stdout, /still on an older copy:\n  ZCode \(grey-matter\): its refresh did not finish\n    node [^\n]*deploy\.mjs\n$/);
    assert.doesNotMatch(failed.stdout, /plugins marketplace update/);
  } finally { removeTree(sb.home); }
});

test("zcodePlugin: a cache hit with no config entry is coverage only when the CLI reports it enabled", () => {
  const sb = homeSandbox({ harnesses: ["zcode"], zcode: true });
  try {
    writeFileSync(join(sb.home, ".zcode", "cli", "config.json"), JSON.stringify({ plugins: { enabledPlugins: {} } }));
    const absent = runWithEnv([], sb.env); // sandbox ZCODE_CLI points at a missing file
    assert.equal(absent.status, 0, absent.stdout);
    assert.ok(sb.has(".zcode/skills"), "no entry and no CLI verdict: bare copies carry the pack");

    const cli = join(sb.home, "zcode-cli.cjs");
    writeFileSync(cli, `#!${process.execPath}
console.log("- grey-matter@grey-matter [disabled]");
`);
    rmSync(join(sb.home, ".zcode", "skills"), { recursive: true, force: true });
    const disabled = runWithEnv([], { ...sb.env, ZCODE_CLI: cli });
    assert.equal(disabled.status, 0, disabled.stdout);
    assert.ok(sb.has(".zcode/skills"), "CLI reports [disabled]: bare copies carry the pack");

    writeFileSync(cli, `#!${process.execPath}
console.log("- grey-matter@grey-matter [enabled]");
`);
    rmSync(join(sb.home, ".zcode", "skills"), { recursive: true, force: true });
    const enabled = runWithEnv([], { ...sb.env, ZCODE_CLI: cli });
    assert.equal(enabled.status, 0, enabled.stdout);
    assert.match(enabled.stdout, /zcode\s+<- ZCode plugin grey-matter@grey-matter/);
    assert.ok(!sb.has(".zcode/skills"), "a CLI-verified enabled plugin is the coverage");
  } finally { removeTree(sb.home); }
});

let winNodeDir = null;
let winNodeCopy = null;
function sharedWinNodeExe() {
  if (!winNodeCopy) {
    winNodeDir = mkdtempSync(join(tmpdir(), "gm-node-bin-"));
    winNodeCopy = join(winNodeDir, "node.exe");
    cpSync(process.execPath, winNodeCopy);
  }
  return winNodeCopy;
}
function linkOrCopyExe(src, dest) {
  try { linkSync(src, dest); }
  catch { cpSync(src, dest); }
}
after(() => { if (winNodeDir) removeTree(winNodeDir); });

// --- Root selection with no --root: a fake HOME holding the harness dirs -----------------
// HOME (and USERPROFILE) point at a temp tree, so the real harness roots are never read or
// written. Plugin state comes from the fake ~/.claude/plugins and ~/.codex/config.toml.
function homeSandbox({ harnesses = [], claude = false, codex = false, zcode = false } = {}) {
  const home = mkdtempSync(join(tmpdir(), "gm-home-"));
  mkdirSync(join(home, ".config/grey-matter"), {recursive:true});
  writeFileSync(join(home, ".config/grey-matter/antigravity.json"),
    JSON.stringify({classification:"personal", binding:machineBinding()}));
  const dirs = { kiro: ".kiro", codex: ".codex", claude: ".claude", opencode: join(".config", "opencode"), zcode: ".zcode" };
  for (const h of harnesses) mkdirSync(join(home, dirs[h]), { recursive: true });
  if (claude) {
    mkdirSync(join(home, ".claude", "plugins"), { recursive: true });
    writeFileSync(join(home, ".claude", "plugins", "installed_plugins.json"),
      JSON.stringify({ version: 2, plugins: { "grey-matter@grey-matter": [{}] } }));
  }
  if (codex) {
    mkdirSync(join(home, ".codex"), { recursive: true });
    writeFileSync(join(home, ".codex", "config.toml"), '[plugins."grey-matter@grey-matter"]\nenabled = true\n');
  }
  if (zcode) {
    const cli = join(home, ".zcode", "cli");
    mkdirSync(cli, { recursive: true });
    writeFileSync(join(cli, "config.json"), JSON.stringify({ plugins: { enabledPlugins: { "grey-matter@grey-matter": true } } }));
    const cached = join(cli, "plugins", "cache", "grey-matter", "grey-matter", PACK_VERSION);
    mkdirSync(join(cached, ".claude-plugin"), { recursive: true });
    cpSync(join(HERE, "..", "skills"), join(cached, "skills"), { recursive: true });
    cpSync(join(HERE, "..", ".claude-plugin", "plugin.json"), join(cached, ".claude-plugin", "plugin.json"));
  }
  if (codex) {
  const cached = join(home, ".codex", "plugins", "cache", "grey-matter", "grey-matter", PACK_VERSION);
  mkdirSync(join(cached, ".codex-plugin"), { recursive: true });
  cpSync(join(HERE, "..", "skills"), join(cached, "skills"), { recursive: true });
  cpSync(join(HERE, "..", ".codex-plugin", "plugin.json"), join(cached, ".codex-plugin", "plugin.json"));
  }
  // Fake CLIs keep plugin observations offline and away from real user state.
  const bin = join(home, "bin");
  mkdirSync(bin);
  const cli = join(bin, process.platform === "win32" ? "codex.exe" : "codex");
  const script = process.platform === "win32" ? join(bin, "codex.cjs") : cli;
  writeFileSync(script, `#!${process.execPath}
const fs = require("node:fs");
const path = require("node:path");
if (process.platform !== "win32" || ["codex.exe", "claude.exe"].includes(path.basename(process.execPath).toLowerCase())) {
const home = process.env.HOME;
const pack = process.env.TEST_PACK;
const args = process.platform === "win32" ? [path.basename(process.argv[1]), ...process.argv.slice(2)] : process.argv.slice(2);
if (args[0] === "--version") process.exit(0);
const harness = path.basename(process.platform === "win32" ? process.execPath : process.argv[1]).startsWith("claude") ? "claude" : "codex";
fs.appendFileSync(path.join(home, harness + "-calls.jsonl"), JSON.stringify(args) + "\\n");
if (harness === "claude") {
  if (process.env.TEST_CLAUDE_FAIL) process.exit(1);
  if (args.join(" ") !== "plugin list --json") throw Error("unexpected Claude mutation");
  console.log(process.env.TEST_CLAUDE_PLUGIN_LIST || JSON.stringify([{id: "grey-matter@grey-matter", enabled: true, installPath: path.join(home, "old-cache"), readFromFolder: pack, folderVersion: ${JSON.stringify(PACK_VERSION)}}]));
  process.exit(0);
}
if (args[1] === "list") {
  console.log(process.env.TEST_PLUGIN_LIST || JSON.stringify({installed: [{pluginId: "grey-matter@grey-matter", name: "grey-matter", marketplaceName: "grey-matter", version: ${JSON.stringify(PACK_VERSION)}, enabled: true, source: {source: "local", path: process.env.TEST_PLUGIN_SOURCE || pack}}]}));
} else {
  if (process.env.TEST_REFRESH_FAIL) process.exit(1);
  const dest = path.join(home, "plugin-cache");
  fs.rmSync(dest, {recursive: true, force: true});
  fs.cpSync(path.join(pack, "skills"), dest, {recursive: true});
  console.log(JSON.stringify({installedPath: dest}));
}
process.exit(0);
}
`);
  // Windows execFile needs a native executable; hard-link one shared node.exe copy per test
  // run to avoid copying ~180 MB of new .exe files into %TEMP% on every sandbox.
  if (process.platform === "win32") {
    linkOrCopyExe(sharedWinNodeExe(), cli);
    linkOrCopyExe(sharedWinNodeExe(), join(bin, "claude.exe"));
  } else {
    chmodSync(cli, 0o755);
    cpSync(cli, join(bin, "claude"));
  }
  const env = { ...process.env, HOME: home, USERPROFILE: home, PATH: bin + delimiter + dirname(process.execPath), TEST_PACK: dirname(HERE) };
  if (process.platform === "win32") env.NODE_OPTIONS = `--require ${JSON.stringify(script.replaceAll("\\", "/"))}`;
  delete env.CODEX_HOME;
  delete env.CLAUDE_CODE_PLUGIN_CACHE_DIR;
  delete env.KIROCREW_HOME; // a Kiro Crew session exports its own; the sandbox HOME decides
  delete env.KIROCREW_BIN;
  delete env.DSH_HOME;
  delete env.QWEN_HOME;
  delete env.KIMI_CODE_HOME;
  env.ZCODE_CLI = join(home, "zcode-cli-absent"); // hermetic even on a Mac carrying the real app
  return { home, env, has: (rel) => existsSync(join(home, rel, "orient", "SKILL.md")) };
}

test("default roots: each harness gets one copy; OpenCode is served by ~/.claude/skills", () => {
  const sb = homeSandbox({ harnesses: ["kiro", "codex", "claude", "opencode"] });
  try {
    const r = runWithEnv(["--no-agy"], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(sb.has(".kiro/skills") && sb.has(".codex/skills") && sb.has(".claude/skills"));
    assert.ok(!sb.has(".agents/skills"), "no shared copy: Codex and OpenCode would see it twice");
    assert.ok(!sb.has(".config/opencode/skills"), "OpenCode already reads ~/.claude/skills");
  } finally { removeTree(sb.home); }
});

test("install removes dead links into this pack's checkout, in used and unused roots, and keeps every other link", () => {
  const sb = homeSandbox({ harnesses: ["kiro", "codex", "claude"] });
  try {
    const repo = join(HERE, "..");
    const link = (root, name, target) => { mkdirSync(join(sb.home, root), { recursive: true }); symlinkDir(target, join(sb.home, root, name)); return join(sb.home, root, name); };
    const deadInUsed = link(".kiro/skills", "tkt", join(repo, "skills", "tkt-split-away"));
    const deadInUnused = link(".agents/skills", "old-name", join(repo, "skills", "renamed-away"));
    const foreignDead = link(".kiro/skills", "elsewhere", join(sb.home, "no-such-dir"));
    const liveIntoPack = link(".kiro/skills", "compass-alias", join(repo, "skills", "meta", "compass"));

    const dry = runWithEnv(["--no-agy", "--dry-run"], sb.env);
    assert.equal(dry.status, 0, dry.stdout);
    assert.match(dry.stdout, /dead link tkt/);
    assert.ok(lstatSync(deadInUsed).isSymbolicLink(), "dry run removes nothing");

    const r = runWithEnv(["--no-agy"], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /remove  dead link tkt -> .*tkt-split-away/);
    assert.match(r.stdout, /remove  dead link old-name -> .*renamed-away/);
    for (const gone of [deadInUsed, deadInUnused]) assert.equal(lstatSync(gone, { throwIfNoEntry: false }), undefined, gone);
    assert.ok(lstatSync(foreignDead).isSymbolicLink(), "a dead link outside the pack is not provably ours");
    assert.ok(lstatSync(liveIntoPack).isSymbolicLink(), "a live link is not a leftover");
  } finally { removeTree(sb.home); }
});

test("default roots: plugins count as the copy, and stale copies are taken back", () => {
  const sb = homeSandbox({ harnesses: ["kiro", "codex", "claude", "opencode"] });
  try {
    // An earlier install, the old way: a copy in the shared root, plus a foreign dir there.
    assert.equal(runWithEnv(["--root", join(sb.home, ".agents", "skills")], sb.env).status, 0);
    mkdirSync(join(sb.home, ".agents", "skills", "someone-elses"));
    assert.equal(runWithEnv(["--no-agy"], sb.env).status, 0);
    assert.ok(!sb.has(".agents/skills"), "shared copy removed once each harness has its own");

    const withPlugins = homeSandbox({ harnesses: ["kiro", "opencode"], claude: true, codex: true });
    try {
      const r = runWithEnv(["--no-agy"], withPlugins.env);
      assert.equal(r.status, 0, r.stdout);
      assert.match(r.stdout, /claude\s+<- Claude plugin grey-matter@grey-matter/);
      assert.ok(!withPlugins.has(".claude/skills") && !withPlugins.has(".codex/skills"));
      assert.ok(withPlugins.has(".config/opencode/skills"), "OpenCode falls back to its own root");
      assert.ok(withPlugins.has(".kiro/skills"));
    } finally { removeTree(withPlugins.home); }
    assert.ok(existsSync(join(sb.home, ".agents", "skills", "someone-elses")), "foreign dir untouched");
  } finally { removeTree(sb.home); }
});

test("default roots: prefer the own root on an equal-cost shared-root choice", () => {
  // Both Codex roots are verified; its own root wins the deterministic tie.
  const sb = homeSandbox({ harnesses: ["codex"] });
  try {
    assert.equal(runWithEnv(["--no-agy"], sb.env).status, 0);
    assert.ok(sb.has(".codex/skills") && !sb.has(".agents/skills"));
  } finally { removeTree(sb.home); }
});

test("default roots: no known harness falls back to the shared ~/.agents/skills", () => {
  const sb = homeSandbox();
  try {
    assert.equal(runWithEnv(["--no-agy"], sb.env).status, 0);
    assert.ok(sb.has(".agents/skills"));
  } finally { removeTree(sb.home); }
});

test("agy: with ~/.gemini present and no agy CLI, the plugin is packaged and copied", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    mkdirSync(join(sb.home, ".gemini", "config", "plugins"), { recursive: true });
    const out = join(sb.home, "agy-out");
    const r = runWithEnv(["agy", "install", "--out", out], sb.env);
    assert.equal(r.status, 0, r.stdout);
    const dest = join(sb.home, ".gemini", "config", "plugins", "grey-matter");
    assert.equal(JSON.parse(readFileSync(join(dest, "plugin.json"), "utf8")).name, "grey-matter");
    assert.ok(existsSync(join(dest, "skills", "orient", "SKILL.md")));
    const wrap = join(dest, "skills", "wrap-session");
    for (const path of ["../../docs/agents/doc-conventions.md", "../../docs/agents/maintenance-skills.md", "../../.references/README.md"]) {
      assert.ok(existsSync(join(wrap, path)), `packaged wrap-session resource: ${path}`);
    }
    assert.match(readFileSync(join(wrap, "SKILL.md"), "utf8"), /\]\(\.\.\/\.\.\/docs\/agents\/doc-conventions\.md\)/);
    assert.ok(existsSync(join(dest, "docs", "agents", "report-format.md")), "transitive documentation link is included");
  } finally { removeTree(sb.home); }
});

test("agy: without the CLI, a foreign same-named plugin directory or link is refused and kept", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const plugins = join(sb.home, ".gemini", "config", "plugins");
    const dest = join(plugins, "grey-matter");
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, "plugin.json"), '{"name":"grey-matter","note":"someone else\'s"}\n');
    let r = runWithEnv(["agy", "install", "--out", join(sb.home, "agy-out")], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /refused .*grey-matter.*--force/);
    assert.equal(readFileSync(join(dest, "plugin.json"), "utf8"), '{"name":"grey-matter","note":"someone else\'s"}\n');
    assert.equal(existsSync(join(dest, "skills")), false);

    rmSync(dest, { recursive: true });
    const elsewhere = join(sb.home, "linked-plugin");
    mkdirSync(elsewhere);
    writeFileSync(join(elsewhere, "keep.txt"), "keep\n");
    symlinkDir(elsewhere, dest);
    r = runWithEnv(["agy", "install", "--out", join(sb.home, "agy-out")], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /refused .*grey-matter.*--force/);
    assert.ok(lstatSync(dest).isSymbolicLink(), "the link is kept");
    assert.equal(readFileSync(join(elsewhere, "keep.txt"), "utf8"), "keep\n");
  } finally { removeTree(sb.home); }
});

test("agy: without the CLI, the deployer replaces only its own earlier copy, or anything with --force", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const dest = join(sb.home, ".gemini", "config", "plugins", "grey-matter");
    mkdirSync(dirname(dest), { recursive: true });
    const out = join(sb.home, "agy-out");
    assert.equal(runWithEnv(["agy", "install", "--out", out], sb.env).status, 0);
    writeFileSync(join(dest, "stale.txt"), "from an older deploy\n");
    const again = runWithEnv(["agy", "install", "--out", out], sb.env);
    assert.equal(again.status, 0, again.stdout);
    assert.doesNotMatch(again.stdout, /refused/);
    assert.equal(existsSync(join(dest, "stale.txt")), false, "its own copy is replaced whole");
    assert.ok(existsSync(join(dest, "skills", "orient", "SKILL.md")));

    rmSync(dest, { recursive: true });
    mkdirSync(dest);
    writeFileSync(join(dest, "foreign.txt"), "x\n");
    const forced = runWithEnv(["agy", "install", "--out", out, "--force"], sb.env);
    assert.equal(forced.status, 0, forced.stdout);
    assert.equal(existsSync(join(dest, "foreign.txt")), false);
    assert.ok(existsSync(join(dest, "plugin.json")));
  } finally { removeTree(sb.home); }
});

test("agy: missing resources fail before replacing the last package; repaired links build in isolation", () => {
  const sb = homeSandbox();
  try {
    const pack = join(sb.home, "source");
    const skill = join(pack, "skills", "bucket", "example");
    mkdirSync(skill, { recursive: true });
    mkdirSync(join(pack, ".claude-plugin"));
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "example", version: "1.0.0", skills: ["./skills/bucket"] }));
    writeFileSync(join(skill, "SKILL.md"), "---\nname: example\ndescription: Resource fixture\n---\n```text\nunclosed[\n```\n[Guide](../../../guide.md)\n`[Example](missing-inline.md)`\n```md\n[Example](missing-fenced.md)\n```\n");
    const out = join(sb.home, "package");
    mkdirSync(out);
    writeFileSync(join(out, "previous.txt"), "last good package");
    const args = ["agy", "build", "--pack", pack, "--out", out];
    const failed = runWithEnv(args, sb.env);
    assert.notEqual(failed.status, 0);
    assert.match(failed.stdout, /package resource missing: guide.md/);
    assert.equal(readFileSync(join(out, "previous.txt"), "utf8"), "last good package");
    writeFileSync(join(pack, "guide.md"), "[Details](details.md)\n[Skill](skills/bucket/example/SKILL.md)\n");
    writeFileSync(join(pack, "details.md"), "Resource detail\n");
    assert.equal(runWithEnv(args, sb.env).status, 0);
    rmSync(pack, { recursive: true });
    assert.match(readFileSync(join(out, "skills", "example", "SKILL.md"), "utf8"), /\[Guide\]\(\.\.\/\.\.\/guide\.md\)/);
    assert.match(readFileSync(join(out, "skills", "example", "SKILL.md"), "utf8"), /`\[Example\]\(missing-inline\.md\)`/);
    assert.equal(readFileSync(join(out, "details.md"), "utf8"), "Resource detail\n");
    assert.match(readFileSync(join(out, "guide.md"), "utf8"), /\[Skill\]\(skills\/example\/SKILL\.md\)/);
    assert.equal(JSON.parse(readFileSync(join(out, "plugin.json"), "utf8")).skills, undefined);
    assert.ok(!existsSync(join(out, "previous.txt")));
  } finally { removeTree(sb.home); }
});

test("audit: reports unowned dirs and a skill a harness sees twice", () => {
  const sb = homeSandbox({ harnesses: ["opencode"] });
  try {
    for (const r of [join(".config", "opencode", "skills"), join(".agents", "skills")]) {
      mkdirSync(join(sb.home, r, "stray"), { recursive: true });
    }
    const r = runWithEnv(["audit"], sb.env);
    assert.match(r.stdout, /unowned: stray/);
    assert.match(r.stdout, /opencode sees 1 skill\(s\) twice: stray/);
    assert.equal(runWithEnv(["audit", "--strict"], sb.env).status, 1);
  } finally { removeTree(sb.home); }
});

test("lint: metadata.deploy.forbidRefs blocks a skill naming one outside the pack", () => {
  const pack = mkdtempSync(join(tmpdir(), "gm-pack-"));
  try {
    mkdirSync(join(pack, ".claude-plugin"));
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"),
      JSON.stringify({ name: "demo", version: "1.0.0", metadata: { deploy: { forbidRefs: ["wrap-session"] } } }));
    mkdirSync(join(pack, "skills", "demo-core"), { recursive: true });
    writeFileSync(join(pack, "skills", "demo-core", "SKILL.md"), "---\nname: demo-core\n---\nThen run wrap-session.\n");
    const r = runInstaller(["--pack", pack, "--root", root]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /references skills outside the pack: wrap-session/);
  } finally { removeTree(pack); }
});

test("default roots: separate a plugin root symlink and preserve both harnesses' foreign skills", () => {
  const sb = homeSandbox({ harnesses: ["kiro", "codex"], codex: true });
  try {
    const kiro = join(sb.home, ".kiro", "skills");
    mkdirSync(join(kiro, "foreign"), { recursive: true });
    writeFileSync(join(kiro, "foreign", "SKILL.md"), "foreign sentinel");
    symlinkDir(kiro, join(sb.home, ".codex", "skills"));
    const r = runWithEnv(["--no-agy"], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /separating codex skill root/);
    assert.ok(sb.has(".kiro/skills"));
    assert.ok(!sb.has(".codex/skills"));
    assert.equal(readFileSync(join(sb.home, ".codex", "skills", "foreign", "SKILL.md"), "utf8"), "foreign sentinel");
    assert.equal(readFileSync(join(kiro, "foreign", "SKILL.md"), "utf8"), "foreign sentinel");
    const repeat = runWithEnv(["--no-agy"], sb.env);
    assert.equal(repeat.status, 0, repeat.stdout);
    assert.doesNotMatch(repeat.stdout, /separating codex skill root/);
  } finally { removeTree(sb.home); }
});

test("Codex: default deploy refreshes the installed plugin once; dry-run and explicit roots do not", () => {
  const sb = homeSandbox({ harnesses: ["codex"], codex: true });
  try {
    assert.equal(runWithEnv(["--no-agy", "--dry-run"], sb.env).status, 0);
    const log = join(sb.home, "codex-calls.jsonl");
    assert.ok(!existsSync(log));
    const r = runWithEnv(["--no-agy"], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(!sb.has(".codex/skills"));
    assert.equal(readFileSync(join(sb.home, "plugin-cache", "meta", "sync", "SKILL.md"), "utf8"),
      readFileSync(join(HERE, "..", "skills", "meta", "sync", "SKILL.md"), "utf8"));
    const calls = readFileSync(log, "utf8").trim().split("\n").map(JSON.parse);
    assert.equal(calls.filter((c) => c[1] === "add").length, 1);
    assert.equal(runWithEnv(["--root", join(sb.home, ".codex", "skills")], sb.env).status, 0);
    assert.equal(readFileSync(log, "utf8").trim().split("\n").length, 4, "list, move the marketplace (remove, add), install");
  } finally { removeTree(sb.home); }
});

test("Codex: a failed refresh or different marketplace source preserves existing copies", () => {
  const sb = homeSandbox({ harnesses: ["codex"] });
  try {
    assert.equal(runWithEnv(["--no-agy"], sb.env).status, 0);
    writeFileSync(join(sb.home, ".codex", "config.toml"), '[plugins."grey-matter@grey-matter"]\nenabled = true\n');
    const failed = runWithEnv(["--no-agy"], { ...sb.env, TEST_REFRESH_FAIL: "1" });
    assert.notEqual(failed.status, 0);
    assert.ok(sb.has(".codex/skills"));
    const wrong = runWithEnv(["--no-agy"], { ...sb.env, TEST_PLUGIN_SOURCE: sb.home });
    assert.notEqual(wrong.status, 0);
    assert.match(wrong.stdout, /must use this checkout/);
    assert.ok(sb.has(".codex/skills"));
  } finally { removeTree(sb.home); }
});

test("audit: includes Codex plugin coverage when reporting bare duplicates", () => {
  const sb = homeSandbox({ harnesses: ["codex"], codex: true });
  try {
    assert.equal(runWithEnv(["--root", join(sb.home, ".codex", "skills"), "--allow-dual"], sb.env).status, 0);
    const r = runWithEnv(["audit"], sb.env);
    assert.match(r.stdout, new RegExp(String.raw`codex sees ${SKILL_COUNT} skill\(s\) twice`));
  } finally { removeTree(sb.home); }
});


test("audit: enumerate multiple cached Codex plugins and detect actual source mismatches", () => {
  const sb = homeSandbox({ harnesses: ["codex"], codex: true });
  try {
    const cache = join(sb.home, ".codex", "plugins", "cache");
    rmSync(join(cache, "grey-matter", "grey-matter", PACK_VERSION, "skills", "meta", "sync"), { recursive: true });
    const at = join(cache, "team", "extra", "1.0.0");
    mkdirSync(join(at, ".codex-plugin"), { recursive: true });
    writeFileSync(join(at, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "extra", skills: "./skills" }));
    mkdirSync(join(at, "skills", "nested", "orient"), { recursive: true });
    writeFileSync(join(at, "skills", "nested", "orient", "SKILL.md"), "---\nname: orient\n---\nExample");
    const installed = [
      { pluginId: "grey-matter@grey-matter", name: "grey-matter", marketplaceName: "grey-matter", version: PACK_VERSION, enabled: true },
      { pluginId: "extra@team", name: "extra", marketplaceName: "team", version: "1.0.0", enabled: true },
    ];
    const r = runWithEnv(["audit", "--json"], { ...sb.env, TEST_PLUGIN_LIST: JSON.stringify({ installed }) });
    assert.equal(r.status, 0, r.stdout);
    const data = JSON.parse(r.stdout);
    assert.equal(data.metrics.plugins, 2);
    assert.equal(data.inventory.find((p) => p.id === "grey-matter@grey-matter").skills.length, SKILL_COUNT - 1);
    assert.ok(data.findings.some((s) => s.includes("source mismatch") && s.includes("sync")));
    assert.ok(data.findings.some((s) => s.includes("codex sees 1 skill(s) twice: orient")));
    rmSync(at, { recursive: true });
    const missing = runWithEnv(["audit", "--json", "--strict"], { ...sb.env, TEST_PLUGIN_LIST: JSON.stringify({ installed }) });
    assert.equal(missing.status, 1);
    assert.ok(JSON.parse(missing.stdout).findings.some((s) => s.includes("installed manifest missing")));
  } finally { removeTree(sb.home); }
});

test("portfolio: reject cross-pack name collisions and vendored drift before writing", () => {
  const sb = homeSandbox();
  try {
    const other = join(sb.home, "other");
    mkdirSync(join(other, ".claude-plugin"), { recursive: true });
    writeFileSync(join(other, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "other", version: "1.0.0" }));
    mkdirSync(join(other, "skills", "orient"), { recursive: true });
    writeFileSync(join(other, "skills", "orient", "SKILL.md"), "---\nname: orient\n---\nOther pack");
    mkdirSync(join(other, "tools"), { recursive: true });
    writeFileSync(join(other, "tools", "deploy.mjs"), "old vendor copy");
    const portfolio = join(sb.home, "packs.json");
    writeFileSync(portfolio, JSON.stringify({ packs: [
      { name: "grey-matter", path: dirname(HERE) }, { name: "other", path: other, engine: "tools/deploy.mjs" },
    ] }));
    const r = runWithEnv(["check", "--portfolio", portfolio, "--no-agy"], sb.env);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /cross-pack collision: orient/);
    assert.match(r.stdout, new RegExp(`vendored deployer drift.*node scripts/sync-release-tools\\.mjs --target "${other.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" --deployer --write`));
    assert.ok(!sb.has(".agents/skills"));
  } finally { removeTree(sb.home); }
});

test("Codex: verified shared root supplies coverage without a redundant own copy", () => {
  const sb = homeSandbox({ harnesses: ["codex"] });
  try {
    const shared = join(sb.home, ".agents", "skills");
    assert.equal(runWithEnv(["--root", shared], sb.env).status, 0);
    const audited = runWithEnv(["audit", "--json"], sb.env);
    assert.equal(audited.status, 0, audited.stdout);
    assert.ok(!JSON.parse(audited.stdout).findings.some((s) => s.includes("codex sees")));
    assert.ok(sb.has(".agents/skills"));
  } finally { removeTree(sb.home); }
});


test("portfolio: deploy each registered active pack once without scanning other siblings", () => {
  const sb = homeSandbox();
  try {
    const other = join(sb.home, "other");
    mkdirSync(join(other, ".claude-plugin"), { recursive: true });
    writeFileSync(join(other, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "other", version: "1.0.0" }));
    mkdirSync(join(other, "skills", "other-core"), { recursive: true });
    writeFileSync(join(other, "skills", "other-core", "SKILL.md"), "---\nname: other-core\n---\nOther pack");
    const portfolio = join(sb.home, "packs.json");
    writeFileSync(portfolio, JSON.stringify({ packs: [
      { name: "grey-matter", path: dirname(HERE) }, { name: "other", path: other },
      { name: "absent-optional", path: join(sb.home, "uncloned"), optional: true },
    ] }));
    const result = runWithEnv(["--portfolio", portfolio, "--no-agy"], sb.env);
    assert.equal(result.status, 0, result.stdout);
    assert.ok(sb.has(".agents/skills"));
    assert.ok(existsSync(join(sb.home, ".agents", "skills", "other-core", "SKILL.md")));
    assert.equal((result.stdout.match(new RegExp(`installed ${SKILL_COUNT} skills`, "g")) ?? []).length, 1);
    assert.equal((result.stdout.match(/installed 1 skills/g) ?? []).length, 1);
    assert.equal(runWithEnv(["--portfolio", portfolio, "--no-agy"], sb.env).status, 0);
  } finally { removeTree(sb.home); }
});


test("audit: retained legacy content stays unowned and changed bytes need review", () => {
  const sb = homeSandbox();
  try {
    const shared = join(sb.home, ".agents", "skills", "legacy");
    mkdirSync(shared, { recursive: true });
    const text = "---\nname: legacy\n---\nUser managed";
    writeFileSync(join(shared, "SKILL.md"), text);
    const treeSha256 = createHash("sha256").update("SKILL.md\0").update(text).update("\0").digest("hex");
    const inventory = join(sb.home, "legacy.json");
    writeFileSync(inventory, JSON.stringify({ root: "~/.agents/skills", entries: [{ name: "legacy", disposition: "keep-user-managed", treeSha256 }] }));
    const portfolio = join(sb.home, "packs.json");
    writeFileSync(portfolio, JSON.stringify({ packs: [{ name: "grey-matter", path: dirname(HERE) }], legacyInventory: "legacy.json" }));
    const r = runWithEnv(["audit", "--json", "--strict", "--portfolio", portfolio], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(JSON.parse(r.stdout).notices.some((n) => n.includes("1 retained user-managed")));
    assert.ok(!existsSync(join(shared, "..", MANIFEST_NAME)));
    writeFileSync(join(shared, "SKILL.md"), text + " changed");
    const changed = runWithEnv(["audit", "--json", "--strict", "--portfolio", portfolio], sb.env);
    assert.equal(changed.status, 1);
    assert.ok(JSON.parse(changed.stdout).findings.some((n) => n.includes("unowned: legacy")));
  } finally { removeTree(sb.home); }
});


test("legal artifacts: bundles and bare skills retain notices, and missing or empty requirements block replacement", () => {
  const sb = homeSandbox();
  try {
    const pack = join(sb.home, "source");
    const skill = join(pack, "skills", "example");
    mkdirSync(skill, { recursive: true });
    mkdirSync(join(pack, ".claude-plugin"));
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({
      name: "example", version: "1.0.0", license: "MIT AND Apache-2.0",
      metadata: { deploy: { legalFiles: ["LICENSE", "NOTICE"], skillLicenseFiles: ["LICENSE"] } },
    }));
    writeFileSync(join(skill, "SKILL.md"), "---\nname: example\ndescription: License fixture\n---\n");
    const required = [join(pack, "LICENSE"), join(pack, "NOTICE"), join(skill, "LICENSE")];
    for (const file of required) writeFileSync(file, "retained copyright and license\n");
    const out = join(sb.home, "package");
    const args = ["agy", "build", "--pack", pack, "--out", out];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    for (const path of ["LICENSE", "NOTICE", "skills/example/LICENSE"]) {
      assert.equal(readFileSync(join(out, path), "utf8"), "retained copyright and license\n");
    }
    for (const file of required) {
      for (const state of ["missing", "empty"]) {
        if (state === "missing") rmSync(file); else writeFileSync(file, "");
        const result = runWithEnv(args, sb.env);
        assert.notEqual(result.status, 0);
        assert.match(result.stdout, /required legal artifact/);
        const check = runWithEnv(["check", "--pack", pack], sb.env);
        assert.notEqual(check.status, 0);
        assert.match(check.stdout, /required legal artifact/);
        assert.equal(readFileSync(join(out, "NOTICE"), "utf8"), "retained copyright and license\n");
        writeFileSync(file, "retained copyright and license\n");
      }
    }
    const bare = join(sb.home, "bare");
    assert.equal(runWithEnv(["install", "--pack", pack, "--root", bare, "--no-agy"], sb.env).status, 0);
    assert.equal(readFileSync(join(bare, "example", "LICENSE"), "utf8"), "retained copyright and license\n");
  } finally { removeTree(sb.home); }
});


test("Claude: default deploy verifies the active source once; dry-run and explicit roots do not", () => {
  const sb = homeSandbox({ harnesses: ["claude"], claude: true });
  try {
    const bare = join(sb.home, ".claude", "skills");
    assert.equal(runWithEnv(["--root", bare, "--allow-dual"], sb.env).status, 0);
    mkdirSync(join(bare, "foreign"));
    for (let count = 1; count <= 2; count++) {
      const result = runWithEnv(["--no-agy"], sb.env);
      assert.equal(result.status, 0, result.stdout);
      assert.match(result.stdout, /verified Claude plugin grey-matter@grey-matter/);
      const calls = readFileSync(join(sb.home, "claude-calls.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
      assert.deepEqual(calls, Array.from({length: count}, () => ["plugin", "list", "--json"]));
      assert.ok(!sb.has(".claude/skills")); assert.ok(existsSync(join(bare, "foreign")));
    }
    const before = readFileSync(join(sb.home, "claude-calls.jsonl"), "utf8");
    assert.equal(runWithEnv(["--dry-run", "--no-agy"], sb.env).status, 0);
    assert.equal(runWithEnv(["--root", join(sb.home, ".kiro", "skills")], sb.env).status, 0);
    assert.equal(readFileSync(join(sb.home, "claude-calls.jsonl"), "utf8"), before);
  } finally { removeTree(sb.home); }
});

test("Claude: foreign, stale-version, legacy and failed source observations preserve bare copies", () => {
  const sb = homeSandbox({ harnesses: ["claude"], claude: true });
  try {
    const bare = join(sb.home, ".claude", "skills");
    assert.equal(runWithEnv(["--root", bare, "--allow-dual"], sb.env).status, 0);
    const row = {id: "grey-matter@grey-matter", enabled: true, readFromFolder: dirname(HERE), folderVersion: PACK_VERSION};
    for (const extra of [
      {TEST_CLAUDE_FAIL: "1"},
      {TEST_CLAUDE_PLUGIN_LIST: "{}"},
      {TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{...row, readFromFolder: sb.home}])},
      {TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{...row, folderVersion: "0.0.1"}])},
      {TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{id: row.id, enabled: true, installPath: sb.home}])},
      {TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([row, {...row, id: "grey-matter@other"}])},
    ]) {
      const result = runWithEnv(["--no-agy"], {...sb.env, ...extra});
      assert.notEqual(result.status, 0, result.stdout); assert.ok(sb.has(".claude/skills"));
    }
    assert.equal(runWithEnv(["--no-agy"], {...sb.env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{...row, enabled: false}])}).status, 0);
    assert.ok(sb.has(".claude/skills"), "disabled plugin needs a bare copy");
  } finally { removeTree(sb.home); }
});

test("Claude audit: active folder supersedes a stale cache; disabled plugins and failed reads stay explicit", () => {
  const sb = homeSandbox({ harnesses: ["claude"], claude: true });
  try {
    const row = {id: "grey-matter@grey-matter", enabled: true, installPath: join(sb.home, "stale-cache"), readFromFolder: dirname(HERE), folderVersion: PACK_VERSION};
    const env = {...sb.env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([row])};
    const result = runWithEnv(["audit", "--json", "--strict"], env);
    assert.equal(result.status, 0, result.stdout);
    const data = JSON.parse(result.stdout);
    assert.equal(data.inventory[0].path, dirname(HERE)); assert.equal(data.inventory[0].skills.length, SKILL_COUNT);
    const foreign = join(sb.home, "foreign-source");
    cpSync(join(dirname(HERE), "skills"), join(foreign, "skills"), {recursive: true});
    mkdirSync(join(foreign, ".claude-plugin"));
    cpSync(join(dirname(HERE), ".claude-plugin", "plugin.json"), join(foreign, ".claude-plugin", "plugin.json"));
    const wrong = runWithEnv(["audit", "--json", "--strict"], {...env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{...row, readFromFolder: foreign}])});
    assert.equal(wrong.status, 1); assert.ok(JSON.parse(wrong.stdout).findings.some((finding) => finding.includes("active folder differs")));
    const disabled = runWithEnv(["audit", "--json", "--strict"], {...env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{...row, enabled: false}])});
    assert.equal(disabled.status, 0, disabled.stdout); assert.equal(JSON.parse(disabled.stdout).inventory.length, 0);
    const legacy = runWithEnv(["audit", "--json", "--strict"], {...env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([{id: row.id, enabled: true, installPath: dirname(HERE)}])});
    assert.equal(legacy.status, 1); assert.ok(JSON.parse(legacy.stdout).findings.some((finding) => finding.includes("local source selection unverified")));
    const failed = runWithEnv(["audit", "--json", "--strict"], {...env, TEST_CLAUDE_FAIL: "1"});
    assert.equal(failed.status, 1); assert.ok(JSON.parse(failed.stdout).findings.some((finding) => finding.includes("Claude installed inventory unavailable")));
    const withBuiltin = runWithEnv(["audit", "--json", "--strict"], {
      ...env,
      TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([
        row,
        { id: "cc-plugin-agents-md@builtin", enabled: true, version: "unknown" },
        { id: "cc-plugin-easel@builtin", enabled: true, version: "unknown" },
      ]),
    });
    assert.equal(withBuiltin.status, 0, withBuiltin.stdout);
    assert.deepEqual(JSON.parse(withBuiltin.stdout).findings, []);
    const missingNonBuiltin = runWithEnv(["audit", "--json", "--strict"], {
      ...env,
      TEST_CLAUDE_PLUGIN_LIST: JSON.stringify([
        row,
        { id: "cc-plugin-agents-md@builtin", enabled: true, version: "unknown" },
        { id: "orphan@other", enabled: true, version: "1.0.0" },
      ]),
    });
    assert.equal(missingNonBuiltin.status, 1, missingNonBuiltin.stdout);
    assert.ok(JSON.parse(missingNonBuiltin.stdout).findings.some((finding) => finding.includes("claude plugin orphan@other: active source path missing")));
    assert.ok(!JSON.parse(missingNonBuiltin.stdout).findings.some((finding) => finding.includes("@builtin")));
  } finally { removeTree(sb.home); }
});

test("Claude portfolio: verify each local pack once without invoking update or install", () => {
  const sb = homeSandbox({harnesses: ["claude"], claude: true});
  try {
    const other = join(sb.home, "other");
    mkdirSync(join(other, ".claude-plugin"), {recursive: true});
    writeFileSync(join(other, ".claude-plugin", "plugin.json"), JSON.stringify({name: "other", version: "1.0.0"}));
    mkdirSync(join(other, "skills", "other-core"), {recursive: true});
    writeFileSync(join(other, "skills", "other-core", "SKILL.md"), "---\nname: other-core\n---\nOther pack");
    writeFileSync(join(sb.home, ".claude", "plugins", "installed_plugins.json"), JSON.stringify({version: 2, plugins: {"grey-matter@grey-matter": [{}], "other@other": [{}]}}));
    const portfolio = join(sb.home, "packs.json");
    writeFileSync(portfolio, JSON.stringify({packs: [{name: "grey-matter", path: dirname(HERE)}, {name: "other", path: other}]}));
    const rows = [{id: "grey-matter@grey-matter", enabled: true, readFromFolder: dirname(HERE), folderVersion: PACK_VERSION}, {id: "other@other", enabled: true, readFromFolder: other, folderVersion: "1.0.0"}];
    const result = runWithEnv(["--portfolio", portfolio, "--no-agy"], {...sb.env, TEST_CLAUDE_PLUGIN_LIST: JSON.stringify(rows)});
    assert.equal(result.status, 0, result.stdout);
    assert.equal((result.stdout.match(/verified Claude plugin/g) ?? []).length, 2);
    assert.deepEqual(readFileSync(join(sb.home, "claude-calls.jsonl"), "utf8").trim().split("\n").map(JSON.parse), [["plugin", "list", "--json"], ["plugin", "list", "--json"]]);
    assert.ok(!sb.has(".claude/skills"));
  } finally { removeTree(sb.home); }
});

function bareResourceFixture(home) {
  const pack = join(home, "source");
  const skill = join(pack, "skills", "bucket", "example");
  const peer = join(pack, "skills", "bucket", "peer");
  mkdirSync(skill, { recursive: true });
  mkdirSync(peer);
  mkdirSync(join(pack, "docs"));
  mkdirSync(join(pack, ".claude-plugin"));
  writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "example", version: "1.0.0", skills: ["./skills/bucket"] }));
  writeFileSync(join(skill, "SKILL.md"), "---\nname: example\ndescription: Copy resource fixture\n---\n[Guide](../../../docs/reader%20guide.md#overview)\n[Peer](../peer/SKILL.md)\n`[Sample](missing-inline.md)`\n```md\n[Sample](missing-fenced.md)\n```\n");
  writeFileSync(join(peer, "SKILL.md"), "---\nname: peer\ndescription: Peer fixture\n---\nPeer instructions\n");
  writeFileSync(join(pack, "docs", "reader guide.md"), "# Overview\n[More](details.md)\n[Skill](../skills/bucket/example/SKILL.md)\n");
  writeFileSync(join(pack, "docs", "details.md"), "Reader detail\n[Guide](reader%20guide.md)\n");
  return pack;
}

function followResource(file, label) {
  const target = readFileSync(file, "utf8").match(new RegExp(`\\[${label}\\]\\(([^)]+)\\)`))[1];
  return join(dirname(file), decodeURIComponent(target.split("#")[0]));
}

test("bare copy: shared guidance remains readable after the source checkout is removed", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const r = runWithEnv(["--pack", pack, "--root", dest], sb.env);
    assert.equal(r.status, 0, r.stdout);
    rmSync(pack, { recursive: true });
    const skill = join(dest, "example", "SKILL.md");
    const guide = followResource(skill, "Guide");
    assert.match(readFileSync(guide, "utf8"), /# Overview/);
    assert.match(readFileSync(followResource(guide, "More"), "utf8"), /Reader detail/);
    assert.equal(readFileSync(followResource(guide, "Skill"), "utf8"), readFileSync(skill, "utf8"));
    assert.match(readFileSync(followResource(skill, "Peer"), "utf8"), /Peer instructions/);
    assert.match(readFileSync(skill, "utf8"), /#overview\)/);
    assert.match(readFileSync(skill, "utf8"), /`\[Sample\]\(missing-inline\.md\)`/);
    assert.match(readFileSync(skill, "utf8"), /\[Sample\]\(missing-fenced\.md\)/);
  } finally { removeTree(sb.home); }
});

test("bare copy: a missing transitive resource preserves the previous install", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const args = ["--pack", pack, "--root", dest];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    const skill = join(dest, "example", "SKILL.md");
    const original = readFileSync(skill, "utf8");
    const guide = followResource(skill, "Guide");
    const originalGuide = readFileSync(guide, "utf8");
    rmSync(join(pack, "docs", "details.md"));
    const failed = runWithEnv(args, sb.env);
    assert.notEqual(failed.status, 0);
    assert.match(failed.stdout, /resource missing/);
    assert.equal(readFileSync(skill, "utf8"), original);
    assert.equal(readFileSync(guide, "utf8"), originalGuide);
  } finally { removeTree(sb.home); }
});

test("bare copy: refresh prunes old resources and uninstall preserves foreign content", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const args = ["--pack", pack, "--root", dest];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    const guide = followResource(join(dest, "example", "SKILL.md"), "Guide");
    const old = followResource(guide, "More");
    writeFileSync(join(pack, "docs", "reader guide.md"), "Updated overview\n");
    rmSync(join(pack, "docs", "details.md"));
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.equal(readFileSync(guide, "utf8"), "Updated overview\n");
    assert.ok(!existsSync(old), "unreferenced resources are removed on refresh");
    mkdirSync(join(dest, "foreign"));
    writeFileSync(join(dest, "foreign", "SKILL.md"), "Foreign skill\n");
    assert.equal(runWithEnv(["uninstall", "--pack", pack, "--root", dest], sb.env).status, 0);
    assert.ok(!existsSync(guide), "uninstall removes the owned shared resources");
    assert.equal(readFileSync(join(dest, "foreign", "SKILL.md"), "utf8"), "Foreign skill\n");
  } finally { removeTree(sb.home); }
});

test("bare copy: audit detects a missing installed shared document", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, ".kiro", "skills");
    assert.equal(runWithEnv(["--pack", pack, "--root", dest], sb.env).status, 0);
    const guide = followResource(join(dest, "example", "SKILL.md"), "Guide");
    rmSync(guide);
    const r = runWithEnv(["audit", "--strict", "--json", "--pack", pack], sb.env);
    assert.equal(r.status, 1);
    assert.ok(JSON.parse(r.stdout).findings.some(finding => /resource.*missing/.test(finding)), r.stdout);
  } finally { removeTree(sb.home); }
});

test("bare copy: a foreign shared-resource directory is never overwritten or adopted", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const foreign = join(dest, ".resources-example");
    mkdirSync(foreign, { recursive: true });
    writeFileSync(join(foreign, "sentinel.txt"), "Foreign resources\n");
    const r = runWithEnv(["--pack", pack, "--root", dest, "--force"], sb.env);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /foreign resource directory/);
    assert.equal(readFileSync(join(foreign, "sentinel.txt"), "utf8"), "Foreign resources\n");
    assert.ok(!existsSync(join(dest, ".installed-by-example.json")));
    assert.ok(!existsSync(join(dest, "example")));
  } finally { removeTree(sb.home); }
});

test("bare copy: switching from source links produces an independent installation", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const args = ["--pack", pack, "--root", dest];
    assert.equal(runWithEnv([...args, "--link"], sb.env).status, 0);
    assert.equal(runWithEnv(args, sb.env).status, 0);
    assert.ok(existsSync(join(pack, "skills", "bucket", "example", "SKILL.md")), "replacing an owned symlink preserves its source");
    rmSync(pack, { recursive: true });
    const guide = followResource(join(dest, "example", "SKILL.md"), "Guide");
    assert.match(readFileSync(followResource(guide, "More"), "utf8"), /Reader detail/);
  } finally { removeTree(sb.home); }
});

test("bare copy: source resources cannot escape the pack before an upgrade", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    const dest = join(sb.home, "installed");
    const args = ["--pack", pack, "--root", dest];
    assert.equal(runWithEnv(args, sb.env).status, 0);
    const before = readFileSync(join(dest, "example", "SKILL.md"), "utf8");
    writeFileSync(join(sb.home, "private.md"), "Outside pack\n");
    writeFileSync(join(pack, "docs", "details.md"), "[Private](../../private.md)\n");
    const r = runWithEnv(args, sb.env);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout, /resource escapes pack/);
    assert.equal(readFileSync(join(dest, "example", "SKILL.md"), "utf8"), before);
  } finally { removeTree(sb.home); }
});


test("bare copy: directory links do not preempt peer installation", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    writeFileSync(join(pack, "docs", "reader guide.md"), "[Peer directory](../skills/bucket/peer/)\n[Empty](empty/)\n");
    mkdirSync(join(pack, "docs", "empty"));
    const dest = join(sb.home, "installed");
    assert.equal(runWithEnv(["--pack", pack, "--root", dest], sb.env).status, 0);
    rmSync(pack, { recursive: true });
    const guide = followResource(join(dest, "example", "SKILL.md"), "Guide");
    assert.ok(existsSync(join(followResource(guide, "Peer directory"), "SKILL.md")));
    assert.ok(existsSync(followResource(guide, "Empty")));
  } finally { removeTree(sb.home); }
});


test("bare copy: empty shared directories are owned without shared files", () => {
  const sb = homeSandbox();
  try {
    const pack = bareResourceFixture(sb.home);
    mkdirSync(join(pack, "docs", "empty"));
    writeFileSync(join(pack, "skills", "bucket", "example", "SKILL.md"), "---\nname: example\ndescription: Example\n---\n[Empty](../../../docs/empty/)\n");
    const dest = join(sb.home, "installed");
    assert.equal(runWithEnv(["--pack", pack, "--root", dest], sb.env).status, 0);
    const empty = followResource(join(dest, "example", "SKILL.md"), "Empty");
    assert.ok(existsSync(empty));
    assert.equal(runWithEnv(["uninstall", "--pack", pack, "--root", dest], sb.env).status, 0);
    assert.ok(!existsSync(empty));
  } finally { removeTree(sb.home); }
});

test("kirocrew: build writes an app.json listing every skill, with linked resources packaged", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const out = join(sb.home, "kc-out");
    const r = runWithEnv(["kirocrew", "build", "--out", out], sb.env);
    assert.equal(r.status, 0, r.stdout);
    const app = JSON.parse(readFileSync(join(out, "app.json"), "utf8"));
    assert.equal(app.name, "grey-matter");
    assert.equal(app.version, PACK_VERSION);
    assert.equal(app.skills.length, SKILL_COUNT);
    for (const s of app.skills) assert.ok(existsSync(join(out, s, "SKILL.md")), `${s}/SKILL.md`);
    const wrap = join(out, "skills", "wrap-session");
    assert.ok(existsSync(join(wrap, "../../docs/agents/doc-conventions.md")), "linked resource is packaged");
  } finally { removeTree(sb.home); }
});

// A fake `kirocrew` CLI with real state: `install` copies the app into KIROCREW_HOME/apps,
// `enable` flips a flag, `info` prints it. TEST_KC_OWNER refuses install as the gateway does
// for a sandboxed caller; TEST_KC_POLICY refuses enable as untrusted third-party code. Both
// print the gateway's real noise lines first.
function fakeKirocrew(sb, { dirName = "kc-bin", brokenExe = false, useEnvBin = false } = {}) {
  const bin = join(sb.home, dirName), log = join(sb.home, "kc-calls.log");
  const crew = join(sb.home, ".kiro", "crew"), state = join(sb.home, "kc-state.json");
  mkdirSync(bin, { recursive: true });
  mkdirSync(crew, { recursive: true });
  const scriptBody = `const fs = require("fs"), path = require("path");
const [, , , cmd, arg] = process.argv;
fs.appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(" ") + "\\n");
const st = fs.existsSync(${JSON.stringify(state)}) ? JSON.parse(fs.readFileSync(${JSON.stringify(state)}, "utf8")) : null;
const save = (v) => v ? fs.writeFileSync(${JSON.stringify(state)}, JSON.stringify(v)) : fs.rmSync(${JSON.stringify(state)}, { force: true });
const dest = path.join(${JSON.stringify(crew)}, "apps", "grey-matter");
const noise = () => console.error("Ignoring SSL_CERT_DIR=/x inherited from another Kiro Crew process\\n17:23:15 WARNING kiro_crew.sandbox: userns probe failed (permanent)");
if (cmd === "list") process.exit(0);
if (cmd === "info") { if (!st) process.exit(1); console.log(JSON.stringify({ name: "grey-matter", enabled: st.enabled })); process.exit(0); }
if (cmd === "uninstall") { fs.rmSync(dest, { recursive: true, force: true }); save(null); process.exit(0); }
if (cmd === "install") {
  if (process.env.TEST_KC_OWNER) { noise(); console.log("❌ gateway refused: The gateway could not verify this process as the local owner."); process.exit(1); }
  if (st) { console.log("❌ gateway refused: app 'grey-matter' is already installed"); process.exit(1); }
  fs.cpSync(arg, dest, { recursive: true }); fs.writeFileSync(path.join(dest, "installed.json"), "{}"); save({ enabled: false }); process.exit(0);
}
if (cmd === "enable") {
  if (process.env.TEST_KC_POLICY) { noise(); console.log("❌ gateway refused: blocked by execution policy: third-party app execution is disabled"); process.exit(1); }
  save({ enabled: true }); process.exit(0);
}
process.exit(2);
`;
  let binPath;
  if (process.platform === "win32") {
    writeFileSync(join(bin, "kirocrew.cjs"), scriptBody);
    binPath = join(bin, "kirocrew.cmd");
    writeFileSync(binPath, `@echo off\r\n"%GM_NODE_EXE%" "%~dp0kirocrew.cjs" %*\r\nexit /b %ERRORLEVEL%\r\n`);
    if (brokenExe) writeFileSync(join(bin, "kirocrew.exe"), "broken launcher stub\n");
  } else {
    binPath = join(bin, "kirocrew");
    writeFileSync(binPath, `#!${process.execPath}\n${scriptBody}`);
    chmodSync(binPath, 0o755);
  }
  const calls = () => existsSync(log) ? readFileSync(log, "utf8").trim().split(/\r?\n/).filter((c) => c !== "app list") : [];
  const reset = () => rmSync(log, { force: true });
  const env = {
    ...sb.env,
    GM_NODE_EXE: process.execPath,
    KIROCREW_HOME: crew,
    ...(useEnvBin ? { KIROCREW_BIN: binPath } : { PATH: bin + delimiter + sb.env.PATH }),
  };
  return { env, calls, reset, dest: join(crew, "apps", "grey-matter"), binPath };
}
const verbs = (calls) => calls.map((c) => c.split(" ")[1]);

test("kirocrew: first deploy installs and enables; an unchanged rerun does nothing", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb);
    let r = runWithEnv(["--no-agy"], kc.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /installed and enabled app grey-matter/);
    assert.deepEqual(verbs(kc.calls()), ["info", "install", "enable"]);
    kc.reset();
    r = runWithEnv(["--no-agy"], kc.env);
    assert.match(r.stdout, /app grey-matter is up to date and enabled/);
    assert.deepEqual(verbs(kc.calls()), ["info"]);
  } finally { removeTree(sb.home); }
});

test("kirocrew: changed skills are reinstalled; an unchanged disabled app is only enabled", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb);
    assert.equal(runWithEnv(["--no-agy"], kc.env).status, 0);
    writeFileSync(join(kc.dest, "skills", "orient", "SKILL.md"), "stale\n");
    kc.reset();
    let r = runWithEnv(["--no-agy"], kc.env);
    assert.match(r.stdout, /reinstalled and enabled app grey-matter/);
    assert.deepEqual(verbs(kc.calls()), ["info", "uninstall", "install", "enable"]);
    writeFileSync(join(sb.home, "kc-state.json"), JSON.stringify({ enabled: false }));
    kc.reset();
    r = runWithEnv(["--no-agy"], kc.env);
    assert.match(r.stdout, /  enabled app grey-matter/);
    assert.deepEqual(verbs(kc.calls()), ["info", "enable"]);
  } finally { removeTree(sb.home); }
});

test("kirocrew: an owner refusal prints the remaining steps, without gateway noise, and passes", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb);
    const r = runWithEnv(["--no-agy"], { ...kc.env, TEST_KC_OWNER: "1" });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /warning: kirocrew app install did not finish \(❌ gateway refused: The gateway could not verify/);
    assert.doesNotMatch(r.stdout, /userns|Ignoring/);
    assert.doesNotMatch(r.stdout, /Third-party apps/);
    assert.match(r.stdout, /kirocrew app install \S*kirocrew-app && kirocrew app enable grey-matter/);
    assert.ok(!verbs(kc.calls()).includes("enable"), "no enable after a refused install");
    assert.match(r.stdout, /installed \d+ skills\.\n\nstill on an older copy:\n  Kiro Crew \(grey-matter\): kirocrew app install did not finish\n    kirocrew app install [^\n]*\n$/);
  } finally { removeTree(sb.home); }
});

test("kirocrew: a policy refusal on enable names the trust setting and only the enable step", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb);
    const r = runWithEnv(["--no-agy"], { ...kc.env, TEST_KC_POLICY: "1" });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /warning: kirocrew app enable did not finish \(❌ gateway refused: blocked by execution policy/);
    assert.match(r.stdout, /Settings -> Security -> Third-party apps, add "grey-matter"/);
    assert.match(r.stdout, /\n    kirocrew app enable grey-matter\n/);
    assert.doesNotMatch(r.stdout, /kirocrew app install \S*kirocrew-app &&/);
  } finally { removeTree(sb.home); }
});

test("kirocrew: --no-kirocrew skips the app even when ~/.kiro/crew exists", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb);
    const r = runWithEnv(["--no-agy", "--no-kirocrew"], kc.env);
    assert.equal(r.status, 0, r.stdout);
    assert.doesNotMatch(r.stdout, /kirocrew app/);
    assert.deepEqual(kc.calls(), []);
  } finally { removeTree(sb.home); }
});

test("kirocrew: notInUse in harnesses.json skips the app on install but not when asked for by name", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb), dir = join(sb.home, ".config", "grey-matter"), file = join(dir, "harnesses.json");
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify({ notInUse: ["kirocrew", "typo"] }));
    const r = runWithEnv(["--no-agy"], kc.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /kirocrew skipped: marked not in use/);
    assert.match(r.stdout + r.stderr, /unknown harness "typo"/);
    assert.doesNotMatch(r.stdout, /kirocrew app:|older copy/);
    assert.deepEqual(kc.calls(), []);

    const named = runWithEnv(["kirocrew", "install", "--out", join(sb.home, "app")], kc.env);
    assert.equal(named.status, 0, named.stdout);
    assert.ok(kc.calls().length > 0);

    writeFileSync(file, "{ broken");
    const broken = runWithEnv(["--no-agy", "--dry-run"], kc.env);
    assert.equal(broken.status, 0, broken.stdout);
    assert.match(broken.stdout + broken.stderr, /ignoring .*harnesses\.json/);
    assert.match(broken.stdout, /kirocrew app:/);
  } finally { removeTree(sb.home); }
});

test("kirocrew: win32 .cmd shim resolves ahead of broken .exe and handles spaces and & in PATH", {
  skip: process.platform !== "win32",
}, () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb, { dirName: "kc bin & space", brokenExe: true });
    assert.equal(resolveKirocrewBin(kc.env, "win32"), kc.binPath);
    const r = runWithEnv(["--no-agy"], kc.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /installed and enabled app grey-matter/);
    assert.deepEqual(verbs(kc.calls()), ["info", "install", "enable"]);
  } finally { removeTree(sb.home); }
});

test("kirocrew: KIROCREW_BIN runs the CLI even when its directory is not on PATH", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const kc = fakeKirocrew(sb, { useEnvBin: true });
    const r = runWithEnv(["--no-agy"], kc.env);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /installed and enabled app grey-matter/);
    assert.deepEqual(verbs(kc.calls()), ["info", "install", "enable"]);
  } finally { removeTree(sb.home); }
});

test("kirocrew: runKirocrew rejects unsafe cmd.exe metacharacters on win32", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const shim = join(sb.home, "kirocrew.cmd");
    writeFileSync(shim, "@echo off\r\nexit /b 0\r\n");
    for (const bad of ['foo"bar', "foo%PATH%bar", "foo\nbar", "foo\0bar"]) {
      const r = runKirocrew(shim, ["info", bad], { plat: "win32", env: process.env });
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /unsafe character/);
    }
  } finally { removeTree(sb.home); }
});

test("dsh: build stages a zero-build Cordis bundle and plugin coverage suppresses bare copies", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "dsh-out");
    const r = runWithEnv(["dsh", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(r.status, 0, r.stdout);
    const pkg = JSON.parse(readFileSync(join(out, "package.json"), "utf8"));
    assert.equal(pkg.name, "@smileynet/dsh-example");
    assert.equal(pkg.dsh.bundle.patch, "./cordis.patch.yml");
    const meta = JSON.parse(readFileSync(join(out, "skills.json"), "utf8"));
    assert.equal(meta.skills.length, 1);
    assert.equal(meta.skills[0].name, "example");
    assert.equal(existsSync(join(out, "AGENTS.md")), false, "root AGENTS.md stays under .resources");

    // Without an installed dsh profile bundle, deploy covers ~/.dsh/skills via bare copy.
    mkdirSync(join(sb.home, ".dsh"), { recursive: true });
    assert.equal(runWithEnv(["--pack", pack, "--no-agy"], sb.env).status, 0);
    assert.ok(existsSync(join(sb.home, ".dsh", "skills", "example", "SKILL.md")));

    // Once a profile installs the bundle, deploy prunes owned bare copies to prevent rank-400 shadowing.
    const prof = join(sb.home, ".dsh", "profiles", "headless");
    mkdirSync(join(prof, "node_modules", "@smileynet"), { recursive: true });
    symlinkDir(out, join(prof, "node_modules", "@smileynet", "dsh-example"));
    writeFileSync(join(prof, "package.json"), JSON.stringify({ dsh: { profile: { bundles: ["@smileynet/dsh-example"] } } }));
    const r2 = runWithEnv(["--pack", pack, "--no-agy", "--no-dsh"], sb.env);
    assert.equal(r2.status, 0, r2.stdout);
    assert.match(r2.stdout, /dsh\s+<- DSH plugin @smileynet\/dsh-example/);
    assert.equal(existsSync(join(sb.home, ".dsh", "skills", "example")), false);
  } finally { removeTree(sb.home); }
});

test("qwen: build flattens skills, emits QWEN.md bridge, and enabled extension prevents ~/.agents/skills duplication", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "qwen-out");
    const r = runWithEnv(["qwen", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(r.status, 0, r.stdout);
    const manifest = JSON.parse(readFileSync(join(out, "qwen-extension.json"), "utf8"));
    assert.equal(manifest.name, "example");
    assert.equal(manifest.contextFileName, "QWEN.md");
    assert.ok(existsSync(join(out, "skills", "example", "SKILL.md")));
    assert.match(readFileSync(join(out, "QWEN.md"), "utf8"), /example:<skill>/);
    assert.equal(existsSync(join(out, "AGENTS.md")), false);

    // Register the linked extension under ~/.qwen/extensions/example; deploy must avoid ~/.qwen/skills and ~/.agents/skills.
    const ext = join(sb.home, ".qwen", "extensions", "example");
    mkdirSync(ext, { recursive: true });
    writeFileSync(join(ext, ".qwen-extension-install.json"), JSON.stringify({ type: "link", source: out }));
    const r2 = runWithEnv(["--pack", pack, "--no-agy", "--no-qwen"], sb.env);
    assert.equal(r2.status, 0, r2.stdout);
    assert.match(r2.stdout, /qwen\s+<- Qwen extension example/);
    assert.equal(existsSync(join(sb.home, ".qwen", "skills", "example")), false);
    assert.equal(existsSync(join(sb.home, ".agents", "skills", "example")), false);
  } finally { removeTree(sb.home); }
});

test("kimi-code: default deploy selects ~/.kimi-code/skills without duplicating ~/.agents/skills", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home);
    mkdirSync(join(sb.home, ".kimi-code"), { recursive: true });
    const r = runWithEnv(["--pack", pack, "--no-agy"], sb.env);
    assert.equal(r.status, 0, r.stdout);
    assert.ok(existsSync(join(sb.home, ".kimi-code", "skills", "example", "SKILL.md")));
    assert.equal(existsSync(join(sb.home, ".agents", "skills", "example")), false);
    const audited = runWithEnv(["audit", "--json", "--pack", pack], sb.env);
    assert.equal(audited.status, 0, audited.stdout);
    assert.ok(!JSON.parse(audited.stdout).findings.some((s) => s.includes("kimi-code sees")));
  } finally { removeTree(sb.home); }
});

test("qwen: build stages claudeFiles when hooks are declared and stays idempotent", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "qwen-hooks-out");
    mkdirSync(join(pack, ".claude-plugin", "hooks"), { recursive: true });
    writeFileSync(join(pack, ".claude-plugin", "claude-hooks.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "node \"${CLAUDE_PLUGIN_ROOT}/.claude-plugin/hooks/session-start.mjs\"" }] }] } }) + "\n");
    writeFileSync(join(pack, ".claude-plugin", "hooks", "session-start.mjs"), "#!/usr/bin/env node\n");
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({
      name: "example",
      version: "1.0.0",
      hooks: "./.claude-plugin/claude-hooks.json",
      metadata: { deploy: { claudeFiles: [".claude-plugin/claude-hooks.json", ".claude-plugin/hooks/session-start.mjs"] } },
    }) + "\n");
    const r1 = runWithEnv(["qwen", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(r1.status, 0, r1.stdout + r1.stderr);
    const manifest = JSON.parse(readFileSync(join(out, "qwen-extension.json"), "utf8"));
    assert.deepEqual(manifest.hooks, { SessionStart: [{ hooks: [{ type: "command", command: "node", args: ["${extensionPath}/.claude-plugin/hooks/session-start.mjs"] }] }] });
    assert.ok(existsSync(join(out, ".claude-plugin", "claude-hooks.json")));
    assert.ok(existsSync(join(out, ".claude-plugin", "hooks", "session-start.mjs")));
    const r2 = runWithEnv(["qwen", "build", "--pack", pack, "--out", out], sb.env);
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.match(r2.stdout, /build is up to date/);
    writeFileSync(join(pack, ".claude-plugin", "claude-hooks.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: "command", command: "bash run.sh" }] }] } }));
    const r3 = runWithEnv(["qwen", "build", "--pack", pack, "--out", out], sb.env);
    assert.notEqual(r3.status, 0);
    assert.match(r3.stdout + r3.stderr, /qwen hook command must be node/);
  } finally { removeTree(sb.home); }
});

test("qwen: build includes declared conditional rules and refuses a missing one", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), out = join(sb.home, "qwen-rules-out"), rule = join(pack, "rules", "tickets.md");
    const text = "---\npaths:\n  - \".tickets/**/*.md\"\n---\nRule\n";
    mkdirSync(dirname(rule)); writeFileSync(rule, text);
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "example", version: "1.0.0", metadata: { deploy: { qwenRules: ["rules/tickets.md"] } } }) + "\n");
    const build = () => runWithEnv(["qwen", "build", "--pack", pack, "--out", out], sb.env);
    const built = build();
    assert.equal(built.status, 0, built.stdout + built.stderr);
    assert.equal(readFileSync(join(out, "rules", "tickets.md"), "utf8"), text);
    rmSync(rule);
    const missing = build();
    assert.notEqual(missing.status, 0);
    assert.match(missing.stdout + missing.stderr, /qwen extension file missing: rules\/tickets\.md/);
  } finally { removeTree(sb.home); }
});

test("package boundary excludes repo history, rewrites links to GitHub, preserves sameAppContent, and enforces size budget", async () => {
  const { sameAppContent } = await import("./deploy.mjs");
  const sb = homeSandbox();
  try {
    const pack = join(sb.home, "source");
    const skill = join(pack, "skills", "bucket", "example");
    mkdirSync(skill, { recursive: true });
    mkdirSync(join(pack, ".claude-plugin"), { recursive: true });
    mkdirSync(join(pack, ".tickets"), { recursive: true });
    mkdirSync(join(pack, "docs", "agents", "research", "evidence"), { recursive: true });
    mkdirSync(join(pack, "docs", "agents", "handoffs"), { recursive: true });
    writeFileSync(join(pack, "LICENSE"), "MIT\n");
    writeFileSync(join(pack, "NOTICE"), "Notice\n");
    writeFileSync(join(skill, "LICENSE"), "MIT\n");
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({
      name: "example",
      version: "1.2.3",
      repository: "https://github.com/smileynet/example",
      skills: ["./skills/bucket"],
      metadata: { deploy: { legalFiles: ["LICENSE", "NOTICE"], skillLicenseFiles: ["LICENSE"] } },
    }) + "\n");
    writeFileSync(join(pack, "docs", "guide.md"), "Runtime guide.\n");
    writeFileSync(join(pack, ".tickets", "1-note.md"), "Ticket history\n");
    writeFileSync(join(pack, "docs", "plan.md"), "Plan table\n");
    writeFileSync(join(pack, "docs", "status.html"), "<html></html>\n");
    writeFileSync(join(pack, "docs", "agents", "research", "note.md"), "[Evidence](evidence/big.bin)\n");
    writeFileSync(join(pack, "docs", "agents", "research", "evidence", "big.bin"), Buffer.alloc(64, 1));
    writeFileSync(join(pack, "docs", "agents", "handoffs", "h.md"), "Handoff\n");
    writeFileSync(join(skill, "SKILL.md"), [
      "---",
      "name: example",
      "description: Boundary fixture",
      "---",
      "[Guide](../../../docs/guide.md)",
      "[Ticket](../../../.tickets/1-note.md#context)",
      "[Plan](../../../docs/plan.md)",
      "[Dashboard](../../../docs/status.html#overview)",
      "[Research](../../../docs/agents/research/note.md)",
      "[ResearchDir](../../../docs/agents/research)",
      "[Handoff](../../../docs/agents/handoffs/h.md)",
      "",
    ].join("\n"));

    const agyOut = join(sb.home, "agy-out");
    const kcOut = join(sb.home, "kc-out");
    const dshOut = join(sb.home, "dsh-out");
    const qwenOut = join(sb.home, "qwen-out");
    const bareOut = join(sb.home, "bare-out");

    for (const [cmd, out] of [
      [["agy", "build", "--pack", pack, "--out", agyOut], agyOut],
      [["kirocrew", "build", "--pack", pack, "--out", kcOut], kcOut],
      [["dsh", "build", "--pack", pack, "--out", dshOut], dshOut],
      [["qwen", "build", "--pack", pack, "--out", qwenOut], qwenOut],
      [["install", "--pack", pack, "--root", bareOut, "--no-agy"], join(bareOut, ".resources-example")],
    ]) {
      const r = runWithEnv(cmd, sb.env);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.ok(existsSync(join(out, "docs", "guide.md")), `runtime guide kept in ${out}`);
      for (const excluded of [
        ".tickets",
        join("docs", "plan.md"),
        join("docs", "status.html"),
        join("docs", "agents", "research"),
        join("docs", "agents", "handoffs"),
      ]) {
        assert.equal(existsSync(join(out, excluded)), false, `${excluded} excluded from ${out}`);
      }
      const skillMd = out === join(bareOut, ".resources-example")
        ? readFileSync(join(bareOut, "example", "SKILL.md"), "utf8")
        : readFileSync(join(out, "skills", "example", "SKILL.md"), "utf8");
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/blob\/v1\.2\.3\/\.tickets\/1-note\.md#context/);
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/blob\/v1\.2\.3\/docs\/plan\.md/);
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/blob\/v1\.2\.3\/docs\/status\.html#overview/);
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/blob\/v1\.2\.3\/docs\/agents\/research\/note\.md/);
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/tree\/v1\.2\.3\/docs\/agents\/research/);
      assert.match(skillMd, /https:\/\/github\.com\/smileynet\/example\/blob\/v1\.2\.3\/docs\/agents\/handoffs\/h\.md/);
    }

    // Mutating .tickets/ or research/evidence/ leaves kirocrew build content identical.
    const kcPrev = join(sb.home, "kc-prev");
    cpSync(kcOut, kcPrev, { recursive: true });
    writeFileSync(join(pack, ".tickets", "1-note.md"), "Edited ticket\n");
    writeFileSync(join(pack, "docs", "agents", "research", "evidence", "extra.bin"), Buffer.alloc(1024, 2));
    assert.equal(runWithEnv(["kirocrew", "build", "--pack", pack, "--out", kcOut], sb.env).status, 0);
    assert.equal(sameAppContent(kcOut, kcPrev), true, "ticket and evidence edits leave app content identical");

    // check --static reports package size and fails over maxPackageBytes.
    const okCheck = runWithEnv(["check", "--static", "--pack", pack], sb.env);
    assert.equal(okCheck.status, 0, okCheck.stdout + okCheck.stderr);
    assert.match(okCheck.stdout, /package resources: \d+ files, \d+\.\d{2} MB \(budget 5\.00 MB\)/);

    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({
      name: "example",
      version: "1.2.3",
      repository: "https://github.com/smileynet/example",
      skills: ["./skills/bucket"],
      metadata: { deploy: { legalFiles: ["LICENSE", "NOTICE"], skillLicenseFiles: ["LICENSE"], maxPackageBytes: 100 } },
    }) + "\n");
    const overBudget = runWithEnv(["check", "--static", "--pack", pack], sb.env);
    assert.notEqual(overBudget.status, 0);
    assert.match(overBudget.stdout, /over 0\.00 MB budget/);
  } finally { removeTree(sb.home); }
});

test("cross-skill link from installed skill into refused foreign dir projects into .resources-<pack> (263)", () => {
  const sb = homeSandbox({ harnesses: ["kiro"] });
  try {
    const pack = join(sb.home, "pack");
    const foreign = join(pack, "skills", "engineering", "code-review");
    const consumer = join(pack, "skills", "productivity", "delivery-dashboard");
    mkdirSync(join(foreign, "references"), { recursive: true });
    mkdirSync(consumer, { recursive: true });
    mkdirSync(join(pack, ".claude-plugin"), { recursive: true });
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({
      name: "example",
      version: "1.0.0",
      skills: ["./skills/engineering", "./skills/productivity"],
    }) + "\n");
    writeFileSync(join(foreign, "SKILL.md"), "---\nname: code-review\ndescription: Review.\n---\n");
    writeFileSync(join(foreign, "references", "visual-critics.md"), "Visual critic contract.\n");
    writeFileSync(join(foreign, "references", "extra.md"), "Transitive refused note.\n");
    mkdirSync(join(pack, "docs"), { recursive: true });
    writeFileSync(join(pack, "docs", "guide.md"), "See [extra](../skills/engineering/code-review/references/extra.md).\n");
    writeFileSync(join(consumer, "SKILL.md"), "---\nname: delivery-dashboard\ndescription: Status.\n---\nSee [visual](../../engineering/code-review/references/visual-critics.md) and [guide](../../../docs/guide.md).\n");

    // Seed an unowned foreign code-review in ~/.kiro/skills lacking references/visual-critics.md.
    const kiroSkills = join(sb.home, ".kiro", "skills");
    mkdirSync(join(kiroSkills, "code-review"), { recursive: true });
    const foreignSentinel = "---\nname: code-review\n---\nForeign custom copy.\n";
    writeFileSync(join(kiroSkills, "code-review", "SKILL.md"), foreignSentinel);

    const installed = runWithEnv(["install", "--pack", pack, "--root", kiroSkills, "--no-agy"], sb.env);
    assert.equal(installed.status, 0, installed.stdout + installed.stderr);
    assert.match(installed.stdout, /refused code-review/);
    assert.equal(readFileSync(join(kiroSkills, "code-review", "SKILL.md"), "utf8"), foreignSentinel, "foreign copy preserved");
    const manifest = JSON.parse(readFileSync(join(kiroSkills, ".installed-by-example.json"), "utf8"));
    assert.deepEqual(manifest.installed, ["delivery-dashboard"]);
    assert.equal(manifest.resources, ".resources-example");

    const installedMd = readFileSync(join(kiroSkills, "delivery-dashboard", "SKILL.md"), "utf8");
    assert.doesNotMatch(installedMd, /\.\.\/\.\.\/engineering\/code-review\//);
    assert.match(installedMd, /\.\.\/\.resources-example\//);
    const linkTarget = installedMd.match(/\]\(([^)]+)\)/)[1];
    const resolvedTarget = join(kiroSkills, "delivery-dashboard", linkTarget);
    assert.ok(existsSync(resolvedTarget), `linked resource must exist at ${resolvedTarget}`);
    assert.equal(readFileSync(resolvedTarget, "utf8"), "Visual critic contract.\n");
    assert.ok(existsSync(join(kiroSkills, ".resources-example", "skills", "engineering", "code-review", "references", "extra.md")), "transitive shared->refused link projected");

    // Second install stays idempotent; audit has zero 'installed resource missing' findings.
    const repeat = runWithEnv(["install", "--pack", pack, "--root", kiroSkills, "--no-agy"], sb.env);
    assert.equal(repeat.status, 0, repeat.stdout + repeat.stderr);
    assert.match(repeat.stdout, /\(up to date\)/);
    const audited = runWithEnv(["audit", "--pack", pack, "--json"], sb.env);
    const auditData = JSON.parse(audited.stdout);
    assert.equal(auditData.findings.some((f) => f.includes("installed resource missing")), false, JSON.stringify(auditData.findings));

    // When every skill is refused, shared files stay unprojected and repeat installs stay idempotent.
    const allRefusedRoot = join(sb.home, ".agents", "skills");
    mkdirSync(join(allRefusedRoot, "code-review"), { recursive: true });
    mkdirSync(join(allRefusedRoot, "delivery-dashboard"), { recursive: true });
    writeFileSync(join(allRefusedRoot, "code-review", "SKILL.md"), foreignSentinel);
    writeFileSync(join(allRefusedRoot, "delivery-dashboard", "SKILL.md"), foreignSentinel);
    assert.equal(runWithEnv(["install", "--pack", pack, "--root", allRefusedRoot, "--no-agy"], sb.env).status, 0);
    assert.equal(existsSync(join(allRefusedRoot, ".resources-example")), false);
    const allRefusedRepeat = runWithEnv(["install", "--pack", pack, "--root", allRefusedRoot, "--no-agy"], sb.env);
    assert.equal(allRefusedRepeat.status, 0);
    assert.match(allRefusedRepeat.stdout, /\(up to date\)/);
  } finally { removeTree(sb.home); }
});

test("duplicate shared/antigravity discovery preserves foreign edits and resolves cleanly after external archive (130)", () => {
  const sb = homeSandbox({ harnesses: ["codex", "opencode"], codex: true });
  try {
    const pack = join(sb.home, "pack");
    const dmDir = join(pack, "skills", "engineering", "data-modeling");
    const otherDir = join(pack, "skills", "engineering", "tdd");
    mkdirSync(dmDir, { recursive: true });
    mkdirSync(otherDir, { recursive: true });
    mkdirSync(join(pack, ".claude-plugin"), { recursive: true });
    mkdirSync(join(pack, ".codex-plugin"), { recursive: true });
    const manifest = { name: "example", version: "1.0.0", skills: ["./skills/engineering"] };
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify(manifest) + "\n");
    writeFileSync(join(pack, ".codex-plugin", "plugin.json"), JSON.stringify(manifest) + "\n");
    writeFileSync(join(dmDir, "SKILL.md"), "---\nname: data-modeling\ndescription: Pack DM.\n---\nPack copy.\n");
    writeFileSync(join(otherDir, "SKILL.md"), "---\nname: tdd\ndescription: Pack TDD.\n---\nPack TDD.\n");

    // Seed enabled Codex plugin, Antigravity plugin, and bare ~/.gemini/antigravity-cli/skills copy.
    const codexCached = join(sb.home, ".codex", "plugins", "cache", "example", "example", "1.0.0");
    mkdirSync(join(codexCached, ".codex-plugin"), { recursive: true });
    cpSync(join(pack, "skills"), join(codexCached, "skills"), { recursive: true });
    writeFileSync(join(codexCached, ".codex-plugin", "plugin.json"), JSON.stringify(manifest) + "\n");
    writeFileSync(join(sb.home, ".codex", "config.toml"), '[plugins."example@example"]\nenabled = true\n');

    const agyPlugin = join(sb.home, ".gemini", "config", "plugins", "example");
    mkdirSync(join(agyPlugin, "skills"), { recursive: true });
    cpSync(dmDir, join(agyPlugin, "skills", "data-modeling"), { recursive: true });
    cpSync(otherDir, join(agyPlugin, "skills", "tdd"), { recursive: true });
    writeFileSync(join(agyPlugin, "plugin.json"), JSON.stringify({ name: "example", version: "1.0.0" }) + "\n");
    const agyCliCopy = join(sb.home, ".gemini", "antigravity-cli", "skills", "data-modeling");
    mkdirSync(agyCliCopy, { recursive: true });
    writeFileSync(join(agyCliCopy, "SKILL.md"), "---\nname: data-modeling\ndescription: Old CLI copy.\n---\nOld bare copy.\n");

    // Seed user-managed shared ~/.agents/skills/data-modeling with unique edits + reference, plus unrelated skill.
    const sharedRoot = join(sb.home, ".agents", "skills");
    const sharedDm = join(sharedRoot, "data-modeling");
    const sharedNotes = "Unique user note line.\n";
    const sharedSkillText = "---\nname: data-modeling\ndescription: Custom shared.\n---\nSee [notes](references/local-notes.md).\n";
    mkdirSync(join(sharedDm, "references"), { recursive: true });
    writeFileSync(join(sharedDm, "SKILL.md"), sharedSkillText);
    writeFileSync(join(sharedDm, "references", "local-notes.md"), sharedNotes);
    const unrelatedDir = join(sharedRoot, "custom-unrelated");
    mkdirSync(unrelatedDir, { recursive: true });
    const unrelatedText = "---\nname: custom-unrelated\ndescription: Unrelated.\n---\nKeep me.\n";
    writeFileSync(join(unrelatedDir, "SKILL.md"), unrelatedText);

    // Seed portfolio with an inventory-only neighbor sharing skill name `tdd`.
    const neighbor = join(sb.home, "neighbor");
    mkdirSync(join(neighbor, "skills", "tdd"), { recursive: true });
    writeFileSync(join(neighbor, "skills", "tdd", "SKILL.md"), "---\nname: tdd\ndescription: Neighbor.\n---\n");
    const portfolioFile = join(sb.home, "skill-packs.json");
    writeFileSync(portfolioFile, JSON.stringify({
      packs: [
        { name: "example", path: pack },
        { name: "neighbor", path: neighbor, skillRoots: ["./skills"], inventoryOnly: true },
      ],
    }) + "\n");

    const env = {
      ...sb.env,
      TEST_PACK: pack,
      TEST_PLUGIN_LIST: JSON.stringify({ installed: [{ pluginId: "example@example", name: "example", marketplaceName: "example", version: "1.0.0", enabled: true, installedPath: codexCached, source: { source: "local", path: pack } }] }),
    };

    for (const args of [
      ["install", "--pack", pack, "--dry-run", "--no-agy"],
      ["install", "--pack", pack, "--no-agy"],
      ["install", "--pack", pack, "--no-agy"],
    ]) {
      const r = runWithEnv(args, env);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.equal(readFileSync(join(sharedDm, "SKILL.md"), "utf8"), sharedSkillText);
      assert.equal(readFileSync(join(sharedDm, "references", "local-notes.md"), "utf8"), sharedNotes);
      assert.equal(readFileSync(join(unrelatedDir, "SKILL.md"), "utf8"), unrelatedText);
    }
    const ocManifest = JSON.parse(readFileSync(join(sb.home, ".config", "opencode", "skills", ".installed-by-example.json"), "utf8"));
    assert.deepEqual(ocManifest.installed, ["data-modeling", "tdd"]);
    assert.equal(existsSync(join(sharedRoot, ".installed-by-example.json")), false, "shared foreign root must not be claimed");

    const beforeAudit = JSON.parse(runWithEnv(["audit", "--pack", pack, "--portfolio", portfolioFile, "--json"], env).stdout);
    assert.equal(beforeAudit.status, "fail");
    assert.ok(beforeAudit.findings.some((f) => /codex sees 1 skill\(s\) twice: data-modeling/.test(f)), JSON.stringify(beforeAudit.findings));
    assert.ok(beforeAudit.findings.some((f) => /opencode sees 1 skill\(s\) twice: data-modeling/.test(f)), JSON.stringify(beforeAudit.findings));
    assert.ok(beforeAudit.findings.some((f) => /antigravity sees 1 skill\(s\) twice: data-modeling/.test(f)), JSON.stringify(beforeAudit.findings));
    assert.ok(beforeAudit.notices.some((n) => /cross-pack overlap \(inventory-only\): tdd/.test(n)), JSON.stringify(beforeAudit.notices));

    // Archive duplicate shared & Antigravity bare copies outside all discovery roots with checksum manifest + diff.
    const archiveDir = join(sb.home, "archives", "2026-12-03");
    mkdirSync(archiveDir, { recursive: true });
    cpSync(sharedDm, join(archiveDir, "shared-data-modeling"), { recursive: true });
    cpSync(agyCliCopy, join(archiveDir, "agy-cli-data-modeling"), { recursive: true });
    const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
    writeFileSync(join(archiveDir, "manifest.json"), JSON.stringify({
      files: {
        "shared-data-modeling/SKILL.md": sha256(join(archiveDir, "shared-data-modeling", "SKILL.md")),
        "shared-data-modeling/references/local-notes.md": sha256(join(archiveDir, "shared-data-modeling", "references", "local-notes.md")),
        "agy-cli-data-modeling/SKILL.md": sha256(join(archiveDir, "agy-cli-data-modeling", "SKILL.md")),
      },
      diffSummary: "Retained unique edits before removal from discovery roots.",
    }) + "\n");
    rmSync(sharedDm, { recursive: true, force: true });
    rmSync(agyCliCopy, { recursive: true, force: true });

    assert.equal(runWithEnv(["install", "--pack", pack, "--no-agy"], env).status, 0);
    const afterAudit = JSON.parse(runWithEnv(["audit", "--pack", pack, "--portfolio", portfolioFile, "--json"], env).stdout);
    assert.equal(afterAudit.findings.some((f) => /sees \d+ skill\(s\) twice/.test(f)), false, JSON.stringify(afterAudit.findings));
    assert.ok(afterAudit.inventory.some((i) => i.harness === "codex" && i.skills.includes("data-modeling")));
    assert.ok(afterAudit.inventory.some((i) => i.harness === "antigravity" && i.skills.includes("data-modeling")));
    assert.equal(readFileSync(join(unrelatedDir, "SKILL.md"), "utf8"), unrelatedText);
  } finally { removeTree(sb.home); }
});

test("agy: Windows lock error hands off cleanly while non-lock install failure throws", () => {
  const sb = homeSandbox();
  try {
    mkdirSync(join(sb.home, ".config", "grey-matter"), { recursive: true });
    writeFileSync(join(sb.home, ".config", "grey-matter", "antigravity.json"), JSON.stringify({ classification: "personal", binding: machineBinding() }));
    const existing = join(sb.home, ".gemini", "config", "plugins", "sample");
    mkdirSync(existing, { recursive: true });
    writeFileSync(join(existing, "sentinel.txt"), "keep-me\n");
    const pack = join(sb.home, "pack");
    mkdirSync(join(pack, ".claude-plugin"), { recursive: true });
    writeFileSync(join(pack, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "sample", version: "1.0.0" }));
    mkdirSync(join(pack, "skills", "demo"), { recursive: true });
    writeFileSync(join(pack, "skills", "demo", "SKILL.md"), "---\nname: demo\ndescription: demo skill\n---\nDemo\n");

    const hook = join(sb.home, "fake-agy.cjs");
    writeFileSync(hook, `
      const cp = require("node:child_process");
      for (const key of ["spawnSync", "execFileSync"]) {
        const orig = cp[key];
        cp[key] = function (bin, args, ...rest) {
          if (!/(^|[\\\\/])agy(\\.exe)?$/i.test(bin)) return orig(bin, args, ...rest);
          if (args[0] === "--version") return key === "spawnSync" ? { status: 0, stdout: "1.6.1\\n", stderr: "" } : "1.6.1\\n";
          if (args[1] === "validate") return key === "spawnSync" ? { status: 0, stdout: "ok\\n", stderr: "" } : "ok\\n";
          if (args[1] === "install") {
            const msg = process.env.TEST_AGY_INSTALL_ERR || "";
            if (key === "spawnSync") return { status: 1, stdout: "", stderr: msg };
            throw Error(msg);
          }
          return orig(bin, args, ...rest);
        };
      }
      require("node:module").syncBuiltinESMExports();
    `);
    const env = { ...sb.env, NODE_OPTIONS: `--require ${JSON.stringify(hook.replaceAll("\\", "/"))}` };

    const locked = runWithEnv(["agy", "install", "--pack", pack], {
      ...env,
      TEST_AGY_INSTALL_ERR: "Error: failed to copy plugin: rename previous: Access is denied.\n",
    });
    assert.equal(locked.status, 0, locked.stdout + locked.stderr);
    assert.match(locked.stdout, /warning: agy plugin sample could not be replaced/);
    assert.match(locked.stdout, /agy plugin install /);
    assert.equal(readFileSync(join(existing, "sentinel.txt"), "utf8"), "keep-me\n");

    const other = runWithEnv(["agy", "install", "--pack", pack], {
      ...env,
      TEST_AGY_INSTALL_ERR: "fatal: corrupt manifest\n",
    });
    assert.notEqual(other.status, 0, other.stdout + other.stderr);
    assert.match(other.stderr + other.stdout, /corrupt manifest/);
    assert.equal(readFileSync(join(existing, "sentinel.txt"), "utf8"), "keep-me\n");
  } finally { removeTree(sb.home); }
});

test("install ends with every app left on an older copy, and says nothing once all are current", () => {
  const sb = homeSandbox();
  try {
    const pack = smallPack(sb.home), at = (...parts) => join(sb.home, ...parts);
    const put = (path, text = "old\n") => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
    put(join(pack, ".codex-plugin", "plugin.json"), JSON.stringify({ name: "example", version: "1.0.0" }));
    for (const name of ["codex", "codex.exe"]) rmSync(at("bin", name), { force: true });
    put(at(".codex", "config.toml"), '[plugins."example@market"]\nenabled = true\n');
    put(at(".zcode", "cli", "config.json"), JSON.stringify({ plugins: { enabledPlugins: { "example@market": true } } }));
    put(at(".dsh", "profiles", "headless", "package.json"), JSON.stringify({ dsh: { profile: { bundles: ["@smileynet/dsh-example"] } } }));
    const copies = {
      codex: at(".codex", "plugins", "cache", "market", "example", "1.0.0"),
      zcode: at(".zcode", "cli", "plugins", "cache", "market", "example", "1.0.0"),
      dsh: at(".dsh", "profiles", "headless", "node_modules", "@smileynet", "dsh-example"),
      qwen: at(".qwen", "extensions", "example"),
      crew: at(".kiro", "crew", "apps", "example"),
    };
    for (const dir of Object.values(copies)) put(join(dir, "old.txt"));
    put(join(copies.qwen, "qwen-extension.json"), "{}");
    put(at(".gemini", "config", "plugins", "example", "old.txt"));
    const hook = at("fake-agy.cjs");
    writeFileSync(hook, `
      const cp = require("node:child_process");
      for (const key of ["spawnSync", "execFileSync"]) {
        const orig = cp[key];
        cp[key] = function (bin, args, ...rest) {
          if (bin !== "agy") return orig(bin, args, ...rest);
          return args[1] === "install" ? { status: 1, stdout: "", stderr: "Access is denied." } : { status: 0, stdout: "", stderr: "" };
        };
      }
      require("node:module").syncBuiltinESMExports();
    `);
    const env = { ...sb.env, NODE_OPTIONS: `${sb.env.NODE_OPTIONS ?? ""} --require ${JSON.stringify(hook.replaceAll("\\", "/"))}` };

    const stale = runWithEnv(["--pack", pack], env);
    assert.equal(stale.status, 0, stale.stdout);
    const tail = stale.stdout.split("installed 1 skills.\n\nstill on an older copy:\n")[1];
    assert.ok(tail, stale.stdout);
    const lines = tail.trimEnd().split("\n");
    assert.deepEqual(lines.filter((_, i) => i % 2 === 0).map((line) => line.trim().split(" (example)")[0]),
      ["Codex", "ZCode", "DSH profile headless", "Qwen", "Antigravity", "Kiro Crew"]);
    const commands = lines.filter((_, i) => i % 2 === 1);
    [/codex plugin add example@market/, /ZCODE_CLI/, /dsh plugin --profile headless add /, /qwen extensions link /, /agy plugin install /, /kirocrew app install /]
      .forEach((pattern, i) => assert.match(commands[i], pattern));

    for (const [name, built] of Object.entries({ codex: "local-plugin", zcode: "local-plugin", dsh: "dsh-plugin", qwen: "qwen-extension", crew: "kirocrew-app" })) {
      rmSync(copies[name], { recursive: true });
      cpSync(join(pack, "dist", built), copies[name], { recursive: true });
    }
    // Without the agy CLI the deployer replaces only a copy it owns, so start from none.
    rmSync(at(".gemini", "config", "plugins", "example"), { recursive: true });
    const current = runWithEnv(["--pack", pack], sb.env);
    assert.equal(current.status, 0, current.stdout);
    assert.doesNotMatch(current.stdout, /older copy/);
    assert.match(current.stdout, /installed 1 skills\.\n$/);
  } finally { removeTree(sb.home); }
});
