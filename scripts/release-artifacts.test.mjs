import "./test-git-env.mjs";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as tar from "tar";
import { buildArtifacts, verifyArtifacts, extractArtifact } from "./release-artifacts.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// On Windows, PATH can resolve bash to the WSL launcher in System32, which cannot read native paths
// or run this node (ticket 135). Use Git for Windows' own bash, or null when it is absent.
function posixBash() {
  if (process.platform !== "win32") return "bash";
  const exec = spawnSync("git", ["--exec-path"], { encoding: "utf8" }).stdout?.trim();
  const bash = exec && resolve(exec, "../../../bin/bash.exe");
  return bash && existsSync(bash) ? bash : null;
}
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (repo, ...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };

const seedRoot = mkdtempSync(join(tmpdir(), "release-artifact-seed-"));
after(() => rmSync(seedRoot, { recursive: true, force: true }));
let seed;
const commit = (repo) => { git(repo, "add", "-A"); git(repo, "commit", "--no-verify", "-m", "Fixture inputs"); return git(repo, "rev-parse", "HEAD"); };

function seedFixture() {
  const repo = join(seedRoot, "repo");
  mkdirSync(repo);
  git(repo, "init", "-b", "main");
  const pack = { name: "example", version: "0.2.0", description: "Fixture", skills: ["./skills"], metadata: { deploy: { legalFiles: ["LICENSE", "NOTICE"], skillLicenseFiles: ["LICENSE"], runtimeFiles: ["scripts/command.mjs"] } } };
  put(join(repo, ".claude-plugin/plugin.json"), JSON.stringify(pack));
  put(join(repo, ".claude-plugin/marketplace.json"), JSON.stringify({ name: "example", plugins: [{ name: "example", source: "./" }] }));
  put(join(repo, ".codex-plugin/plugin.json"), JSON.stringify({ name: "example", version: "0.2.0", skills: "./skills/" }));
  put(join(repo, ".kimi-plugin/kimi.plugin.json"), JSON.stringify({ name: "example", version: "0.2.0", skills: "./skills/" }));
  put(join(repo, ".kimi-plugin/locales/zh-CN.json"), '{"displayName":"Example"}\n');
  put(join(repo, ".kimi-plugin/icon.png"), "fixture icon\n");
  put(join(repo, "skills/example/SKILL.md"), "---\nname: example\ndescription: Fixture skill\n---\n[Guide](../../docs/guide.md)\n");
  put(join(repo, "skills/example/LICENSE"), "retained standalone MIT notice\n");
  put(join(repo, "docs/guide.md"), "[Runner](../scripts/run.mjs)\n");
  put(join(repo, "scripts/run.mjs"), "#!/usr/bin/env node\nconsole.log('fixture');\n");
  chmodSync(join(repo, "scripts/run.mjs"), 0o755);
  put(join(repo, "scripts/command.mjs"), "// Required by command syntax, without a Markdown link.\n");
  put(join(repo, "LICENSE"), "retained root MIT notice\n");
  put(join(repo, "NOTICE"), "retained attribution\n");
  cpSync(join(here, "deploy.mjs"), join(repo, "scripts/deploy.mjs"));
  cpSync(join(here, "build-kimi-plugin.mjs"), join(repo, "scripts/build-kimi-plugin.mjs"));
  for (const file of [".tickets/01.md", ".scratch/result.txt", "target/debug/log", "node_modules/private.txt", ".env", "unrelated.txt"]) put(join(repo, file), "development only\n");
  return { repo, ref: commit(repo) };
}

