import fs from "node:fs";
import { buildScrubbedEnv, resolveWhere, spawnSafe } from "../process-util.mjs";

const CLAUDE_EXTRA_ENV = ["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR"];

export function detect() {
  const hits = resolveWhere("claude.exe");
  const exe = hits.find((p) => fs.existsSync(p)) || null;
  return { id: "claude", exe, available: Boolean(exe) };
}

const TRANSIENT_NET_RE = /ECONNRESET|ETIMEDOUT|EAI_AGAIN|socket hang up|\b(502|503|529)\b|overloaded|service unavailable/i;

function extractRetryAfterSec(text) {
  const m = String(text || "").match(/retry[-_ ]?after[:\s]+(\d+)/i);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 300) : null;
}

const AUTH_ERR_RE = /auth|login|unauthorized|401|invalid.?token|expired.?token|oauth.?token|access.?token/i;
const QUOTA_ERR_RE = /quota|credit|billing|budget|context.?length|max.?tokens|token.?limit/i;

export async function probeAuth(exe) {
  const scrubbed = buildScrubbedEnv(CLAUDE_EXTRA_ENV);
  const [res, verRes] = await Promise.all([
    spawnSafe(exe, ["auth", "status"], { env: scrubbed, timeoutMs: 15_000 }),
    spawnSafe(exe, ["--version"], { env: scrubbed, timeoutMs: 10_000 }),
  ]);
  let parsed = null;
  try {
    parsed = JSON.parse(res.stdout.trim());
  } catch {
    // non-JSON output
  }
  const warnings = [];
  let daysUntilExpiry = null;
  let expirySeverity = null;
  if (parsed?.loginExpiresAt) {
    const expMs = Date.parse(parsed.loginExpiresAt);
    if (Number.isFinite(expMs)) {
      daysUntilExpiry = (expMs - Date.now()) / (1000 * 60 * 60 * 24);
      if (daysUntilExpiry < 3) {
        expirySeverity = "high";
        warnings.push(
          `HIGH: Claude OAuth expires in ${daysUntilExpiry.toFixed(1)}d (${parsed.loginExpiresAt}). Run 'claude auth login' or 'claude setup-token' before unattended sweeps.`,
        );
      } else if (daysUntilExpiry < 7) {
        expirySeverity = "warn";
        warnings.push(`OAuth login expires in ${daysUntilExpiry.toFixed(1)}d (${parsed.loginExpiresAt})`);
      }
    }
  }
  if (/expir/i.test(res.stderr)) warnings.push(res.stderr.trim().slice(0, 240));
  const authMethod = parsed?.authMethod || null;
  const planTier = parsed?.planTier || null;
  const costBasis = authMethod === "claude.ai"
    ? "subscription_est"
    : authMethod
      ? "api_billed"
      : "unknown";
  return {
    ok: Boolean(parsed?.loggedIn),
    version: verRes.exitCode === 0 ? (verRes.stdout.trim() || null) : null,
    authMethod,
    planTier,
    costBasis,
    loginExpiresAt: parsed?.loginExpiresAt || null,
    daysUntilExpiry,
    expirySeverity,
    warnings,
    rawExit: res.exitCode,
  };
}

export function buildInvocation({ prompt, schemaObj, model = "sonnet", timeoutMs = 90_000, tempCwd, authMethod = "claude.ai" }) {
  // Never pass --bare under claude.ai OAuth (per claude --help: --bare skips OAuth/keychain).
  const args = [
    "-p",
    "--restricted",
    "--safe-mode",
    "--tools", "",
    "--permission-prompts", "none",
    "--no-session-persistence",
    "--disable-slash-commands",
    "--strict-mcp-config",
    "--output-format", "json",
    "--json-schema", JSON.stringify(schemaObj),
    "--model", model,
  ];
  return {
    args,
    cwd: tempCwd,
    env: buildScrubbedEnv(CLAUDE_EXTRA_ENV),
    stdinText: prompt,
    timeoutMs,
    note: authMethod === "claude.ai" ? "oauth_safe_mode_no_bare" : "api_key_mode",
  };
}

export function parseEnvelope({ exitCode, stdout, stderr, timedOut, spawnError }) {
  if (spawnError) return { outcome: "crash", payload: null, servedModel: null, error: spawnError, envelopeKeys: [] };
  if (timedOut) return { outcome: "timeout", payload: null, servedModel: null, error: "timed_out", envelopeKeys: [] };

  let envObj = null;
  try {
    envObj = JSON.parse(stdout.trim());
  } catch {
    const errText = `${stderr}\n${stdout}`;
    const retryAfterSec = extractRetryAfterSec(errText);
    if (/rate.?limit|429/i.test(errText)) return { outcome: "rate_limit", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (QUOTA_ERR_RE.test(errText)) return { outcome: "quota", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (AUTH_ERR_RE.test(errText)) return { outcome: "auth", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    if (TRANSIENT_NET_RE.test(errText)) return { outcome: "transient_network", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
    return { outcome: exitCode === 0 ? "parse" : "crash", payload: null, servedModel: null, error: errText.slice(0, 400), envelopeKeys: [], retryAfterSec };
  }

  const envelopeKeys = Object.keys(envObj || {});
  const modelKeys = envObj?.modelUsage && typeof envObj.modelUsage === "object"
    ? Object.keys(envObj.modelUsage)
    : [];
  const servedModel = modelKeys.length > 0 ? modelKeys[0] : (typeof envObj?.model === "string" ? envObj.model : null);

  if (envObj?.is_error) {
    const msg = String(envObj.result || stderr || "is_error=true");
    const retryAfterSec = extractRetryAfterSec(`${stderr}\n${msg}`);
    const cls = /rate.?limit|429/i.test(msg) ? "rate_limit"
      : QUOTA_ERR_RE.test(msg) ? "quota"
      : AUTH_ERR_RE.test(msg) ? "auth"
      : TRANSIENT_NET_RE.test(msg) ? "transient_network"
      : "crash";
    return { outcome: cls, payload: null, servedModel, error: msg.slice(0, 400), envelopeKeys, totalCostUsd: envObj?.total_cost_usd ?? null, retryAfterSec };
  }

  if (envObj?.structured_output && typeof envObj.structured_output === "object") {
    return {
      outcome: "ok",
      payload: envObj.structured_output,
      servedModel,
      modelKeys,
      envelopeKeys,
      totalCostUsd: envObj?.total_cost_usd ?? null,
      usage: envObj?.usage ?? null,
      warnings: /expir/i.test(stderr) ? [stderr.trim().slice(0, 240)] : [],
    };
  }

  // Fallback only if Claude returned pure JSON text inside result (no regex scraping).
  if (typeof envObj?.result === "string") {
    try {
      const p = JSON.parse(envObj.result.trim());
      return { outcome: "ok", payload: p, servedModel, modelKeys, envelopeKeys, totalCostUsd: envObj?.total_cost_usd ?? null, warnings: [] };
    } catch {
      return { outcome: "schema", payload: null, servedModel, error: "missing structured_output", envelopeKeys };
    }
  }
  return { outcome: "schema", payload: null, servedModel, error: "missing structured_output", envelopeKeys };
}

export default { id: "claude", vendorFamily: "anthropic", detect, probeAuth, buildInvocation, parseEnvelope };
