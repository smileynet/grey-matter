#!/usr/bin/env node
// gate.mjs reference version 6 (grey-matter proposal 18). Projects vendor this file; keep this
// line so conformance-audit can report drift from the reference.
//
// Runs the checks that scripts/gates.json declares for one stage, selected by changed paths.
// The runner owns every timeout: node:test reports a test blocked in spawnSync past its own
// timeout as "ok", so only killing the process tree from outside bounds a check.
//
// Usage: node scripts/gate.mjs [verdict] <pre-push|pre-merge|pre-release> [--stdin --remote NAME]
//                              [--base REF] [--include ID]... [--manifest PATH] [--record]
//   verdict   emit a single PASS / NOT-READY verdict; PASS only when >=1 check ran and every
//             selected check passed (fails, skips, timeouts, infra errors, or 0 selected -> NOT-READY).
//   --stdin   read Git pre-push lines (<local ref> <local sha> <remote ref> <remote sha>).
//   --base    pre-merge range start; default: merge-base of HEAD with origin/main.
//   pre-release runs every check in every stage, whatever changed.
//   SKIP=id,id  skip named checks; they are reported, never silent.
//   --record  update only passed checks' measured objects, preserving other manifest bytes.
// Checks run in a detached worktree of the commit being judged (each pushed tip, else HEAD), so
// uncommitted files, including another session's in a shared checkout, never pass or block them.
// GM_GATE_RANGES carries that tip's exact Git revision arguments as JSON; null means unknown.
// Exit: 0 every selected check passed (and in verdict mode, >=1 ran with no skips); 1 otherwise; 2 usage.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const STAGES = ["pre-push", "pre-merge", "pre-release"];
const ZERO = /^0+$/;

if (process.env.ELECTRON_RUN_AS_NODE === "1") {
  console.error("gate: ELECTRON_RUN_AS_NODE=1 detected (for example inside Kimi Work). Run with a standalone Node 22+ binary and unset ELECTRON_RUN_AS_NODE so subprocesses do not crash on Electron's ICU descriptor.");
  process.exit(2);
}

function usage(message) {
  console.error(`gate: ${message}\nusage: node scripts/gate.mjs [verdict] <${STAGES.join("|")}> [--stdin --remote NAME] [--base REF] [--include ID]... [--manifest PATH] [--record]`);
  process.exit(2);
}

const argv = process.argv.slice(2);
const opts = { include: [] };
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === "verdict" && !opts.verdict) opts.verdict = true;
  else if (STAGES.includes(arg) && !opts.stage) opts.stage = arg;
  else if (arg === "--stdin") opts.stdin = true;
  else if (arg === "--record") opts.record = true;
  else if (["--remote", "--base", "--manifest", "--include"].includes(arg)) {
    if (i + 1 >= argv.length) usage(`${arg} needs a value`);
    if (arg === "--include") opts.include.push(argv[++i]);
    else opts[arg.slice(2)] = argv[++i];
  } else usage(`unknown argument ${arg}`);
}
if (!opts.stage) usage("a stage is required");
const recordHosts = { win32: "win", darwin: "mac", linux: "linux" };
if (opts.record && !recordHosts[process.platform]) usage("--record supports Windows, macOS and Linux");

function git(...args) {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : null;
}

const ROOT = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).stdout?.trim() || process.cwd();

// The manifest is project-authored input: reject a malformed one rather than guess.
function loadManifest(path) {
  let data, source;
  try {
    const bytes = readFileSync(path);
    source = bytes.toString("utf8");
    if (opts.record && !Buffer.from(source, "utf8").equals(bytes)) usage("--record requires a UTF-8 manifest");
    data = JSON.parse(source);
  } catch (error) { usage(`cannot read ${path}: ${error.message}`); }
  if (!Array.isArray(data?.checks)) usage(`${path}: "checks" must be an array`);
  const ids = new Set();
  for (const c of data.checks) {
    const where = `${path}: check ${JSON.stringify(c?.id)}`;
    if (typeof c?.id !== "string" || ids.has(c.id)) usage(`${where}: id must be a unique string`);
    ids.add(c.id);
    if (!STAGES.includes(c.stage)) usage(`${where}: stage must be one of ${STAGES.join(", ")}`);
    if (typeof c.catches !== "string" || !c.catches) usage(`${where}: "catches" names the failure it exists for`);
    if (!Array.isArray(c.run) || !c.run.length || c.run.some((a) => typeof a !== "string")) usage(`${where}: "run" must be a non-empty argv array`);
    if (!(c.timeout_s > 0)) usage(`${where}: "timeout_s" must be a positive number`);
    if (!c.always && (!Array.isArray(c.scope) || !c.scope.length)) usage(`${where}: give "scope" paths or "always": true`);
  }
  return { checks: data.checks, fullTriggers: data.full_triggers ?? [], source };
}