function fixture(fn) {
  seed ??= seedFixture();
  const dir = mkdtempSync(join(tmpdir(), "release-artifact-test-"));
  const repo = join(dir, "repo"), out = join(dir, "out");
  try {
    execFileSync("git", ["clone", "--shared", "--origin", "fixture-source", seed.repo, repo], { stdio: "pipe" });
    fn({ dir, repo, out, ref: seed.ref, commit: () => commit(repo), build: (extra = {}) => buildArtifacts({ repo, ref: git(repo, "rev-parse", "HEAD"), out, ...extra }) });
  }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test("five bundles retain resources/notices/modes, exclude unrelated files, and verify after source removal", () => fixture(({ repo, out, build }) => {
  const metadata = build();
  assert.equal(metadata.assets.length, 5);
  assert.equal(metadata.skills, 1);
  assert.equal(metadata.verification.native, "not-run");
  for (const asset of metadata.assets) {
    const prefix = asset.host === "kimi" ? "skills/.resources-example/" : "";
    for (const file of ["README.md", "skills/example/LICENSE", `${prefix}LICENSE`, `${prefix}NOTICE`, `${prefix}docs/guide.md`, `${prefix}scripts/run.mjs`, `${prefix}scripts/command.mjs`]) assert.ok(asset.files[file], `${asset.host}: ${file}`);
    for (const file of Object.keys(asset.files)) assert.doesNotMatch(file, /\.tickets|\.scratch|node_modules|target|\.env|unrelated\.txt|\.git\//);
    if (process.platform !== "win32") assert.equal(asset.files[`${prefix}scripts/run.mjs`].executable, 0o111);
  }
  rmSync(repo, { recursive: true });
  assert.equal(verifyArtifacts(out).candidateSha, metadata.candidateSha);
}));

for (const [kind, guide] of [
  ["fenced", "```text\nunclosed[\n```\n[Recorded\nevidence](evidence.json)\n"],
  ["inline", "`unclosed[` [**`Recorded evidence`**](evidence.json)\n"],
]) for (const present of [true, false]) test(`unmatched example brackets: ${kind}, resource ${present ? "present" : "missing"}`, () => fixture(({ repo, out, commit, build }) => {
  put(join(repo, "docs/guide.md"), guide);
  const evidence = '{"status":"pass"}\n';
  if (present) put(join(repo, "docs/evidence.json"), evidence);
  commit();
  if (!present) {
    assert.throws(build, /package resource missing.*evidence\.json/);
    assert.equal(existsSync(out), false);
    return;
  }
  const metadata = build();
  for (const asset of metadata.assets) {
    const path = asset.host === "kimi" ? "skills/.resources-example/docs/evidence.json" : "docs/evidence.json";
    assert.ok(asset.files[path], asset.host);
  }
  rmSync(repo, { recursive: true });
  assert.equal(verifyArtifacts(out).candidateSha, metadata.candidateSha);
}));

test("hooks declared for Claude ship in the Claude and Qwen bundles and are absent from the others", () => fixture(({ dir, repo, commit, build }) => {
  const manifestPath = join(repo, ".claude-plugin/plugin.json");
  const manifest = JSON.parse(readFileSync(manifestPath));
  manifest.hooks = "./.claude-plugin/claude-hooks.json";
  manifest.metadata.deploy.claudeFiles = [".claude-plugin/claude-hooks.json", ".claude-plugin/hooks/run.mjs"];
  put(manifestPath, JSON.stringify(manifest));
  put(join(repo, ".claude-plugin/claude-hooks.json"), JSON.stringify({ hooks: { SessionStart: [] } }));
  put(join(repo, ".claude-plugin/hooks/run.mjs"), "// Claude-only handler\n");
  commit();
  const metadata = build();
  for (const asset of metadata.assets) {
    for (const path of manifest.metadata.deploy.claudeFiles) assert.equal(Boolean(asset.files[path]), ["claude", "qwen"].includes(asset.host), `${asset.host}: ${path}`);
    assert.equal(Boolean(asset.files["hooks/hooks.json"]), false);
    assert.equal(Boolean(asset.files["hooks.json"]), false);
    if (asset.host !== "codex") continue;
    const tree = join(dir, "codex-extracted");
    extractArtifact(join(dir, "out", asset.name), tree, asset.files);
    const compatibilityManifest = JSON.parse(readFileSync(join(tree, ".claude-plugin/plugin.json")));
    assert.equal(compatibilityManifest.hooks, undefined);
    assert.equal(compatibilityManifest.metadata.deploy.claudeFiles, undefined);
  }
}));

test("Qwen bundle has a native manifest, name bridge and no unresolved declared file", () => fixture(({ dir, out, build }) => {
  const metadata = build(), asset = metadata.assets.find((item) => item.host === "qwen");
  const tree = join(dir, "qwen-extracted");
  extractArtifact(join(out, asset.name), tree, asset.files);
  const manifest = JSON.parse(readFileSync(join(tree, "qwen-extension.json")));
  assert.deepEqual([manifest.name, manifest.version, manifest.contextFileName], ["example", "0.2.0", "QWEN.md"]);
  assert.match(readFileSync(join(tree, "QWEN.md"), "utf8"), /example:<skill>/);
  assert.match(readFileSync(join(tree, "README.md"), "utf8"), /qwen extensions install/);
}));

test("build uses committed bytes and repeats without changing output or git state", () => fixture(({ repo, out, build }) => {
  const before = git(repo, "show-ref");
  const first = build();
  const bytes = Object.fromEntries(readdirSync(out).map((name) => [name, hash(readFileSync(join(out, name)))]));
  put(join(repo, "skills/example/SKILL.md"), "uncommitted invalid frontmatter\n");
  assert.deepEqual(build(), first);
  assert.deepEqual(Object.fromEntries(readdirSync(out).map((name) => [name, hash(readFileSync(join(out, name)))])), bytes);
  assert.equal(git(repo, "show-ref"), before);
}));

for (const [name, mutate, expected] of [
  ["mismatched version", ({ repo }) => put(join(repo, ".codex-plugin/plugin.json"), '{"name":"example","version":"9.0.0"}'), /source version mismatch/],
  ["missing resource", ({ repo }) => rmSync(join(repo, "docs/guide.md")), /package resource missing/],
  ["missing notice", ({ repo }) => rmSync(join(repo, "NOTICE")), /required legal artifact/],
  ["malformed YAML", ({ repo }) => put(join(repo, "skills/example/SKILL.md"), "---\nname: example\ndescription: invalid: colon\n---\n"), /skill validation failed/],
  ["declared credential file", ({ repo }) => { const p = join(repo, ".claude-plugin/plugin.json"), value = JSON.parse(readFileSync(p)); value.metadata.deploy.runtimeFiles.push(".env"); put(p, JSON.stringify(value)); }, /excluded development\/credential path/],
  ["private hook config missing from closure", ({ repo }) => { const p = join(repo, ".claude-plugin/plugin.json"), value = JSON.parse(readFileSync(p)); value.hooks = "./.claude-plugin/hooks.json"; put(p, JSON.stringify(value)); }, /hook config must be declared/],
  ["private file outside Claude subtree", ({ repo }) => { const p = join(repo, ".claude-plugin/plugin.json"), value = JSON.parse(readFileSync(p)); value.metadata.deploy.claudeFiles = ["scripts/command.mjs"]; put(p, JSON.stringify(value)); }, /must stay under/],
  ["private file in shared closure", ({ repo }) => { const p = join(repo, ".claude-plugin/plugin.json"), value = JSON.parse(readFileSync(p)); value.metadata.deploy.claudeFiles = [".claude-plugin/private.mjs"]; value.metadata.deploy.runtimeFiles.push(".claude-plugin/private.mjs"); put(join(repo, ".claude-plugin/private.mjs"), "// private\n"); put(p, JSON.stringify(value)); }, /must not enter shared resource closure/],
]) test(`rejects ${name} before installing output`, () => fixture((context) => {
  mutate(context); context.commit();
  assert.throws(() => context.build(), expected);
  assert.equal(existsSync(context.out), false);
}));

test("changed committed source cannot replace an existing artifact identity", () => fixture(({ repo, out, commit, build }) => {
  const original = build();
  put(join(repo, "scripts/run.mjs"), "console.log('changed');\n"); commit();
  assert.throws(() => build(), /existing output belongs to different/);
  assert.equal(verifyArtifacts(out).candidateSha, original.candidateSha);
}));

for (const state of ["matching", "wrong-authority", "stale-lock"]) test(`Cargo authority and lock: ${state}`, () => fixture(({ repo, commit, build }) => {
  put(join(repo, "Cargo.toml"), '[package]\nname = "example"\nversion = "0.2.0"\nedition = "2021"\n');
  put(join(repo, "src/main.rs"), "fn main() {}\n");
  put(join(repo, "Cargo.lock"), 'version = 4\n[[package]]\nname = "example"\nversion = "0.2.0"\n');
  if (state !== "matching") put(join(repo, "Cargo.toml"), '[package]\nname = "example"\nversion = "0.3.0"\nedition = "2021"\n');
  if (state === "wrong-authority") put(join(repo, "Cargo.lock"), 'version = 4\n[[package]]\nname = "example"\nversion = "0.3.0"\n');
  if (state === "stale-lock") {
    for (const file of [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".kimi-plugin/kimi.plugin.json"]) {
      const path = join(repo, file), value = JSON.parse(readFileSync(path)); value.version = "0.3.0"; put(path, JSON.stringify(value));
    }
  }
  commit();
  if (state === "matching") assert.equal(build().version, "0.2.0");
  else assert.throws(() => build(), state === "wrong-authority" ? /Cargo authority differs/ : /Cargo.lock root package version differs/);
}));

test("committed symlinks are rejected before extraction or output writes", () => fixture(({ repo, out, build }) => {
  // Seed Git's link mode directly, independent of Windows checkout/privilege settings.
  put(join(repo, "link-target"), "../../outside");
  const blob = git(repo, "hash-object", "-w", "link-target");
  git(repo, "update-index", "--add", "--cacheinfo", `120000,${blob},skills/example/escape`);
  git(repo, "commit", "--no-verify", "-m", "Committed symlink fixture");
  assert.throws(() => build(), /unsupported archive entry/);
  assert.equal(existsSync(out), false);
}));

for (const [name, mutate, expected] of [
  ["corrupted asset", (out, metadata) => writeFileSync(join(out, metadata.assets[0].name), "bad bytes"), /stale or corrupted asset/],
  ["missing asset", (out, metadata) => rmSync(join(out, metadata.assets[0].name)), /missing artifact file/],
  ["unexpected output", (out) => put(join(out, "extra.txt"), "unrelated"), /unexpected release output/],
  ["wrong index", (out) => put(join(out, "SHA256SUMS"), "stale"), /checksum index differs/],
]) test(`verify rejects ${name}`, () => fixture(({ out, build }) => {
  const metadata = build(); mutate(out, metadata);
  assert.throws(() => verifyArtifacts(out), expected);
}));

test("CLI validation failures use structured fail/exit 1", () => fixture(({ out }) => {
  const result = spawnSync(process.execPath, [join(here, "release-artifacts.mjs"), "verify", "--out", out], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.equal(JSON.parse(result.stderr).status, "fail");
}));

for (const change of ["extra", "changed bytes", "missing", "version", "dangling", "short-readme"]) test(`verify rejects resealed archive with ${change} defect`, () => fixture(({ dir, out, build }) => {
  const metadata = build(), asset = metadata.assets.find((item) => item.host === "agy");
  const tree = join(dir, "tamper"); mkdirSync(tree);
  tar.extractSync({ file: join(out, asset.name), cwd: tree, chmod: true });
  if (change === "extra") put(join(tree, "extra.txt"), "unlisted");
  if (change === "changed bytes") writeFileSync(join(tree, "docs/guide.md"), Buffer.from("changed raw payload\r\n"));
  if (change === "missing") rmSync(join(tree, "docs/guide.md"));
  if (change === "version") { const path = join(tree, "plugin.json"), value = JSON.parse(readFileSync(path)); value.version = "8.0.0"; put(path, JSON.stringify(value)); asset.files["plugin.json"].sha256 = hash(readFileSync(path)); }
  if (change === "dangling") { const path = join(tree, "docs/guide.md"); put(path, "[Missing](missing.md)\n"); asset.files["docs/guide.md"].sha256 = hash(readFileSync(path)); }
  if (change === "short-readme") { const path = join(tree, "README.md"); put(path, "too short\n"); asset.files["README.md"].sha256 = hash(readFileSync(path)); }
  const files = change === "extra" ? [...Object.keys(asset.files), "extra.txt"] : Object.keys(asset.files).filter((path) => existsSync(join(tree, path)));
  tar.createSync({ cwd: tree, file: join(out, asset.name), gzip: true, portable: true, noMtime: true }, files);
  asset.sha256 = hash(readFileSync(join(out, asset.name)));
  const metadataBytes = Buffer.from(JSON.stringify(metadata, null, 2) + "\n");
  put(join(out, "release-metadata.json"), metadataBytes);
  const sums = [...metadata.assets.map((item) => `${item.sha256}  ${item.name}`), `${hash(metadataBytes)}  release-metadata.json`].join("\n") + "\n";
  put(join(out, "SHA256SUMS"), sums);
  assert.throws(() => verifyArtifacts(out), change === "changed bytes"
    ? /extracted file hash differs: docs\/guide\.md/
    : /unexpected archive entry|missing expected|wrong agy bundle|package resource missing|incomplete agy plugin README/);
}));

test("sealed runtime includes its dependency manifest and wrapper works in each non-Kimi host layout", (t) => fixture(({ repo, dir, build, commit }) => {
  const bash = posixBash();
  if (!bash) return t.skip("no Git for Windows bash next to git; the wrapper needs a POSIX bash that reads Windows paths");
  const file = join(repo, ".claude-plugin/plugin.json"), manifest = JSON.parse(readFileSync(file));
  manifest.metadata.deploy.runtimeFiles.push("scripts/release.mjs", "package.json", "package-lock.json"); put(file, JSON.stringify(manifest));
  put(join(repo, "scripts/release.mjs"), 'console.log(JSON.stringify(process.argv.slice(2)));');
  put(join(repo, "package.json"), '{"private":true,"type":"module"}'); put(join(repo, "package-lock.json"), '{"lockfileVersion":3,"packages":{}}');
  put(join(repo, "skills/example/references/release.sh"), readFileSync(join(here, "../skills/meta/release/references/release.sh")));
  commit(); const metadata = build();
  for (const asset of metadata.assets) {
    if (asset.host === "kimi") continue;
    const extracted = join(dir, asset.host); extractArtifact(join(dir, "out", asset.name), extracted, asset.files);
    assert.ok(asset.files["package.json"]); assert.ok(asset.files["package-lock.json"]);
    assert.match(readFileSync(join(extracted, "README.md"), "utf8"), /npm ci --ignore-scripts/);
    const result = spawnSync(bash, [join(extracted, "skills/example/references/release.sh"), "prepare", "--out", "path with spaces"], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr); assert.deepEqual(JSON.parse(result.stdout), ["prepare", "--out", "path with spaces"]);
  }
}));
