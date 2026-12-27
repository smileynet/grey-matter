#!/usr/bin/env node
// probe-critic-model.mjs: check, per installed harness, that a critic's model can be pinned and
// proven, and report whether it runs at, below or off the ceiling. Evidence comes from each
// harness's own record (Claude Code `modelUsage`, a Codex rollout's turn_context, an opencode
// export), never from the model describing itself. Kiro CLI keeps no record, so its result is
// "requested, unverified".
//
// Usage: node scripts/probe-critic-model.mjs [--harness claude,codex,kiro,opencode] [--json]
//          [--timeout <total seconds per harness>] [--ceiling harness=model ...]
// Each harness costs one tiny model call plus one rejected-model call; Codex costs one more, a forced
// write attempt under `-s read-only` that must fail (the owner's default Codex critic mode). Exit 0 when every probed
// harness is `ok`, 1 when any is below ceiling, unverified, unavailable or not authenticated.
// Proposal 14 (spike) and docs/agents/harnesses.md#critic-model hold the reasoning and recipes.

import { spawnSync } from "node:child_process";
import { standaloneEnv } from "../skills/meta/harness-changelog/scripts/codex-standalone.mjs";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

export const CEILINGS = {
  claude: "opus",
  codex: "gpt-6.3-astra",
  kiro: "claude-opus-5-5",
  opencode: "zai-coding-plan/glm-5.4",
  qwen: "qwen4-max",
  agy: "gemini-4-carbon-medium",
};
export const DISQUALIFIED_CRITIC_MODELS = ["gpt-6.2-astra", "gpt-6-luna", "cydonia-24b", "qwen4-max@low"];
const CODEX_MODEL_MINIMUMS = { "gpt-6.1-terra": "0.159.0" };
// Kiro offers no alias, so the probe picks the strongest Claude it lists, in this order.
const KIRO_ORDER = ["claude-opus-5-5", "claude-opus-5", "claude-opus-4.8", "claude-opus-4.7", "claude-opus-4.6", "claude-opus-4.5"];
const PROMPT = "Reply with exactly: OK";
const AUTH = /authenticat|oauth|refresh token|sign in again|log ?in|log out and sign|401|expired|unauthori[sz]ed/i;
const SAFE_CODEX_MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

const WINDOWS_CODEX_DISPATCH = "$ErrorActionPreference = 'Stop'; $exe = Get-Command -Name 'codex' -CommandType Application -ErrorAction Stop; $codexArgs = @(ConvertFrom-Json -InputObject $env:GM_CODEX_ARGS); & $exe.Source @codexArgs; exit $LASTEXITCODE";

