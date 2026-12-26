import fs from "node:fs";
import { buildScrubbedEnv, resolveWhere, spawnSafe } from "../process-util.mjs";

const CODEX_EXTRA_ENV = ["CODEX_HOME", "OPENAI_API_KEY", "OPENAI_BASE_URL"];
const TRANSIENT_NET_RE = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|\b(502|503|529)\b|overloaded|service unavailable/i;

function extractRetryAfterSec(text) {
  const m = String(text || "").match(/retry[-_ ]?after[:\s]+(\d+)/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 300) : null;
}

export function detect() {
  const hits = resolveWhere("codex.exe");
  const exe = hits.find((p) => fs.existsSync(p)) || null;
  return { id: "codex", exe, available: Boolean(exe) };
}

function detectCodexCostBasis() {
  return process.env.OPENAI_API_KEY ? "api_billed" : "subscription_est";
}

export async function probeAuth(exe) {
  const res = await spawnSafe(exe, ["--version"], {
    env: buildScrubbedEnv(CODEX_EXTRA_ENV),
    timeoutMs: 10_000,
  });
  return {
    ok: res.exitCode === 0,
    version: res.stdout.trim(),
    costBasis: detectCodexCostBasis(),
    warnings: [],
    rawExit: res.exitCode,
  };
}

export function buildInvocation({ prompt, schemaPath, outFile, model = null, timeoutMs = 120_000, tempCwd }) {
  // Drop --json and use --color never so codex exec emits the `model:`/`provider:`
  // header on stderr while writing strict schema-enforced JSON to -o outFile.
  const args = [
    "exec",
    "-s", "read-only",
    "--ignore-user-config",
    "--ignore-rules",
    "--ephemeral",
    "--no-subagents",
    "--skip-git-repo-check",
    "-c", "project_doc_max_bytes=0",
    "--color", "never",
    "--output-schema", schemaPath,
    "-o", outFile,
    "-C", tempCwd,
  ];
  if (model) {
    args.push("-m", model);
  }
  args.push("-");
  return {
    args,
    cwd: tempCwd,
    env: buildScrubbedEnv(CODEX_EXTRA_ENV),
    stdinText: prompt,
    timeoutMs,
    note: "read_only_ignore_user_config_project_doc_0_no_json_for_model_banner",
  };
}

export function parseEnvelope({ exitCode, stdout, stderr, outFile, timedOut, spawnError }) {
  if (spawnError) return { outcome: "crash", payload: null, servedModel: null, error: spawnError, envelopeKeys: [] };
  if (timedOut) return { outcome: "timeout", payload: null, servedModel: null, error: "timed_out", envelopeKeys: [] };

  let servedModel = null;
  let provider = null;
  let usage = null;
  const eventTypes = new Set();
  const toolEvents = [];
  const errStr = stderr || "";
  const outStr = stdout || "";

  // Primary metadata source in non-JSON mode: stderr banner.
  const mModel = errStr.match(/^model:\s*(.+)$/m);
  if (mModel) servedModel = mModel[1].trim();
  const mProv = errStr.match(/^provider:\s*(.+)$/m);
  if (mProv) provider = mProv[1].trim();
  const mTok = errStr.match(/tokens used\r?\n\s*([\d,]+)/i);
  if (mTok) {
    const totalTokens = Number.parseInt(mTok[1].replace(/,/g, ""), 10);
    if (Number.isFinite(totalTokens)) usage = { total_tokens: totalTokens };
  }

  // Fallback JSONL parser in case --json output was supplied.
  for (const line of outStr.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("{")) continue;
    try {
      const ev = JSON.parse(trimmed);
      if (ev.type) eventTypes.add(ev.type);
      if (!servedModel && typeof ev.model === "string") servedModel = ev.model;
      if (!servedModel && ev.item?.model && typeof ev.item.model === "string") servedModel = ev.item.model;
      if (ev.usage) usage = ev.usage;
      if (ev.item?.type && /command|tool|mcp|file_change/i.test(ev.item.type)) {
        toolEvents.push(ev.item.type);
      }
    } catch {
      // ignore non-JSON line
    }
  }
  if (provider) eventTypes.add(`provider:${provider}`);

  let fileText = "";
  if (outFile && fs.existsSync(outFile)) {
    fileText = fs.readFileSync(outFile, "utf8").trim();
  }

  if (exitCode !== 0 && !fileText) {
    const errText = `${errStr}\n${outStr}`;
    const retryAfterSec = extractRetryAfterSec(errText);
    if (/auth|login|unauthorized|401/i.test(errText)) return { outcome: "auth", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (/rate.?limit|429/i.test(errText)) return { outcome: "rate_limit", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (/quota|credit|billing|insufficient/i.test(errText)) return { outcome: "quota", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (TRANSIENT_NET_RE.test(errText)) return { outcome: "transient_network", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    return { outcome: "crash", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], toolEvents, retryAfterSec };
  }

  if (!fileText) {
    return { outcome: "parse", payload: null, servedModel, error: "output_file_missing_or_empty", envelopeKeys: [...eventTypes], toolEvents };
  }
  try {
    const payload = JSON.parse(fileText);
    return { outcome: "ok", payload, servedModel, usage, costBasis: detectCodexCostBasis(), envelopeKeys: [...eventTypes], toolEvents, warnings: [] };
  } catch (err) {
    return { outcome: "parse", payload: null, servedModel, error: err.message, envelopeKeys: [...eventTypes], toolEvents };
  }
}

export default { id: "codex", vendorFamily: "openai", detect, probeAuth, buildInvocation, parseEnvelope };
