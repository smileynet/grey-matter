import "./test-git-env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareBenchmarkRefs, groupTraceBursts, verifyBenchmarkCase } from "./lib/gitref-benchmark.mjs";
import { removeTree } from "./test-fixtures.mjs";

function makeFixtureRepo(t) {
  const repo = mkdtempSync(join(tmpdir(), "gm-gitref-bench-"));
  t.after(() => removeTree(repo));
  const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main");
  git("config", "maintenance.auto", "false");
  git("config", "gc.auto", "0");

  const commit = (code, msg) => {
    writeFileSync(join(repo, "calc.mjs"), code, "utf8");
    git("add", "calc.mjs");
    git("commit", "-qm", msg);
    return git("rev-parse", "HEAD");
  };

  const buggy = commit("export const sum = (a, b) => a + b + 1;\n", "buggy");
  const fixed = commit("export const sum = (a, b) => a + b;\n", "fixed");
  const timeout = commit("export const sum = () => { while (true) {} };\n", "timeout");
  const execError = commit("export const sum = ( => {\n", "syntax error");
  return { repo, buggy, fixed, timeout, execError };
}

test("verifyBenchmarkCase accepts valid bug->fail/fix->pass grader and rejects always-pass grader", (t) => {
  const f = makeFixtureRepo(t);
  const realGrader = [
    "-e",
    "import('./calc.mjs').then(m => { const got = m.sum(4, 6); if (got !== 10) { console.log('ASSERT_FAIL:' + got); process.exit(2); } console.log('ASSERT_OK'); })",
  ];
  const verified = verifyBenchmarkCase({
    repo: f.repo,
    bugRef: f.buggy,
    fixRef: f.fixed,
    command: process.execPath,
    args: realGrader,
    timeoutMs: 5000,
  });
  assert.equal(verified.verified, true);
  assert.equal(verified.onBug.outcome, "fail");
  assert.equal(verified.onFix.outcome, "pass");
  assert.equal(verified.llmCalls, 0);

  const weak = verifyBenchmarkCase({
    repo: f.repo,
    bugRef: f.buggy,
    fixRef: f.fixed,
    command: process.execPath,
    args: ["-e", "console.log('BROKEN_GRADER: pass');"],
    timeoutMs: 5000,
  });
  assert.equal(weak.verified, false);
  assert.equal(weak.reason, "INVALID_GRADER_PASSES_ON_BUG");
});

test("verifyBenchmarkCase treats missing-fixture, runtime, and signal exits as exec_error (H3)", (t) => {
  const f = makeFixtureRepo(t);

  // Unrecognized nonzero exit (no ASSERT_FAIL marker and no opted-in failExitCodes).
  const missingFixture = verifyBenchmarkCase({
    repo: f.repo,
    bugRef: f.buggy,
    fixRef: f.fixed,
    command: process.execPath,
    args: ["-e", "console.error('missing fixture data.json'); process.exit(1);"],
    timeoutMs: 5000,
  });
  assert.equal(missingFixture.verified, false);
  assert.equal(missingFixture.onBug.outcome, "exec_error");
  assert.equal(missingFixture.onBug.error, "UNRECOGNIZED_FAILURE_EXIT");

  // ENOENT / runtime error even if stdout contains ASSERT_FAIL.
  const enoent = verifyBenchmarkCase({
    repo: f.repo,
    bugRef: f.buggy,
    fixRef: f.fixed,
    command: process.execPath,
    args: ["-e", "console.log('ASSERT_FAIL'); console.error('Error: ENOENT: no such file'); process.exit(2);"],
    timeoutMs: 5000,
    failExitCodes: [2],
  });
  assert.equal(enoent.verified, false);
  assert.equal(enoent.onBug.outcome, "exec_error");

  // Signal termination (SIGKILL) is classified as exec_error, never fail.
  // On Windows, libuv implements self-SIGKILL via TerminateProcess(1) so signal may be null.
  const killed = verifyBenchmarkCase({
    repo: f.repo,
    bugRef: f.buggy,
    fixRef: f.fixed,
    command: process.execPath,
    args: ["-e", "process.kill(process.pid, 'SIGKILL');"],
    timeoutMs: 5000,
  });
  assert.equal(killed.verified, false);
  assert.equal(killed.onBug.outcome, "exec_error");
  if (process.platform === "win32") {
    assert.ok(killed.onBug.signal === "SIGKILL" || killed.onBug.error === "UNRECOGNIZED_FAILURE_EXIT");
  } else {
    assert.equal(killed.onBug.signal, "SIGKILL");
  }
});