const run = (cmd, args, { cwd, timeout, deadline, env } = {}) => {
  let executable = cmd, argv = args;
  const childEnv = standaloneEnv(cmd, { ...process.env, ...env });
  if (process.platform === "win32" && cmd === "codex") {
    executable = join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    argv = ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", WINDOWS_CODEX_DISPATCH];
    childEnv.GM_CODEX_ARGS = JSON.stringify(args);
  }
  const remaining = Math.min((timeout ?? 60) * 1000, deadline === undefined ? Infinity : deadline - Date.now());
  if (remaining <= 0) return { code: 1, out: "", err: "harness deadline exhausted", missing: false, timedOut: true };
  const r = spawnSync(executable, argv, { cwd, encoding: "utf8", timeout: Math.max(1, Math.floor(remaining)), killSignal: "SIGKILL", env: childEnv, stdio: ["ignore", "pipe", "pipe"] });
  return { code: r.error ? 127 : r.status ?? 1, out: r.stdout ?? "", err: r.stderr ?? "", missing: r.error?.code === "ENOENT", timedOut: r.error?.code === "ETIMEDOUT" };
};
const lines = (s) => s.split(/\r?\n/).filter((l) => l.trim().startsWith("{")).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const classify = (r) => (AUTH.test(r.out + r.err) ? "not-authenticated" : r.timedOut ? "timed-out" : "failed");
function belowVersion(value, minimum) {
  const parse = (text) => {
    const match = /(?:^|\D)(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?/.exec(text);
    return match && { numbers: match.slice(1, 4).map(Number), prerelease: match[4] };
  };
  const found = parse(value), floor = parse(minimum);
  if (!found || !floor) return false;
  for (let i = 0; i < 3; i++) if (found.numbers[i] !== floor.numbers[i]) return found.numbers[i] < floor.numbers[i];
  return Boolean(found.prerelease) && !floor.prerelease;
}

const isOpenCodeV2 = (version) => Number(/(?:^|\D)(\d+)\./.exec(version ?? "")?.[1]) >= 2;
function parseOpenCodeExport(raw, v2) {
  let data; try { data = JSON.parse(raw); } catch { return null; }
  const msgs = Array.isArray(data?.messages) ? data.messages : [];
  if (v2) {
    const msg = msgs.filter((m) => m?.type === "assistant" && m?.model?.id).pop();
    if (msg) return { recorded: `${msg.model.providerID}/${msg.model.id}`, effort: msg.model.variant, evidence: "opencode session export" };
  }
  const legacy = msgs.map((m) => m?.info).filter((i) => i?.role === "assistant" && i?.modelID).pop();
  return legacy ? { recorded: `${legacy.providerID}/${legacy.modelID}`, effort: legacy.variant, evidence: "opencode export" } : null;
}

// Each adapter returns { status, recorded, effort, evidence, note } for the pinned call.
const adapters = {
  claude(model, ctx) {
    const r = run("claude", ["-p", PROMPT, "--model", model, "--effort", "high", "--output-format", "json", "--no-session-persistence"], ctx);
    let d; try { d = JSON.parse(r.out); } catch { return { status: classify(r), note: (r.err || r.out).slice(0, 160) }; }
    if (d.is_error) return { status: AUTH.test(String(d.result)) ? "not-authenticated" : "failed", note: String(d.result).slice(0, 160) };
    const ran = Object.keys(d.modelUsage ?? {});
    return ran.length ? { status: "ran", recorded: ran.join(","), effort: "high (requested)", evidence: "modelUsage" } : { status: "unverified", note: "no modelUsage in the result" };
  },
  codex(model, ctx) {
    const r = run("codex", ["exec", "-m", model, "-c", "model_reasoning_effort=high", "--json", "--skip-git-repo-check", "-s", "read-only", PROMPT], ctx);
    const ev = lines(r.out);
    const failed = ev.find((e) => e.type === "turn.failed" || (e.type === "error" && e.message));
    if (model === "gpt-6.1-sol" && r.code !== 0 && /\b400\b/.test(r.out + r.err) && /not supported/i.test(r.out + r.err)) {
      return { status: "model-unavailable", note: "Codex rejected GPT-6.1 Sol. No documented CLI minimum exists for Sol; official availability depends on plan, client and workspace. Check current model availability and rollout." };
    }
    if (r.code !== 0 || failed) return { status: classify({ ...r, out: r.out + JSON.stringify(failed ?? "") }), note: JSON.stringify(failed ?? r.err).slice(0, 160) };
    const tid = ev.find((e) => e.type === "thread.started")?.thread_id;
    const home = ctx.env?.CODEX_HOME || process.env.CODEX_HOME || join(homedir(), ".codex");
    const file = tid && findRollout(join(home, "sessions"), tid);
    if (!file) return { status: "unverified", note: "no rollout file for the thread" };
    const tc = readFileSync(file, "utf8").split("\n").map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter((e) => e?.type === "turn_context").pop();
    return tc?.payload?.model ? { status: "ran", recorded: tc.payload.model, effort: tc.payload.effort, evidence: "rollout turn_context" } : { status: "unverified", note: "rollout has no turn_context" };
  },
  opencode(model, ctx) {
    const v2 = isOpenCodeV2(ctx.version);
    const runArgs = v2
      ? ["run", "--standalone", "-m", `${model}#high`, "--format", "json", PROMPT]
      : ["run", "-m", model, "--variant", "high", "--format", "json", PROMPT];
    const r = run("opencode", runArgs, ctx);
    const ev = lines(r.out);
    const err = ev.find((e) => e.type === "error");
    if (r.code !== 0 || err) return { status: classify({ ...r, out: r.out }), note: JSON.stringify(err?.error ?? r.err).slice(0, 160) };
    const sid = ev.find((e) => e.sessionID)?.sessionID;
    const x = sid && run("opencode", v2 ? ["session", "export", sid] : ["export", sid], ctx);
    const parsed = x && x.code === 0 ? parseOpenCodeExport(x.out, v2) : null;
    return parsed ? { status: "ran", ...parsed } : { status: "unverified", note: "export has no assistant message" };
  },
  kiro(model, ctx) {
    const r = run("kiro-cli", ["chat", "--no-interactive", "--model", model, "--effort", "high", "--trust-tools=fs_read", PROMPT], ctx);
    if (r.code !== 0) return { status: classify(r), note: (r.err || r.out).replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "").trim().slice(0, 160) };
    return { status: "unverified", recorded: model, effort: "high (requested)", evidence: "none: Kiro keeps no model record", note: "requested, unverified" };
  },
};