function recordMeasurements(file, source, measurements) {
  // JSON is already validated. Retain value spans so formatting and unrelated fields survive.
  const tokens = [...source.matchAll(/"(?:\\.|[^"\\])*"|[{}\[\]:,]|[^\s{}\[\]:,]+/g)];
  let cursor = 0;
  function value() {
    const token = tokens[cursor++], node = { start: token.index, end: token.index + token[0].length };
    if (token[0] === "{") {
      node.members = new Map();
      while (tokens[cursor][0] !== "}") {
        const key = JSON.parse(tokens[cursor++][0]);
        cursor++;
        node.members.set(key, value());
        if (tokens[cursor][0] === ",") cursor++;
      }
      node.end = tokens[cursor++].index + 1;
    } else if (token[0] === "[") {
      node.items = [];
      while (tokens[cursor][0] !== "]") {
        node.items.push(value());
        if (tokens[cursor][0] === ",") cursor++;
      }
      node.end = tokens[cursor++].index + 1;
    }
    return node;
  }
  const nodes = value().members.get("checks").items;
  const now = new Date(), date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const edits = [];
  for (const [index, node] of nodes.entries()) {
    const seconds = measurements.get(checks[index].id);
    if (seconds === undefined || seconds === null) continue;
    const text = `{ "s": ${seconds.toFixed(1)}, "date": "${date}", "host": "${recordHosts[process.platform]}" }`;
    const span = node.members.get("measured");
    if (span) edits.push({ ...span, text });
    else {
      const end = [...node.members.values()].at(-1).end;
      edits.push({ start: end, end, text: `, "measured": ${text}` });
    }
  }
  if (!edits.length) return 0;
  if (!readFileSync(file).equals(Buffer.from(source, "utf8"))) throw new Error("manifest changed during the run; measurements were not written");
  let updated = source;
  for (const edit of edits.sort((a, b) => b.start - a.start)) updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end);
  writeFileSync(file, updated);
  return edits.length;
}

// Git passes the hook a URL instead of a name when the push names a URL, as the release publisher
// does; without the name, every tracking ref looks unpublished and the whole history is scanned.
function remoteName(remote = "origin") {
  const names = git("remote") ?? [];
  if (names.includes(remote)) return remote;
  return names.find((name) => [["--all"], ["--push", "--all"]].some((args) => git("remote", "get-url", ...args, name)?.includes(remote))) ?? remote;
}

// Paths changed by what is being published; null when the range cannot be known, which selects
// every check (unknown history selects more, never less).
function pushedPaths(input, remote, tips, ranges) {
  const paths = new Set();
  let unknown = false;
  remote = remoteName(remote);
  const published = git("for-each-ref", "--format=%(objectname)", `refs/remotes/${remote}/`);
  for (const line of input.split(/\r?\n/).filter(Boolean)) {
    const [, localSha, , remoteSha] = line.trim().split(/\s+/);
    if (!localSha || ZERO.test(localSha)) continue;
    tips.add(localSha);
    const range = remoteSha && !ZERO.test(remoteSha) ? [`${remoteSha}..${localSha}`] : [localSha, "--not", `--remotes=${remote}`];
    // Path selection keeps the exact ref range; privacy excludes the remote history
    // observed now, before another check or concurrent fetch can move tracking refs.
    const excluded = published && [...new Set([...published, ...(remoteSha && !ZERO.test(remoteSha) ? [remoteSha] : [])])];
    const privacy = excluded && (excluded.length ? [localSha, "--not", ...excluded] : [localSha]);
    ranges.set(localSha, privacy ? [...(ranges.get(localSha) ?? []), privacy] : null);
    const files = git("log", "--format=", "--name-only", ...range);
    if (!files) { unknown = true; continue; }
    for (const f of files) paths.add(f);
  }
  return unknown ? null : [...paths];
}

function branchPaths(base, ranges) {
  const tip = git("rev-parse", "HEAD")?.[0] ?? "HEAD";
  const start = base ? git("rev-parse", "--verify", `${base}^{commit}`)?.[0] : git("merge-base", "HEAD", "origin/main")?.[0];
  ranges.set(tip, start ? [[`${start}..${tip}`]] : null);
  return start ? git("diff", "--name-only", start, "HEAD") : null;
}

// Scope entries are repo-relative path prefixes: "skills/" is a folder, "scripts/deploy" covers
// scripts/deploy.mjs and scripts/deploy.test.mjs.
const matches = (path, prefixes) => prefixes.some((p) => path.startsWith(p));

function killTree(child) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else try { process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); }
}