test("compareBenchmarkRefs isolates SyntaxError exec_error from scoredPassRate with generous startup timeout (M4)", (t) => {
  const f = makeFixtureRepo(t);
  const cmp = compareBenchmarkRefs({
    repo: f.repo,
    refs: [f.buggy, f.fixed, f.execError],
    command: process.execPath,
    args: ["-e", "import('./calc.mjs').then(m => { if (m.sum(4, 6) !== 10) { console.log('ASSERT_FAIL'); process.exit(2); } })"],
    timeoutMs: 5000,
  });
  assert.equal(cmp.totalRuns, 3);
  assert.equal(cmp.scoredRuns, 2);
  assert.equal(cmp.passed, 1);
  assert.equal(cmp.failed, 1);
  assert.equal(cmp.timeouts, 0);
  assert.equal(cmp.execErrors, 1);
  assert.equal(cmp.scoredPassRate, 0.5);
  const errResult = cmp.results.find((r) => r.ref === f.execError);
  assert.equal(errResult.outcome, "exec_error");
  assert.match(errResult.stderr, /SyntaxError/);

  // Explicit dedicated failExitCodes works when opted in.
  const byExitCode = compareBenchmarkRefs({
    repo: f.repo,
    refs: [f.buggy, f.fixed],
    command: process.execPath,
    args: ["-e", "import('./calc.mjs').then(m => process.exit(m.sum(4, 6) === 10 ? 0 : 2))"],
    timeoutMs: 5000,
    failExitCodes: [2],
  });
  assert.equal(byExitCode.passed, 1);
  assert.equal(byExitCode.failed, 1);
  assert.equal(byExitCode.execErrors, 0);
});

test("compareBenchmarkRefs classifies deliberately nonterminating fixture as timeout (M4)", (t) => {
  const f = makeFixtureRepo(t);
  const cmp = compareBenchmarkRefs({
    repo: f.repo,
    refs: [f.timeout],
    command: process.execPath,
    args: ["-e", "import('./calc.mjs').then(m => m.sum(4, 6))"],
    timeoutMs: 800,
  });
  assert.equal(cmp.totalRuns, 1);
  assert.equal(cmp.scoredRuns, 0);
  assert.equal(cmp.timeouts, 1);
  assert.equal(cmp.scoredPassRate, null);
  assert.equal(cmp.results[0].outcome, "timeout");
});

test("groupTraceBursts keeps args opt-in and detects repeated error loops", () => {
  const events = [
    { tool: "scene_edit", error: "ERR_LOCKED", ts: 100, args: { secret: "x" } },
    { tool: "scene_edit", error: "ERR_LOCKED", ts: 105, args: { secret: "x" } },
    { tool: "scene_edit", error: "ERR_LOCKED", ts: 112, args: { secret: "x" } },
    { tool: "node_read", error: null, ts: 200, args: { id: 1 } },
  ];
  const defaultRes = groupTraceBursts(events, { gapSec: 30 });
  assert.equal(defaultRes.count, 2);
  assert.equal(defaultRes.argsIncludedByDefault, false);
  assert.equal("args" in defaultRes.bursts[0].events[0], false);
  assert.deepEqual(defaultRes.detectedLoops, [{ sig: "scene_edit:ERR_LOCKED", count: 3 }]);

  const withArgs = groupTraceBursts(events, { gapSec: 30, includeArgs: true });
  assert.deepEqual(withArgs.bursts[0].events[0].args, { secret: "x" });
});
