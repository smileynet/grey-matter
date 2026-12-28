import fs from "node:fs";
import { buildScrubbedEnv, resolveWhere, spawnSafe } from "../process-util.mjs";

const AGY_EXTRA_ENV = ["GEMINI_API_KEY", "GOOGLE_API_KEY"];
const TRANSIENT_NET_RE = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|\b(502|503|529)\b|overloaded|service unavailable/i;

function extractRetryAfterSec(text) {
  const m = String(text || "").match(/retry[-_ ]?after[:\s]+(\d+)/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 300) : null;
}

export function detect() {
  const hits = resolveWhere("agy.exe");
  const exe = hits.find((p) => fs.existsSync(p)) || null;
  return { id: "agy", exe, available: Boolean(exe) };
}

export async function probeAuth(exe) {
  const res = await spawnSafe(exe, ["--version"], {
    env: buildScrubbedEnv(AGY_EXTRA_ENV),
    timeoutMs: 10_000,
  });
  const version = res.stdout.trim() || "unknown";
  return {
    ok: res.exitCode === 0,
    version,
    costBasis: "subscription_est",
    warnings: [`No --safe-mode, --ignore-user-config, --tools, or --no-mcp flags in agy ${version}; Packet Mode only`],
    rawExit: res.exitCode,
  };
}

/**
 * Use BOM-free NDJSON stream-json over UTF-8 stdin (verified live on agy 1.6.4):
 * - Eliminates the 28,000-char Windows CreateProcessW --print= argv cap.
 * - Exposes init.model so servedModel is cryptographically/envelope verified!
 * Wire shape: {"event":"user","message":{"role":"user","content":"..."}}\n
 */
export function buildInvocation({ prompt, schemaPath, model = "gemini-helium-high", timeoutMs = 120_000, tempCwd }) {
  const wallSec = Math.max(10, Math.floor(timeoutMs / 1000) - 5);
  const args = [
    "--mode", "plan",
    "--sandbox",
    "--disable-slash-commands",
    "--no-server",
    "--print-timeout", `${wallSec}s`,
    "--input-format", "stream-json",
    "--output-format", "stream-json",
    "--json-schema", schemaPath,
    "--model", model,
  ];
  const ndjsonLine = JSON.stringify({
    event: "user",
    message: { role: "user", content: prompt },
  }) + "\n";
  return {
    args,
    cwd: tempCwd,
    env: buildScrubbedEnv(AGY_EXTRA_ENV),
    stdinText: ndjsonLine,
    timeoutMs,
    note: "packet_mode_stream_json_stdin_explicit_model",
  };
}

