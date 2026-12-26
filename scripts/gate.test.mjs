// gate.test.mjs: gate.mjs selection, bounding and outcome classes against disposable repositories.
// Run: node --test scripts/gate.test.mjs
import "./test-git-env.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { removeTree } from "./test-fixtures.mjs";

const GATE = join(dirname(fileURLToPath(import.meta.url)), "gate.mjs");
const ZERO = "0".repeat(40);
const pass = 'process.exit(0)';

function fixture(checks, fn, { fullTriggers = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gate-test-"));
  const repo = join(dir, "repo");
  const git = (...args) => {
    const r = spawnSync("git", args, { cwd: repo, encoding: "utf8" });
    assert.equal(r.status, 0, `git ${args.join(" ")}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const put = (path, body = "x\n") => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), body); };
  const commit = (path, body) => { put(path, body); git("add", "-A"); git("commit", "-qm", path); return git("rev-parse", "HEAD"); };
  try {
    mkdirSync(repo);
    git("init", "-q", "-b", "main");
    mkdirSync(join(repo, "scripts"));
    copyFileSync(GATE, join(repo, "scripts/gate.mjs"));
    put("scripts/gates.json", JSON.stringify({ full_triggers: fullTriggers, checks }));
    const base = commit("README.md");
    git("update-ref", "refs/remotes/origin/main", base);
    const run = (args, { input = "", env = {} } = {}) => {
      const r = spawnSync(process.execPath, ["scripts/gate.mjs", ...args], { cwd: repo, input, encoding: "utf8", env: { ...process.env, ...env } });
      return { status: r.status, out: r.stdout + r.stderr };
    };
    const push = (local, remoteSha, ref = "refs/heads/main") => `${ref} ${local} ${ref} ${remoteSha}\n`;
    fn({ git, commit, run, push, base });
  } finally { removeTree(dir); }
}

const check = (id, scope, body = pass, extra = {}) => ({ id, stage: "pre-push", catches: `${id} failure`, scope, run: ["node", "-e", body], timeout_s: 10, ...extra });
const ran = (out, id) => new RegExp(`\\] +[\\d.]+s  ${id}\\b`).test(out);

const homeCheck = { ...check("home-path", [""]), run: ["node", "scripts/check-home-path.mjs"], always: true };
function installHomeChecker(git) {
  copyFileSync(new URL("./check-home-path.mjs", import.meta.url), join(git("rev-parse", "--show-toplevel"), "scripts/check-home-path.mjs"));
}

test("privacy gate uses the pushed base and rejects leaks removed before the tip", () => fixture([homeCheck], ({ git, commit, run, push }) => {
  installHomeChecker(git);
  const historical = commit("evidence.md", homedir() + "/old\n");
  git("update-ref", "refs/remotes/origin/main", historical);
  const clean = commit("notes.md", "unrelated work\n");
  const first = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(clean, historical) });
  assert.equal(first.status, 0, first.out);
  const leaked = commit("new.md", homedir() + "/new\n");
  const scrubbed = commit("new.md", "no path at the tip\n");
  const blocked = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(scrubbed, historical) });
  assert.equal(blocked.status, 1, blocked.out);
  assert.ok(blocked.out.includes(leaked.slice(0, 12)), blocked.out);
  assert.match(blocked.out, /new.md:1/);
}));

test("privacy gate checks new refs in a multi-ref push independently", () => fixture([homeCheck], ({ git, commit, run, push }) => {
  installHomeChecker(git);
  const baseline = commit("evidence.md", homedir() + "/old\n");
  git("update-ref", "refs/remotes/origin/main", baseline);
  git("checkout", "-qb", "topic");
  const topic = commit("topic.md", homedir() + "/new\n");
  git("checkout", "main");
  const main = commit("notes.md", "clean\n");
  const result = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(main, baseline) + push(topic, ZERO, "refs/heads/topic") });
  assert.equal(result.status, 1, result.out);
  assert.match(result.out, /topic.md:1/);
  assert.match(result.out, /2 commit|at /);
}));

test("existing-ref privacy excludes published branches without narrowing path selection", () => fixture([check("history", ["historical.md"]), homeCheck], ({ git, commit, run, push, base }) => {
  installHomeChecker(git);
  git("checkout", "-qb", "published");
  const published = commit("historical.md", homedir() + "/old\n");
  git("update-ref", "refs/remotes/origin/published", published);
  git("checkout", "main"); commit("notes.md", "unrelated work\n");
  git("merge", "--no-ff", "published", "-m", "merge published evidence");
  const tip = git("rev-parse", "HEAD");
  const result = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(tip, base) });
  assert.equal(result.status, 0, result.out);
  assert.ok(ran(result.out, "history"), result.out);
  const introduced = commit("new.md", homedir() + "/new\n");
  const blocked = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(introduced, base) });
  assert.equal(blocked.status, 1, blocked.out);
  assert.match(blocked.out, /new.md:1/);
  assert.doesNotMatch(blocked.out, /historical.md:1/);
}));

test("privacy pins selected-remote history before checks can move tracking refs", () => fixture([
  check("move-ref", ["new.md"], "require('node:child_process').execFileSync('git', ['update-ref', 'refs/remotes/origin/published', 'HEAD'])"),
  homeCheck,
], ({ git, commit, run, push, base }) => {
  installHomeChecker(git);
  const tip = commit("new.md", homedir() + "/new\n");
  git("update-ref", "refs/remotes/other/published", tip);
  const result = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(tip, base) });
  assert.equal(result.status, 1, result.out);
  assert.match(result.out, /new.md:1/);
}));

test("privacy gate receives the explicit pre-merge base instead of an ambient range", () => fixture([{ ...homeCheck, stage: "pre-merge" }], ({ git, commit, run }) => {
  installHomeChecker(git);
  const before = commit("new.md", "clean\n");
  const tip = commit("new.md", homedir() + "/new\n");
  git("update-ref", "refs/remotes/origin/main", tip);
  const result = run(["pre-merge", "--base", before]);
  assert.equal(result.status, 1, result.out);
  assert.match(result.out, /new.md:1/);
}));

function recordDependentMutation(result, marker, command) {
  if (result.status === 0) writeFileSync(marker, JSON.stringify({ command, outcome: "pass", output: result.out }));
}

test("an empty selection discloses uncommitted changes without judging them", () => fixture([check("a", ["a/"])], ({ git, run }) => {
  const clean = run(["pre-merge"]);
  assert.equal(clean.status, 0, clean.out);
  assert.doesNotMatch(clean.out, /uncommitted changes were not checked/);
  writeFileSync(join(git("rev-parse", "--show-toplevel"), "README.md"), "dirty\n");
  const dirty = run(["pre-merge"]);
  assert.equal(dirty.status, 0, dirty.out);
  assert.match(dirty.out, /uncommitted changes were not checked/);
}));

test("a push touching no scoped path runs nothing", () => fixture([check("a", ["a/"])], ({ commit, run, push, base }) => {
  const head = commit("docs/notes.md");
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(head, base) });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /0 of 1 check/);
}));

test("a two-ref push selects from the union of both ranges", () => fixture([check("a", ["a/"]), check("b", ["b/"]), check("c", ["c/"])], ({ git, commit, run, push, base }) => {
  const main = commit("a/one.txt");
  git("checkout", "-qb", "topic", base);
  const topic = commit("b/two.txt");
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(main, base) + push(topic, ZERO, "refs/heads/topic") });
  assert.equal(r.status, 0, r.out);
  assert.ok(ran(r.out, "a") && ran(r.out, "b") && !ran(r.out, "c"), r.out);
}));

test("a push to a remote's URL is judged like a push to its name", () => fixture([check("a", ["a/"]), check("readme", ["README.md"])], ({ git, commit, run, push }) => {
  const url = "https://example.invalid/owner/repo.git";
  git("remote", "add", "origin", url);
  const head = commit("a/x");
  const pushed = (remote) => run(["pre-push", "--stdin", "--remote", remote], { input: push(head, ZERO, "refs/heads/topic") });
  assert.match(pushed("origin").out, /1 of 2 check.*1 changed path/);
  assert.match(pushed(url).out, /1 of 2 check.*1 changed path/);
  assert.match(pushed("https://example.invalid/other.git").out, /2 of 2 check/, "an unknown URL still selects more");
}));

test("a new branch is judged by the commits the remote does not have", () => fixture([check("a", ["a/"]), check("readme", ["README.md"])], ({ git, commit, run, push }) => {
  git("checkout", "-qb", "topic");
  const head = commit("a/one.txt");
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(head, ZERO, "refs/heads/topic") });
  assert.ok(ran(r.out, "a") && !ran(r.out, "readme"), r.out);
}));

test("a deletion, or an empty push, runs nothing", () => fixture([check("a", ["a/"], "process.exit(1)")], ({ run, base }) => {
  // Read as a range, the all-zeroes local object would fail to resolve and select every check.
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: `(delete) ${ZERO} refs/heads/old ${base}\n` });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /0 of 1 check.*0 changed path/);
  assert.match(run(["pre-push", "--stdin", "--remote", "origin"]).out, /0 of 1 check.*0 changed path/);
}));

test("a failing check blocks and shows its output", () => fixture([check("a", ["a/"], "console.error('manifest broken'); process.exit(3)")], ({ commit, run, push, base }) => {
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(commit("a/x"), base) });
  assert.equal(r.status, 1);
  assert.match(r.out, /FAIL.*a: fail/);
  assert.match(r.out, /manifest broken/);
}));

for (const strategy of ["tree", "parent"]) test(`timeout descendant probe: ${strategy === "tree" ? "tree termination passes" : "parent-only termination is rejected"}`, () => {
  const mark = join(mkdtempSync(join(tmpdir(), "gate-mark-")), "grandchild-pid");
  const stop = join(dirname(mark), "stop");
  const writer = join(dirname(mark), "writer.js");
  writeFileSync(writer, `process.chdir(${JSON.stringify(dirname(mark))}); require('fs').writeFileSync(${JSON.stringify(mark)}, String(process.pid)); setInterval(() => { if (require('fs').existsSync(${JSON.stringify(stop)})) process.exit(0); }, 20); setTimeout(() => process.exit(0), 30000);`);
  // A Node parent on Windows takes its own children down when killed, so the intermediate is a
  // shell, as when a real check launches a tool through cmd, bash or PowerShell. The trailing
  // command stops bash and dash from exec'ing a lone `-c` command in place of the shell, which
  // would leave no intermediate and let a parent-only kill reach the writer itself.
  const run = process.platform === "win32" ? ["cmd", "/c", process.execPath, writer] : ["sh", "-c", `"${process.execPath}" "${writer}"; exit $?`];
  const hung = check("hung", ["a/"], "setInterval(() => {}, 1000)", { timeout_s: 1 });
  const blocked = { ...check("blocked", ["a/"]), run, timeout_s: 3 };
  // Observe after termination returns, while gate.mjs is alive: exiting Node can hide a leak.
  const later = check("later", ["a/"], `
    const pid = Number(require('fs').readFileSync(${JSON.stringify(mark)}, 'utf8'));
    const until = Date.now() + 1000;
    while (true) {
      try { process.kill(pid, 0); }
      catch (error) { if (error.code === 'ESRCH') process.exit(0); throw error; }
      if (Date.now() >= until) { require('fs').writeFileSync(${JSON.stringify(stop)}, 'stop'); console.error('timeout survivor'); process.exit(1); }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  `);
  try {
    fixture([hung, blocked, later], ({ git, commit, run, push, base }) => {
      if (strategy === "parent") {
        const file = join(git("rev-parse", "--show-toplevel"), "scripts/gate.mjs");
        const original = readFileSync(file, "utf8"), mutant = original.replace("killTree(child);", "child.kill();");
        assert.notEqual(mutant, original, "the parent-only control mutation landed");
        writeFileSync(file, mutant);
      }
      const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(commit("a/x"), base) });
      assert.equal(r.status, 1, r.out);
      assert.match(r.out, /hung: timeout/);
      assert.match(r.out, /blocked: timeout/);
      if (strategy === "tree") assert.match(r.out, /\[ok\s*\][^\n]*\blater\b/, r.out);
      else {
        assert.match(r.out, /later: fail/);
        assert.match(r.out, /timeout survivor/);
      }
    });
  } finally {
    writeFileSync(stop, "stop");
    if (existsSync(mark)) {
      const pid = Number(readFileSync(mark, "utf8"));
      const until = Date.now() + 2000;
      while (Date.now() < until) {
        try { process.kill(pid, 0); }
        catch (error) { if (error.code !== "ESRCH") throw error; break; }
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
      }
    }
    removeTree(dirname(mark), { maxRetries: 10 });
  }
});

test("a missing tool is an infrastructure error", () => fixture([{ ...check("a", ["a/"]), run: ["no-such-tool-for-gate-test"] }], ({ commit, run, push, base }) => {
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(commit("a/x"), base) });
  assert.equal(r.status, 1);
  assert.match(r.out, /a: infrastructure error/);
}));

test("only a completed passing gate result permits and records a dependent mutation", () => {
  const cases = [
    { name: "failure", check: check("a", ["a/"], "console.error('rejected'); process.exit(1)") },
    { name: "timeout", check: check("a", ["a/"], "setInterval(() => {}, 1000)", { timeout_s: 0.2 }) },
    { name: "missing executable", check: { ...check("a", ["a/"]), run: ["no-such-tool-for-gate-test"] } },
    { name: "pass", check: check("a", ["a/"], "console.log('all assertions ran'); process.exit(0)") },
  ];
  for (const scenario of cases) fixture([scenario.check], ({ git, commit, run, push, base }) => {
    const root = git("rev-parse", "--show-toplevel");
    const marker = join(root, "dependent-mutation.json");
    const result = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(commit("a/x"), base) });
    recordDependentMutation(result, marker, "commit-or-deploy");
    if (scenario.name === "pass") {
      assert.equal(result.status, 0, result.out);
      assert.deepEqual(JSON.parse(readFileSync(marker, "utf8")), {
        command: "commit-or-deploy", outcome: "pass", output: result.out,
      });
    } else {
      assert.equal(result.status, 1, `${scenario.name}: ${result.out}`);
      assert.equal(existsSync(marker), false, `${scenario.name} must stop the dependent mutation`);
    }
  });
});

test("a locked check temp directory warns with the retained path without failing a passing check", { skip: process.platform !== "win32" }, async () => {
  let holder, holder2, retained, retained2;
  try {
    fixture([], ({ git, commit, run, push, base }) => {
      const repo = git("rev-parse", "--show-toplevel");
      const marker = join(repo, "holder-path"), ready = join(repo, "holder-ready");
      holder = spawn(process.execPath, ["-e", `
        const fs = require('node:fs');
        const timer = setInterval(() => {
          if (!fs.existsSync(${JSON.stringify(marker)})) return;
          process.chdir(fs.readFileSync(${JSON.stringify(marker)}, 'utf8'));
          fs.writeFileSync(${JSON.stringify(ready)}, 'ready');
          clearInterval(timer); setInterval(() => {}, 1000);
        }, 10);
      `], { stdio: "ignore" });
      const body = `
        const fs = require('node:fs');
        fs.writeFileSync(${JSON.stringify(marker)}, process.env.TEMP);
        const until = Date.now() + 5000;
        while (!fs.existsSync(${JSON.stringify(ready)}) && Date.now() < until) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        if (!fs.existsSync(${JSON.stringify(ready)})) process.exit(23);
        console.log('check output retained');
      `;
      writeFileSync(join(repo, "scripts/gates.json"), JSON.stringify({ checks: [check("locked", ["a/"], body)] }));
      const head = commit("a/x");
      const result = run(["pre-push", "--stdin"], { input: push(head, base) });
      retained = readFileSync(marker, "utf8");
      assert.equal(result.status, 0, result.out);
      assert.match(result.out, /\[ok\s*\][^\n]*\blocked\b/);
      assert.doesNotMatch(result.out, /infrastructure error/);
      assert.match(result.out, /warning: Temporary directory cleanup failed; retained/);

      // A failing check with a locked temp directory still reports fail and preserves its output.
      holder.kill();
      holder2 = spawn(process.execPath, ["-e", `
        const fs = require('node:fs');
        const timer = setInterval(() => {
          if (!fs.existsSync(${JSON.stringify(marker + "2")})) return;
          process.chdir(fs.readFileSync(${JSON.stringify(marker + "2")}, 'utf8'));
          fs.writeFileSync(${JSON.stringify(ready + "2")}, 'ready');
          clearInterval(timer); setInterval(() => {}, 1000);
        }, 10);
      `], { stdio: "ignore" });
      const failBody = `
        const fs = require('node:fs');
        fs.writeFileSync(${JSON.stringify(marker + "2")}, process.env.TEMP);
        const until = Date.now() + 5000;
        while (!fs.existsSync(${JSON.stringify(ready + "2")}) && Date.now() < until) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        if (!fs.existsSync(${JSON.stringify(ready + "2")})) process.exit(23);
        console.log('check output retained');
        process.exit(1);
      `;
      writeFileSync(join(repo, "scripts/gates.json"), JSON.stringify({ checks: [check("locked", ["a/"], failBody)] }));
      const head2 = commit("a/y");
      const failed = run(["pre-push", "--stdin"], { input: push(head2, head) });
      retained2 = readFileSync(marker + "2", "utf8");
      assert.equal(failed.status, 1, failed.out);
      assert.match(failed.out, /locked: fail/);
      assert.doesNotMatch(failed.out, /infrastructure error/);
      assert.match(failed.out, /Temporary directory cleanup failed; retained/);
      assert.match(failed.out, /check output retained/);
    });
  } finally {
    if (holder) { holder.kill(); await once(holder, "exit"); }
    if (holder2) { holder2.kill(); await once(holder2, "exit"); }
    if (retained) removeTree(retained);
    if (retained2) removeTree(retained2);
  }
});

test("SKIP is reported, never silent", () => fixture([check("a", ["a/"], "process.exit(1)")], ({ commit, run, push, base }) => {
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(commit("a/x"), base), env: { SKIP: "a" } });
  assert.equal(r.status, 0, r.out);
  assert.match(r.out, /a: skipped \(SKIP\)/);
}));

test("a full trigger, or a range Git cannot resolve, selects every check", () => fixture([check("a", ["a/"]), check("b", ["b/"])], ({ commit, run, push, base }) => {
  const head = commit("package.json");
  const full = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(head, base) });
  assert.match(full.out, /2 of 2 check.*full trigger/);
  const unknown = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(head, "1".repeat(40)) });
  assert.match(unknown.out, /2 of 2 check.*range unknown/);
}, { fullTriggers: ["package.json"] }));

const projectManifest = JSON.parse(readFileSync(new URL("./gates.json", import.meta.url), "utf8"));
for (const [path, expected] of [
  ["scripts/gates.json", ["gate-runner"]],
  ["scripts/gate.mjs", ["gate-runner"]],
  [".githooks/pre-push", ["gate-runner"]],
  ["package.json", ["skill-syntax-fixtures", "release-units"]],
  ["package-lock.json", ["skill-syntax-fixtures", "release-units"]],
]) test(`project dependency scope limits pre-merge checks for ${path}`, () => {
  const checks = projectManifest.checks.filter((c) => c.stage === "pre-merge").map((c) => ({ ...c, run: ["node", "-e", pass] }));
  fixture(checks, ({ git, commit, run, base }) => {
    const body = path === "scripts/gate.mjs" ? readFileSync(GATE, "utf8") + "\n// fixture change\n"
      : path === "scripts/gates.json" ? readFileSync(join(git("rev-parse", "--show-toplevel"), path), "utf8") + "\n" : "{}\n";
    commit(path, body);
    const result = run(["pre-merge", "--base", base]);
    assert.equal(result.status, 0, result.out);
    assert.deepEqual(checks.filter((c) => ran(result.out, c.id)).map((c) => c.id), expected, result.out);
  }, { fullTriggers: projectManifest.full_triggers });
});

test("pre-merge diffs against --base, and --include runs a check from another stage", () => fixture([check("a", ["a/"], pass, { stage: "pre-merge" }), check("late", ["z/"], pass, { stage: "pre-release" })], ({ commit, run, base }) => {
  commit("a/x");
  const r = run(["pre-merge", "--base", base, "--include", "late"]);
  assert.equal(r.status, 0, r.out);
  assert.ok(ran(r.out, "a") && ran(r.out, "late"), r.out);
}));

test("pre-release runs every check in every stage, whatever changed", () => fixture([check("push", ["a/"]), check("merge", ["b/"], pass, { stage: "pre-merge" }), check("release", ["c/"], pass, { stage: "pre-release" })], ({ run }) => {
  const r = run(["pre-release"]);
  assert.equal(r.status, 0, r.out);
  assert.ok(["push", "merge", "release"].every((id) => ran(r.out, id)), r.out);
}));

test("a malformed manifest or an unknown argument exits 2", () => fixture([{ id: "a", stage: "pre-push", run: ["node"], timeout_s: 1, scope: ["a/"] }], ({ run }) => {
  assert.equal(run(["pre-push"]).status, 2, "a check without catches is rejected");
  assert.equal(run(["pre-flight"]).status, 2);
}));

test("checks judge the committed tree, never uncommitted edits, and keep node_modules", () => fixture([check("tree", ["a/"], "process.exit(require('fs').readFileSync('a/x', 'utf8').includes('dirty') ? 1 : 0)")], ({ git, commit, run, push, base }) => {
  const head = commit("a/x", "clean\n");
  writeFileSync(join(git("rev-parse", "--show-toplevel"), "a/x"), "dirty\n");
  mkdirSync(join(git("rev-parse", "--show-toplevel"), "node_modules/dep"), { recursive: true });
  writeFileSync(join(git("rev-parse", "--show-toplevel"), "node_modules/dep/index.js"), "");
  const r = run(["pre-push", "--stdin", "--remote", "origin"], { input: push(head, base) });
  assert.equal(r.status, 0, r.out);
  assert.ok(existsSync(join(git("rev-parse", "--show-toplevel"), "node_modules/dep/index.js")), "removing the snapshot reached through the node_modules link");
  assert.equal(git("worktree", "list").split("\n").length, 1, "the snapshot worktree was left behind");
  writeFileSync(join(git("rev-parse", "--show-toplevel"), "a/x"), "clean\n");
  const dirty = commit("a/x", "dirty\n");
  assert.equal(run(["pre-push", "--stdin", "--remote", "origin"], { input: push(dirty, head) }).status, 1, "a committed defect still fails");
}));

test("--record updates passed measurements without changing other manifest bytes", () => {
  const old = { s: 999, date: "2000-01-01", host: "linux" };
  fixture([check("recorded", ["a/"], pass, { measured: old })], ({ git, commit, run, push, base }) => {
    const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json");
    const oldLiteral = '{ "s": 999, "date": "2000-01-01", "host": "linux" }';
    const definition = JSON.stringify(JSON.parse(readFileSync(file, "utf8")).checks[0])
      .replace(JSON.stringify(old), oldLiteral).replace('"measured":', '"measured": ');
    const before = `{\r\n   "notes": ${JSON.stringify('Ω, literal braces { } and escaped "measured"')},\r\n   "checks": [${definition}]\r\n}\r\n`;
    writeFileSync(file, before);
    const head = commit("a/x"), started = new Date();
    const result = run(["pre-push", "--stdin", "--record"], { input: push(head, base) });
    assert.equal(result.status, 0, result.out);
    const after = readFileSync(file, "utf8"), measured = JSON.parse(after).checks[0].measured;
    assert.notDeepEqual(measured, old);
    assert.equal(Math.round(measured.s * 10) / 10, measured.s);
    const dates = [started, new Date()].map((date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10));
    assert.ok(dates.includes(measured.date));
    assert.equal(measured.host, { win32: "win", darwin: "mac", linux: "linux" }[process.platform]);
    const literal = /"measured": (\{[^}]*\})/.exec(after)[1];
    assert.equal(after.replace(literal, oldLiteral), before);
  });
});

test("--record keeps failed, skipped and timed-out measurements", () => {
  const old = { s: 999, date: "2000-01-01", host: "linux" };
  fixture([
    check("passed", ["a/"], pass, { measured: old }),
    check("failed", ["a/"], "process.exit(7)", { measured: old }),
    check("timed", ["a/"], "setInterval(() => {}, 1000)", { measured: old, timeout_s: 0.1 }),
    check("skipped", ["a/"], "process.exit(9)", { measured: old }),
  ], ({ git, commit, run, push, base }) => {
    const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json");
    const before = readFileSync(file, "utf8");
    const result = run(["pre-push", "--stdin", "--record"], { input: push(commit("a/x"), base), env: { SKIP: "skipped" } });
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /failed: fail/);
    assert.match(result.out, /timed: timeout/);
    assert.match(result.out, /skipped: skipped \(SKIP\)/);
    assert.match(result.out, /recorded 1 passed check/);
    const after = readFileSync(file, "utf8"), checks = JSON.parse(after).checks;
    assert.notDeepEqual(checks[0].measured, old);
    for (const check of checks.slice(1)) assert.deepEqual(check.measured, old);
    const literal = /"measured":(\{[^}]*\})/.exec(after)[1];
    assert.equal(after.replace(literal, JSON.stringify(old)), before);
  });
});

test("--record adds an absent measurement without rewriting the surrounding JSON", () => fixture([check("new", ["a/"])], ({ git, commit, run, push, base }) => {
  const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json"), before = readFileSync(file, "utf8");
  const result = run(["pre-push", "--stdin", "--record"], { input: push(commit("a/x"), base) });
  assert.equal(result.status, 0, result.out);
  const after = readFileSync(file, "utf8");
  assert.equal(typeof JSON.parse(after).checks[0].measured.s, "number");
  assert.equal(after.replace(/,\s*"measured"\s*:\s*\{[^}]*\}/, ""), before);
}));

test("--record does not replace a measurement when a pushed tip failed before another passed", () => {
  const old = { s: 999, date: "2000-01-01", host: "linux" };
  fixture([check("mixed", ["a/"], "process.exit(require('fs').readFileSync('a/x', 'utf8').includes('bad') ? 1 : 0)", { measured: old })], ({ git, commit, run, push, base }) => {
    const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json"), before = readFileSync(file, "utf8");
    const good = commit("a/x", "good\n");
    git("checkout", "-qb", "record-topic", base);
    const bad = commit("a/x", "bad\n");
    const result = run(["pre-push", "--stdin", "--record"], { input: push(bad, base, "refs/heads/record-topic") + push(good, base) });
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /mixed: fail/);
    assert.match(result.out, /\[ok\s*\][^\n]*\bmixed\b/);
    assert.match(result.out, /recorded 0 passed check/);
    assert.equal(readFileSync(file, "utf8"), before);
  });
});

test("--record preserves a manifest edited while checks run", () => fixture([], ({ git, commit, run, push, base }) => {
  const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json");
  const peerEdit = '{"checks":[],"note":"edited during the run"}\n';
  const body = `require('fs').writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(peerEdit)})`;
  writeFileSync(file, JSON.stringify({ checks: [check("edit", ["a/"], body)] }));
  const result = run(["pre-push", "--stdin", "--record"], { input: push(commit("a/x"), base) });
  assert.equal(result.status, 1, result.out);
  assert.match(result.out, /\[ok\s*\][^\n]*\bedit\b/);
  assert.match(result.out, /manifest changed during the run/);
  assert.equal(readFileSync(file, "utf8"), peerEdit);
}));

test("--record refuses non-UTF-8 input without converting other bytes", () => fixture([check("new", ["a/"])], ({ git, run }) => {
  const file = join(git("rev-parse", "--show-toplevel"), "scripts/gates.json");
  const source = Buffer.concat([Buffer.from('{"note":"'), Buffer.from([0xff]), Buffer.from('","checks":[]}')]);
  writeFileSync(file, source);
  const result = run(["pre-release", "--record"]);
  assert.equal(result.status, 2, result.out);
  assert.match(result.out, /requires a UTF-8 manifest/);
  assert.deepEqual(readFileSync(file), source);
}));

test("gate refuses ELECTRON_RUN_AS_NODE=1 hosts before spawning subprocesses", () => fixture([check("ok", ["a/"])], ({ run }) => {
  const result = run(["pre-push"], { env: { ELECTRON_RUN_AS_NODE: "1" } });
  assert.equal(result.status, 2, result.out);
  assert.match(result.out, /ELECTRON_RUN_AS_NODE=1/);
}));

test("verdict reports PASS only when every selected check ran and passed", () => fixture([
  check("a", ["a/"]),
  check("b", ["a/"]),
], ({ git, commit, run }) => {
  commit("a/file.txt");
  const clean = run(["verdict", "pre-push"]);
  assert.equal(clean.status, 0, clean.out);
  assert.match(clean.out, /verdict pre-push: PASS \(2 of 2 selected check\(s\) ran and passed\)/);
  assert.doesNotMatch(clean.out, /uncommitted/);

  writeFileSync(join(git("rev-parse", "--show-toplevel"), "README.md"), "dirty\n");
  const dirty = run(["verdict", "pre-push"]);
  assert.equal(dirty.status, 0, dirty.out);
  assert.match(dirty.out, /verdict pre-push: PASS \(2 of 2 selected check\(s\) ran and passed; committed HEAD only, uncommitted changes not checked\)/);
}));

test("verdict reports NOT-READY on isolated empty-selection, one-skip, one-fail, one-timeout, and infra error", () => {
  fixture([check("ok", ["a/"])], ({ run }) => {
    const empty = run(["verdict", "pre-push"]);
    assert.equal(empty.status, 1, empty.out);
    assert.match(empty.out, /verdict pre-push: NOT-READY \(0 of 1 check\(s\) selected; nothing ran\)/);
    const noStage = run(["verdict"]);
    assert.equal(noStage.status, 2, noStage.out);
  });

  fixture([check("a", ["a/"]), check("b", ["a/"])], ({ commit, run }) => {
    commit("a/file.txt");
    const skipped = run(["verdict", "pre-push"], { env: { SKIP: "b" } });
    assert.equal(skipped.status, 1, skipped.out);
    assert.ok(ran(skipped.out, "a"), skipped.out);
    assert.match(skipped.out, /verdict pre-push: NOT-READY \(1 skipped: b\)/);
  });

  fixture([check("ok", ["a/"]), check("bad", ["a/"], "process.exit(1)")], ({ commit, run }) => {
    commit("a/file.txt");
    const failed = run(["verdict", "pre-push"]);
    assert.equal(failed.status, 1, failed.out);
    assert.match(failed.out, /verdict pre-push: NOT-READY \(1 failed: bad\)/);
  });

  fixture([check("ok", ["a/"]), check("slow", ["a/"], "setTimeout(() => {}, 5000)", { timeout_s: 0.2 })], ({ commit, run }) => {
    commit("a/file.txt");
    const timedOut = run(["verdict", "pre-push"]);
    assert.equal(timedOut.status, 1, timedOut.out);
    assert.match(timedOut.out, /verdict pre-push: NOT-READY \(1 timed out: slow\)/);
  });

  fixture([check("ok", ["a/"]), check("broken", ["a/"], pass, { run: ["nonexistent-command-xyz-223"] })], ({ commit, run }) => {
    commit("a/file.txt");
    const infra = run(["verdict", "pre-push"]);
    assert.equal(infra.status, 1, infra.out);
    assert.match(infra.out, /verdict pre-push: NOT-READY \(1 infrastructure error: broken\)/);
  });
});