const RETRYABLE_CLEANUP = new Set(["EPERM", "EBUSY", "ENOTEMPTY", "EACCES", "EMFILE"]);

function removeTempOnce(targetPath) {
  let stat;
  try {
    stat = lstatSync(targetPath);
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    if (process.platform === "win32" && !stat.isSymbolicLink()) {
      try { chmodSync(targetPath, 0o666); } catch { /* best effort */ }
    }
    try {
      unlinkSync(targetPath);
    } catch (error) {
      if (process.platform === "win32" && (error?.code === "EPERM" || error?.code === "EISDIR")) rmdirSync(targetPath);
      else throw error;
    }
    return;
  }
  for (const entry of readdirSync(targetPath)) removeTempOnce(join(targetPath, entry));
  if (process.platform === "win32") {
    try { chmodSync(targetPath, 0o777); } catch { /* best effort */ }
  }
  rmdirSync(targetPath);
}

function removeTemp(targetPath, { maxRetries = 5, retryDelay = 200 } = {}) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      removeTempOnce(targetPath);
      return null;
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      if (!RETRYABLE_CLEANUP.has(error?.code) || attempt === maxRetries) return error;
      if (retryDelay > 0) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, retryDelay);
    }
  }
  return null;
}

// The worktree links the checkout's node_modules so checks find their pinned dependencies; the
// link is removed before the worktree, so removal can never reach through it.
async function inSnapshot(sha, fn) {
  const dir = mkdtempSync(join(tmpdir(), "gate-tree-"));
  if (!git("worktree", "add", "--detach", "--quiet", dir, sha)) {
    const rmErr = removeTemp(dir);
    if (rmErr) console.error(`warning: Temporary directory cleanup failed; retained ${dir}: ${rmErr.message}`);
    return fn(null);
  }
  const link = join(dir, "node_modules");
  if (existsSync(join(ROOT, "node_modules")) && !existsSync(link)) symlinkSync(join(ROOT, "node_modules"), link, "junction");
  try { return await fn(dir); } finally {
    if (lstatSync(link, { throwIfNoEntry: false })?.isSymbolicLink()) unlinkSync(link);
    git("worktree", "remove", "--force", dir);
    const rmErr = removeTemp(dir);
    if (rmErr) console.error(`warning: Temporary directory cleanup failed; retained ${dir}: ${rmErr.message}`);
  }
}

function runCheck(check, cwd, ranges) {
  if (!cwd) return Promise.resolve({ outcome: "infrastructure error", seconds: 0, output: "could not check out the commit being judged", warnings: [] });
  return new Promise((done) => {
    const temp = mkdtempSync(join(tmpdir(), "gate-"));
    const env = { ...process.env, CI: "true", GIT_TERMINAL_PROMPT: "0", TMPDIR: temp, TEMP: temp, TMP: temp,
      GM_GATE_RANGES: JSON.stringify(ranges) };
    const started = performance.now();
    const [cmd, ...args] = check.run;
    const child = spawn(cmd === "node" ? process.execPath : cmd, args, {
      cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32", windowsHide: true,
    });
    let output = "", timedOut = false;
    child.stdout.on("data", (d) => { output += d; });
    child.stderr.on("data", (d) => { output += d; });
    const timer = setTimeout(() => { timedOut = true; killTree(child); }, check.timeout_s * 1000);
    const finish = (outcome) => {
      clearTimeout(timer);
      child.stdout.destroy(); child.stderr.destroy();
      const warnings = [];
      const rmErr = removeTemp(temp);
      if (rmErr) {
        const msg = `Temporary directory cleanup failed; retained ${temp}: ${rmErr.message}`;
        warnings.push(msg);
        output += `\nwarning: ${msg}`;
      }
      done({ outcome, seconds: (performance.now() - started) / 1000, output, warnings });
    };
    child.on("error", (error) => { output += error.message; finish("infrastructure error"); });
    child.on("exit", (code) => finish(timedOut ? "timeout" : code === 0 ? "pass" : "fail"));
  });
}

