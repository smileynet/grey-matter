import fs from "node:fs";
import path from "node:path";
import { buildScrubbedEnv, resolveMiseWhich, spawnSafe } from "../process-util.mjs";

const QWEN_EXTRA_ENV = ["QWEN_CODE_HOME", "DASHSCOPE_API_KEY", "OPENAI_API_KEY", "OPENAI_BASE_URL"];
const TRANSIENT_NET_RE = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|\b(502|503|529)\b|overloaded|service unavailable/i;

function extractRetryAfterSec(text) {
  const m = String(text || "").match(/retry[-_ ]?after[:\s]+(\d+)/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 300) : null;
}

/**
 * Resolve qwen directly to node.exe + cli-entry.js to bypass mise's .cmd shim
 * (which fails Node 24 spawn with ENOENT/EINVAL and uses EnableDelayedExpansion).
 */
export function detect() {
  const nodeExe = resolveMiseWhich("node");
  const qwenShim = resolveMiseWhich("qwen");
  if (!nodeExe || !qwenShim) {
    return { id: "qwen", exe: null, entryJs: null, available: false, reason: "mise node or qwen missing" };
  }
  const baseDir = path.dirname(qwenShim);
  const entryJs = path.join(baseDir, "node_modules", "@qwen-code", "qwen-code", "cli-entry.js");
  if (!fs.existsSync(nodeExe) || !fs.existsSync(entryJs)) {
    return { id: "qwen", exe: nodeExe, entryJs, available: false, reason: "cli-entry.js not found" };
  }
  return { id: "qwen", exe: nodeExe, entryJs, available: true };
}

export async function probeAuth(exe, entryJs) {
  const res = await spawnSafe(exe, [entryJs, "--version"], {
    env: buildScrubbedEnv(QWEN_EXTRA_ENV),
    timeoutMs: 15_000,
  });
  const version = res.stdout.trim() || "unknown";
  return {
    ok: res.exitCode === 0,
    version,
    costBasis: "subscription_est",
    warnings: [`No native Windows OS sandbox in @qwen-code/qwen-code ${version} (Linux bwrap/landlock only)`],
    rawExit: res.exitCode,
  };
}

export function buildInvocation({ prompt, entryJs, schemaPath, model = null, authType = "qwen-subscription", timeoutMs = 90_000, tempCwd }) {
  const wallSec = Math.max(10, Math.floor(timeoutMs / 1000) - 5);
  const args = [
    entryJs,
    "--bare",
    "--safe-mode",
    "--auth-type", authType,
    "--approval-mode", "plan",
    "--advisor", "off",
    "--max-subagent-depth", "1",
    "--chat-recording=false",
    "--max-wall-time", `${wallSec}s`,
    "--max-session-turns", "3",
    "--max-tool-calls", "0",
    "-o", "json",
    "--json-schema", `@${schemaPath}`,
  ];
  if (model) {
    args.push("-m", model);
  }
  return {
    args,
    cwd: tempCwd,
    env: buildScrubbedEnv(QWEN_EXTRA_ENV, {
      NO_UPDATE_NOTIFIER: "1",
      QWEN_DISABLE_AUTO_UPDATE: "1",
    }),
    stdinText: prompt,
    timeoutMs,
    note: "direct_node_cli_entry_max_tool_calls_0_advisor_off",
  };
}

export function parseEnvelope({ exitCode, stdout, stderr, timedOut, spawnError }) {
  if (spawnError) return { outcome: "crash", payload: null, servedModel: null, error: spawnError, envelopeKeys: [] };
  if (timedOut) return { outcome: "timeout", payload: null, servedModel: null, error: "timed_out", envelopeKeys: [] };
  if (exitCode === 55) {
    return { outcome: "budget", payload: null, servedModel: null, error: `exit_55_budget_abort: ${stderr.slice(0, 300)}`, envelopeKeys: [] };
  }

  let parsed = null;
  try {
    parsed = JSON.parse(stdout.trim());
  } catch {
    const errText = `${stderr}\n${stdout}`;
    const retryAfterSec = extractRetryAfterSec(errText);
    if (/auth|login|unauthorized|401|api.?key/i.test(errText)) return { outcome: "auth", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (/rate.?limit|429/i.test(errText)) return { outcome: "rate_limit", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (/quota|credit|billing/i.test(errText)) return { outcome: "quota", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (TRANSIENT_NET_RE.test(errText)) return { outcome: "transient_network", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    return { outcome: exitCode === 0 ? "parse" : "crash", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
  }

  // Qwen JSON output can be an array of events or a single result object.
  const envelope = Array.isArray(parsed)
    ? [...parsed].reverse().find((x) => x && typeof x === "object" && (x.type === "result" || x.structured_output || x.result !== undefined)) || parsed[parsed.length - 1]
    : parsed;
  const envelopeKeys = envelope && typeof envelope === "object" ? Object.keys(envelope) : [];

  const servedModel =
    (typeof envelope?.model === "string" ? envelope.model : null) ||
    (envelope?.modelUsage && typeof envelope.modelUsage === "object" ? Object.keys(envelope.modelUsage)[0] : null) ||
    (Array.isArray(parsed) ? parsed.find((x) => typeof x?.model === "string")?.model || null : null);

  if (envelope?.is_error) {
    const errMsg = typeof envelope?.error?.message === "string"
      ? envelope.error.message
      : String(envelope.result || envelope.error || stderr);
    const retryAfterSec = extractRetryAfterSec(`${stderr}\n${errMsg}`);
    const cls = /auth|login|unauthorized|401|api.?key/i.test(errMsg) ? "auth"
      : /rate.?limit|429/i.test(errMsg) ? "rate_limit"
      : /quota|credit|billing/i.test(errMsg) ? "quota"
      : TRANSIENT_NET_RE.test(errMsg) ? "transient_network"
      : "crash";
    return { outcome: cls, payload: null, servedModel, error: errMsg.slice(0, 400), envelopeKeys, retryAfterSec };
  }
  if (envelope?.structured_result && typeof envelope.structured_result === "object") {
    return { outcome: "ok", payload: envelope.structured_result, servedModel, envelopeKeys, usage: envelope?.usage ?? null, warnings: [] };
  }
  if (envelope?.structured_output && typeof envelope.structured_output === "object") {
    return { outcome: "ok", payload: envelope.structured_output, servedModel, envelopeKeys, usage: envelope?.usage ?? null, warnings: [] };
  }
  if (typeof envelope?.result === "string") {
    try {
      return { outcome: "ok", payload: JSON.parse(envelope.result.trim()), servedModel, envelopeKeys, usage: envelope?.usage ?? null, warnings: [] };
    } catch {
      return { outcome: "schema", payload: null, servedModel, error: "missing structured_output", envelopeKeys };
    }
  }
  if (envelope && typeof envelope === "object" && "packetNonce" in envelope && "findings" in envelope) {
    return { outcome: "ok", payload: envelope, servedModel, envelopeKeys, warnings: [] };
  }
  return { outcome: "schema", payload: null, servedModel, error: "unrecognized_qwen_envelope", envelopeKeys };
}

export default { id: "qwen", vendorFamily: "alibaba", detect, probeAuth, buildInvocation, parseEnvelope };