export function parseEnvelope({ exitCode, stdout, stderr, timedOut, spawnError }) {
  if (spawnError) return { outcome: "crash", payload: null, servedModel: null, error: spawnError, envelopeKeys: [] };
  if (timedOut) return { outcome: "timeout", payload: null, servedModel: null, error: "timed_out", envelopeKeys: [] };

  let servedModel = null;
  let resultObj = null;
  let initKeys = [];
  const toolEvents = [];
  const seenToolSteps = new Set();
  const eventTypes = new Set();

  for (const rawLine of (stdout || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("{")) continue;
    let ev;
    try {
      ev = JSON.parse(line);
    } catch {
      continue;
    }
    if (ev?.event) eventTypes.add(ev.event);
    if (ev?.event === "init" && ev?.init) {
      initKeys = Object.keys(ev.init);
      if (typeof ev.init.model === "string") servedModel = ev.init.model;
    }
    // agy 1.6.4 emits tool calls as {"event":"step_update","step_update":{"step_index":N,"step_type":"tool","tool_name":"..."}}
    if (ev?.event === "step_update" && ev?.step_update?.step_type === "tool") {
      const stepIdx = ev.step_update.step_index;
      const toolName = ev.step_update.tool_name || ev.step_update.tool_info?.name || "tool";
      const key = stepIdx !== undefined ? `step:${stepIdx}:${toolName}` : toolName;
      if (!seenToolSteps.has(key)) {
        seenToolSteps.add(key);
        toolEvents.push(toolName);
      }
    } else if (
      ev?.event === "tool_use" ||
      ev?.event === "tool_call" ||
      ev?.event === "function_call" ||
      ev?.type === "tool_use" ||
      Boolean(ev?.tool_name || ev?.tool_call)
    ) {
      toolEvents.push(ev.tool_name || ev.name || ev.tool_call?.name || ev.event || ev.type || "tool");
    }
    if (ev?.event === "result" && ev?.result) {
      resultObj = ev.result;
    } else if (!ev?.event && (ev?.structured_output || ev?.response !== undefined)) {
      resultObj = ev;
    }
  }

  const warnings = [];
  if (/--mode plan has no effect/i.test(stderr || "")) {
    warnings.push("agy stderr: --mode plan has no effect with --disable-slash-commands");
  }

  // Fail closed in Packet Mode: any tool invocation violates read-only isolation.
  if (toolEvents.length > 0) {
    return {
      outcome: "tool_violation",
      payload: null,
      servedModel,
      initKeys,
      envelopeKeys: [...eventTypes, ...Object.keys(resultObj || {})],
      toolEvents,
      error: `unexpected tool invocation(s) in Packet Mode: ${[...new Set(toolEvents)].join(", ")}`,
      warnings,
    };
  }

  if (!resultObj) {
    const errText = `${stderr}\n${stdout}`;
    const retryAfterSec = extractRetryAfterSec(errText);
    if (/auth|login|unauthorized|401/i.test(errText)) return { outcome: "auth", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (/rate.?limit|429/i.test(errText)) return { outcome: "rate_limit", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (/quota|credit|billing/i.test(errText)) return { outcome: "quota", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    if (TRANSIENT_NET_RE.test(errText)) return { outcome: "transient_network", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
    return { outcome: exitCode === 0 ? "parse" : "crash", payload: null, servedModel, error: errText.slice(0, 400), envelopeKeys: [...eventTypes], retryAfterSec };
  }

  const envelopeKeys = [...eventTypes, ...Object.keys(resultObj)];
  if (!servedModel && typeof resultObj.model === "string") servedModel = resultObj.model;

  if (resultObj.status === "ERROR" || resultObj.is_error || resultObj.error) {
    const msg = String(resultObj.error || resultObj.response || stderr || "agy_error");
    const retryAfterSec = extractRetryAfterSec(`${stderr}\n${msg}`);
    const cls = /auth|login|unauthorized|401/i.test(msg) ? "auth"
      : /rate.?limit|429/i.test(msg) ? "rate_limit"
      : /quota|credit|billing/i.test(msg) ? "quota"
      : TRANSIENT_NET_RE.test(msg) ? "transient_network"
      : "crash";
    return { outcome: cls, payload: null, servedModel, error: msg.slice(0, 400), envelopeKeys, toolEvents, retryAfterSec };
  }

  if (resultObj.structured_output && typeof resultObj.structured_output === "object") {
    return {
      outcome: "ok",
      payload: resultObj.structured_output,
      servedModel,
      initKeys,
      envelopeKeys,
      toolEvents,
      usage: resultObj.usage ?? null,
      warnings,
    };
  }
  if (typeof resultObj.response === "string") {
    try {
      return {
        outcome: "ok",
        payload: JSON.parse(resultObj.response.trim()),
        servedModel,
        initKeys,
        envelopeKeys,
        toolEvents,
        usage: resultObj.usage ?? null,
        warnings,
      };
    } catch {
      return { outcome: "schema", payload: null, servedModel, error: "response not valid JSON", envelopeKeys, toolEvents };
    }
  }
  return { outcome: "schema", payload: null, servedModel, error: "missing structured_output", envelopeKeys, toolEvents };
}

export default { id: "agy", vendorFamily: "google", detect, probeAuth, buildInvocation, parseEnvelope };