async function readStdin() {
  let text = "";
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

const manifestFile = resolve(ROOT, opts.manifest ?? "scripts/gates.json");
const { checks, fullTriggers, source: manifestSource } = loadManifest(manifestFile);
const unknown = opts.include.filter((id) => !checks.some((c) => c.id === id));
if (unknown.length) usage(`--include names no check: ${unknown.join(", ")}`);

let paths = null, source = "every check in the stage";
const tips = new Set();
const ranges = new Map();
if (opts.stage !== "pre-release") {
  paths = opts.stdin ? pushedPaths(await readStdin(), opts.remote, tips, ranges) : branchPaths(opts.base, ranges);
  if (paths === null) source = "range unknown: every check in the stage";
  else if (paths.some((p) => fullTriggers.includes(p))) { source = "a full trigger changed: every check in the stage"; paths = null; }
  else source = `${paths.length} changed path(s)`;
} else branchPaths(opts.base, ranges);
// A release judges the whole product, so pre-release takes every stage's checks.
const inStage = checks.filter((c) => opts.stage === "pre-release" || c.stage === opts.stage);
const selected = checks.filter((c) => opts.include.includes(c.id) || (inStage.includes(c) &&
  (paths === null || c.always || paths.some((p) => matches(p, c.scope)))));
const skip = new Set((process.env.SKIP ?? "").split(",").map((s) => s.trim()).filter(Boolean));

if (!opts.stdin) tips.add(git("rev-parse", "HEAD")?.[0] ?? "HEAD");
const statusLines = git("status", "--porcelain");
const dirtyTree = Boolean(statusLines?.length);
console.log(`gate ${opts.stage}: ${selected.length} of ${inStage.length} check(s) selected (${source})`);
if (!selected.length && dirtyTree) {
  console.log("gate: uncommitted changes were not checked; this run judges committed changes only.");
}
let failed = 0;
const measurements = new Map();
const skippedIds = selected.filter((c) => skip.has(c.id)).map((c) => c.id);
const nonPassByOutcome = new Map();
const toRun = selected.filter((c) => !skip.has(c.id));
for (const id of skippedIds) console.log(`  [skip]           ${id}: skipped (SKIP)`);
for (const tip of toRun.length ? tips : []) {
  if (tips.size > 1) console.log(`  at ${tip.slice(0, 12)}`);
  await inSnapshot(tip, async (cwd) => {
    for (const check of toRun) {
      const r = await runCheck(check, cwd, ranges.get(tip) ?? null);
      const ok = r.outcome === "pass";
      if (opts.record) {
        const previous = measurements.get(check.id);
        measurements.set(check.id, !ok || previous === null ? null : Math.max(previous ?? 0, r.seconds));
      }
      if (!ok) {
        failed++;
        if (!nonPassByOutcome.has(r.outcome)) nonPassByOutcome.set(r.outcome, new Set());
        nonPassByOutcome.get(r.outcome).add(tips.size > 1 ? `${check.id}@${tip.slice(0, 12)}` : check.id);
      }
      const slow = check.measured?.s && r.seconds > 2 * check.measured.s + 1 ? ` (measured ${check.measured.s}s on ${check.measured.date})` : "";
      console.log(`  [${ok ? "ok  " : "FAIL"}] ${r.seconds.toFixed(1).padStart(6)}s  ${check.id}${ok ? "" : `: ${r.outcome}`}${slow}`);
      if (ok && r.warnings?.length) for (const w of r.warnings) console.error(`      warning: ${w}`);
      if (!ok) console.log(r.output.replace(/^/gm, "      ").trimEnd() || "      (no output)");
    }
  });
}
let recordFailed = false;
if (opts.record) {
  try { console.log(`gate: recorded ${recordMeasurements(manifestFile, manifestSource, measurements)} passed check measurement(s)`); }
  catch (error) { recordFailed = true; console.error(`gate: measurements not recorded (infrastructure error): ${error.message}`); }
}
if (opts.verdict) {
  const labels = { fail: "failed", timeout: "timed out", "infrastructure error": "infrastructure error" };
  const reasons = [];
  if (!selected.length) reasons.push(`0 of ${inStage.length} check(s) selected; nothing ran`);
  if (!tips.size) reasons.push("no commit tips to judge");
  if (skippedIds.length) reasons.push(`${skippedIds.length} skipped: ${skippedIds.join(", ")}`);
  for (const [outcome, ids] of nonPassByOutcome) {
    reasons.push(`${ids.size} ${labels[outcome] ?? outcome}: ${[...ids].join(", ")}`);
  }
  if (recordFailed) reasons.push("measurement recording failed");
  const targetLabel = opts.stdin ? "pushed tip(s)" : "HEAD";
  const treeNote = statusLines === null
    ? "; working-tree status unavailable"
    : dirtyTree
      ? `; committed ${targetLabel} only, uncommitted changes not checked`
      : "";
  if (!reasons.length) {
    console.log(`verdict ${opts.stage}: PASS (${toRun.length} of ${selected.length} selected check(s) ran and passed${treeNote})`);
    process.exit(0);
  }
  console.log(`verdict ${opts.stage}: NOT-READY (${reasons.join("; ")}${treeNote})`);
  process.exit(1);
}
if (failed) console.error(`gate ${opts.stage}: ${failed} check(s) did not pass. Fix them, or skip one knowingly with SKIP=<id>.`);
process.exit(failed || recordFailed ? 1 : 0);