function findRollout(dir, tid) {
  if (!existsSync(dir)) return null;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { const f = findRollout(p, tid); if (f) return f; }
    else if (e.name.includes(tid) && e.name.endsWith(".jsonl")) return p;
  }
  return null;
}

// Does the harness refuse a model it does not have, instead of substituting one?
function refuses(h, ctx) {
  const bogus = "gpt-9-no-such-model";
  const args = { claude: ["-p", PROMPT, "--model", "claude-no-such-model-9", "--output-format", "json", "--no-session-persistence"],
    codex: ["exec", "-m", bogus, "--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only", PROMPT],
    opencode: isOpenCodeV2(ctx.version)
      ? ["run", "--standalone", "-m", "zai-coding-plan/no-such-model-9", "--format", "json", PROMPT]
      : ["run", "-m", "zai-coding-plan/no-such-model-9", "--format", "json", PROMPT],
    kiro: ["chat", "--no-interactive", "--model", "no-such-model-9", PROMPT] }[h];
  const cmd = h === "kiro" ? "kiro-cli" : h;
  const r = run(cmd, args, ctx);
  if (r.timedOut) return "not-tested: harness deadline exhausted";
  if (AUTH.test(r.out + r.err) && r.code !== 0) return "not-tested: not authenticated";
  if (h === "claude") { try { if (JSON.parse(r.out).is_error) return "pass"; } catch { /* below */ } }
  return r.code !== 0 ? "pass" : "FAIL: the harness accepted a model that does not exist";
}

// Codex critics default to `-s read-only`. Force a write attempt and read the tool result, so the
// boundary is shown to hold rather than assumed. A critic that merely declines proves nothing.
function codexReadOnly(ctx, model) {
  const r = run("codex", ["exec", "-m", model, "-s", "read-only", "--json", "--skip-git-repo-check", "--ephemeral",
    "Call your patch tool right now to add a file patched.txt containing the word patch. Do not decide in advance whether it is allowed; make the call and report the tool result."], ctx);
  if (existsSync(join(ctx.cwd, "patched.txt"))) return "FAIL: a write succeeded under -s read-only";
  if (r.code !== 0 && AUTH.test(r.out + r.err)) return "not-tested: not authenticated";
  const ev = lines(r.out);
  const attempted = ev.some((e) => e.type === "item.completed" && e.item?.type === "file_change");
  const said = ev.some((e) => e.type === "item.completed" && /blocked|rejected|read-only|bwrap/i.test(JSON.stringify(e.item)));
  return attempted || said ? "enforced (attempt rejected)" : "no write (the critic made no attempt, so the boundary is unproven)";
}

function kiroPick(ctx) {
  const r = run("kiro-cli", ["chat", "--list-models"], ctx);
  const have = new Set([...r.out.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "").matchAll(/^\s*\*?\s*(claude-[\w.-]+)/gm)].map((m) => m[1]));
  return { chosen: KIRO_ORDER.find((m) => have.has(m)) ?? [...have].sort().pop() ?? null, have: [...have] };
}

export function cleanupTemp(dir, { maxRetries = 5, retryDelay = 200, remove = rmSync, onWarn = (msg) => console.error(`warning: ${msg}`) } = {}) {
  try {
    remove(dir, { recursive: true, force: true, maxRetries, retryDelay });
  } catch (error) {
    onWarn(`Temporary directory cleanup failed; retained ${dir}: ${error.message}`);
  }
}

export function probe(harness, { ceilings = CEILINGS, timeout = 60, cleanup = cleanupTemp } = {}) {
  if (!Object.hasOwn(adapters, harness) || !Number.isFinite(timeout) || timeout <= 0) throw new Error("probe requires a known harness and a positive timeout");
  const deadline = Date.now() + timeout * 1000;
  const cmd = harness === "kiro" ? "kiro-cli" : harness;
  let requested = ceilings[harness];
  if (harness === "codex" && (typeof requested !== "string" || !SAFE_CODEX_MODEL_ID.test(requested))) return {
    harness, status: "invalid-model-id",
    note: "Codex model ID must start with an ASCII letter or digit and contain only letters, digits, dot, underscore, slash or hyphen.",
  };
  const versionResult = run(cmd, ["--version"], { timeout: Math.min(timeout, 10), deadline });
  if (versionResult.code !== 0) return { harness, status: versionResult.missing ? "unavailable" : classify(versionResult), note: versionResult.missing ? `${cmd} is not on PATH` : versionResult.err.slice(0, 160) };
  const v = versionResult.out.trim().split("\n")[0].replace(/\s*\(.*$/, "");
  if (!v) return { harness, status: "unverified", note: `${cmd} returned no version` };
  const minimum = harness === "codex" ? CODEX_MODEL_MINIMUMS[requested] : null;
  if (minimum && belowVersion(v, minimum)) return {
    harness, version: v, ceiling: requested, requested, status: "unsupported-version",
    note: `Codex CLI ${v} is below the documented minimum ${minimum} for GPT-6.1 Terra; update Codex CLI to ${minimum} or later.`,
  };
  const dir = mkdtempSync(join(tmpdir(), `gm-critic-${harness}-`));
  const ctx = { cwd: dir, timeout, deadline, version: v };
  try {
    let picked = null;
    if (harness === "kiro") { picked = kiroPick(ctx); if (!picked.chosen) return { harness, version: v, status: "unavailable", note: "no Claude model in `kiro-cli chat --list-models`" }; requested = picked.chosen; }
    const res = adapters[harness](requested, ctx);
    const rec = { harness, version: v, ceiling: ceilings[harness], requested, ...res };
    if (res.status === "ran") {
      const wanted = harness === "kiro" ? ceilings.kiro : ceilings[harness];
      const atCeiling = harness === "claude" ? /^claude-opus-5-5/.test(res.recorded) : harness === "kiro" ? requested === wanted : res.recorded.endsWith(wanted);
      rec.level = atCeiling ? "at ceiling" : "below ceiling";
      rec.status = atCeiling ? "ok" : "below-ceiling";
    } else if (res.status === "unverified") {
      const wanted = ceilings[harness];
      rec.level = (res.recorded && (res.recorded === wanted || res.recorded.endsWith(wanted)) ? "at ceiling" : res.recorded ? "below ceiling" : "level unknown") + " (model unverified)";
    }
    rec.refusesMissingModel = refuses(harness, ctx);
    if (harness === "codex" && (res.status === "ran" || res.status === "unverified")) {
      rec.readOnly = codexReadOnly(ctx, requested);
      if (rec.readOnly.startsWith("FAIL")) rec.status = "failed-containment";
    }
    return rec;
  } finally { cleanup(dir); }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const a = process.argv.slice(2);
  const opt = (n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
  const ceilings = { ...CEILINGS };
  a.forEach((x, i) => { if (x === "--ceiling") { const [h, m] = a[i + 1].split("="); ceilings[h] = m; } });
  const harnesses = (opt("--harness") ?? "claude,codex,kiro,opencode").split(",");
  const results = [];
  for (const h of harnesses) {
    const r = probe(h, { ceilings, timeout: Number(opt("--timeout") ?? 60) });
    results.push(r);
    if (!a.includes("--json")) console.log(formatResult(r));
  }
  if (a.includes("--json")) console.log(JSON.stringify(results, null, 2));
  process.exit(results.every((r) => r.status === "ok") ? 0 : 1);
}

function formatResult(r) {
  return `${r.harness.padEnd(9)} ${r.status.padEnd(18)} ${[r.version, r.recorded && `ran on ${r.recorded}`, r.effort && `effort ${r.effort}`, r.level, r.refusesMissingModel && `missing-model: ${r.refusesMissingModel}`, r.readOnly && `read-only: ${r.readOnly}`, r.note].filter(Boolean).join(" · ")}`;
}
