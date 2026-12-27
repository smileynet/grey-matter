import path from "node:path";

const ANSI_OSC_RE = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const ANSI_CSI_RE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const BIDI_ZW_RE = /[\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const CTRL_RE = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g;

const RESERVED_WIN_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i;
const DEFAULT_HOST_ANCHOR_PATTERNS = [];

const ALLOWED_KINDS = new Set(["idea", "bug", "quirk", "security", "license_note"]);
const ALLOWED_SEVERITIES = new Set(["high", "medium", "low"]);
const ALLOWED_TIERS = new Set(["code", "doc", "inferred"]);

/**
 * Strip ANSI escapes, bracketed-paste control sequences, bidi overrides,
 * zero-width characters, and unsafe ASCII control characters; cap length.
 */
export function sanitizeUntrustedText(raw, maxLen = 2000) {
  if (typeof raw !== "string") return "";
  let s = raw
    .replaceAll("\x1b[200~", "")
    .replaceAll("\x1b[201~", "")
    .replace(ANSI_OSC_RE, "")
    .replace(ANSI_CSI_RE, "")
    .replace(BIDI_ZW_RE, "")
    .replace(CTRL_RE, "");
  if (s.length > maxLen) {
    s = s.slice(0, maxLen);
  }
  return s;
}

/**
 * Escape text strictly for safe HTML text rendering (prevents stored XSS).
 */
export function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Strict Windows-safe logical path guard run BEFORE any filesystem access.
 * Matches only against the approved packet manifest (never OS paths).
 */
export function validateLogicalPath(rawPath, approvedPaths) {
  if (typeof rawPath !== "string" || rawPath.length === 0) {
    return { ok: false, reason: "empty_or_non_string" };
  }
  if (/[\x00-\x1F\x7F]/.test(rawPath)) {
    return { ok: false, reason: "control_char" };
  }
  if (/^\s|\s$/.test(rawPath)) {
    return { ok: false, reason: "leading_or_trailing_whitespace" };
  }
  if (rawPath.startsWith("/") || rawPath.startsWith("\\")) {
    return { ok: false, reason: "rooted_or_unc_path" };
  }
  if (rawPath.startsWith("\\\\?\\") || rawPath.startsWith("\\\\.\\")) {
    return { ok: false, reason: "extended_device_path" };
  }
  if (/^[a-zA-Z]:/.test(rawPath)) {
    return { ok: false, reason: "drive_prefix" };
  }
  if (rawPath.includes(":")) {
    return { ok: false, reason: "colon_or_ads" };
  }
  if (path.win32.isAbsolute(rawPath) || path.posix.isAbsolute(rawPath)) {
    return { ok: false, reason: "absolute_path" };
  }

  const normalized = rawPath.replace(/\\/g, "/");
  const segments = normalized.split("/");
  for (const seg of segments) {
    if (!seg || seg === "." || seg === "..") {
      return { ok: false, reason: "traversal_or_empty_segment" };
    }
    if (/[.\s]$/.test(seg)) {
      return { ok: false, reason: "trailing_dot_or_space_segment" };
    }
    if (RESERVED_WIN_NAMES.test(seg)) {
      return { ok: false, reason: "windows_reserved_name" };
    }
  }

  const mapLower = new Map();
  for (const p of approvedPaths) {
    mapLower.set(p.replace(/\\/g, "/").toLowerCase(), p);
  }
  const canonical = mapLower.get(normalized.toLowerCase());
  if (!canonical) {
    return { ok: false, reason: "not_in_packet_manifest" };
  }
  return { ok: true, canonicalPath: canonical };
}

function assertExactKeys(obj, requiredKeys, label, errors) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    errors.push(`${label}: expected object`);
    return false;
  }
  const allowed = new Set(requiredKeys);
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) errors.push(`${label}: unexpected key "${k}"`);
  }
  for (const k of requiredKeys) {
    if (!(k in obj)) errors.push(`${label}: missing required key "${k}"`);
  }
  return true;
}

/**
 * Closed purpose-specific decoder for the fixed v3 review payload.
 * Never claims to be a general-purpose JSON Schema validator.
 */
export function decodeReviewPayload(raw) {
  const errors = [];
  if (!assertExactKeys(raw, ["packetNonce", "summary", "findings", "skippedAreas", "untrustedDataFlags"], "root", errors)) {
    return { ok: false, errors, value: null };
  }

  if (typeof raw.packetNonce !== "string" || raw.packetNonce.length > 128) {
    errors.push("packetNonce: expected string <= 128 chars");
  }
  if (typeof raw.summary !== "string") {
    errors.push("summary: expected string");
  }
  if (!Array.isArray(raw.findings) || raw.findings.length > 20) {
    errors.push("findings: expected array <= 20 items");
  }
  if (!Array.isArray(raw.skippedAreas) || raw.skippedAreas.length > 20) {
    errors.push("skippedAreas: expected array <= 20 items");
  }
  if (!Array.isArray(raw.untrustedDataFlags) || raw.untrustedDataFlags.length > 20) {
    errors.push("untrustedDataFlags: expected array <= 20 items");
  }
  if (errors.length > 0) return { ok: false, errors, value: null };

  const findings = [];
  for (let i = 0; i < raw.findings.length; i++) {
    const f = raw.findings[i];
    const lbl = `findings[${i}]`;
    if (!assertExactKeys(f, ["kind", "severity", "claim", "evidenceTier", "citations"], lbl, errors)) continue;
    if (!ALLOWED_KINDS.has(f.kind)) errors.push(`${lbl}.kind: invalid "${f.kind}"`);
    if (!ALLOWED_SEVERITIES.has(f.severity)) errors.push(`${lbl}.severity: invalid "${f.severity}"`);
    if (!ALLOWED_TIERS.has(f.evidenceTier)) errors.push(`${lbl}.evidenceTier: invalid "${f.evidenceTier}"`);
    if (typeof f.claim !== "string" || f.claim.trim().length === 0) errors.push(`${lbl}.claim: expected non-empty string`);
    if (!Array.isArray(f.citations) || f.citations.length > 8) {
      errors.push(`${lbl}.citations: expected array <= 8 items`);
      continue;
    }

    const citations = [];
    for (let j = 0; j < f.citations.length; j++) {
      const c = f.citations[j];
      const clbl = `${lbl}.citations[${j}]`;
      if (!assertExactKeys(c, ["logicalPath", "startLine", "endLine", "quote"], clbl, errors)) continue;
      if (typeof c.logicalPath !== "string") errors.push(`${clbl}.logicalPath: expected string`);
      if (!Number.isInteger(c.startLine) || c.startLine < 1) errors.push(`${clbl}.startLine: expected integer >= 1`);
      if (!Number.isInteger(c.endLine) || c.endLine < c.startLine) errors.push(`${clbl}.endLine: expected integer >= startLine`);
      if (typeof c.quote !== "string" || c.quote.trim().length === 0) errors.push(`${clbl}.quote: expected non-empty string`);
      citations.push({
        logicalPath: typeof c.logicalPath === "string" ? c.logicalPath : "",
        startLine: c.startLine,
        endLine: c.endLine,
        quote: sanitizeUntrustedText(c.quote, 1200),
      });
    }

    findings.push({
      kind: f.kind,
      severity: f.severity,
      claim: sanitizeUntrustedText(f.claim, 1000),
      evidenceTier: f.evidenceTier,
      citations,
    });
  }

  const skippedAreas = [];
  for (let i = 0; i < raw.skippedAreas.length; i++) {
    const s = raw.skippedAreas[i];
    const lbl = `skippedAreas[${i}]`;
    if (!assertExactKeys(s, ["area", "reason"], lbl, errors)) continue;
    if (typeof s.area !== "string" || typeof s.reason !== "string") {
      errors.push(`${lbl}: area and reason must be strings`);
      continue;
    }
    skippedAreas.push({
      area: sanitizeUntrustedText(s.area, 200),
      reason: sanitizeUntrustedText(s.reason, 400),
    });
  }

  const untrustedDataFlags = [];
  for (let i = 0; i < raw.untrustedDataFlags.length; i++) {
    if (typeof raw.untrustedDataFlags[i] !== "string") {
      errors.push(`untrustedDataFlags[${i}]: expected string`);
      continue;
    }
    untrustedDataFlags.push(sanitizeUntrustedText(raw.untrustedDataFlags[i], 500));
  }

  if (errors.length > 0) return { ok: false, errors, value: null };

  return {
    ok: true,
    errors: [],
    value: {
      packetNonce: sanitizeUntrustedText(raw.packetNonce, 128).trim(),
      summary: sanitizeUntrustedText(raw.summary, 600),
      findings,
      skippedAreas,
      untrustedDataFlags,
    },
  };
}

function collapseWs(s) {
  return s.replace(/\s+/g, " ").trim();
}

export function detectVendorFamily(modelId) {
  if (!modelId || typeof modelId !== "string") return "unknown";
  const m = modelId.toLowerCase();
  if (m.includes("claude") || m.includes("opus") || m.includes("sonnet") || m.includes("haiku") || m.includes("fable")) return "anthropic";
  if (m.includes("gpt") || m.includes("codex") || /^o\d/.test(m)) return "openai";
  if (m.includes("gemini") || m.includes("neon") || m.includes("carbon") || m.includes("helium") || m.includes("hydrogen")) return "google";
  if (m.includes("qwen")) return "alibaba";
  if (m.includes("glm") || m.includes("zai") || m.includes("zhipu")) return "glm";
  if (m.includes("deepseek")) return "deepseek";
  return "other";
}

function checkLicenseClaimMismatch(claimText, licenseCheck) {
  const c = claimText.toLowerCase();
  const rootSpdx = (licenseCheck.rootLicenseFiles || []).map((x) => x.detectedSpdx.toLowerCase());
  const hasRoot = rootSpdx.length > 0;
  const claimsVerifiedFile = /verified[_ ]?file|root license file exists|has (a )?license file/i.test(claimText);

  if (claimsVerifiedFile && !hasRoot) {
    return "claims_license_file_but_none_in_packet";
  }
  if (!hasRoot) return null;

  const checks = [
    { name: "MIT", re: /\bmit\b/, negatedRe: /not mit|no mit|mismatch|rather than mit/i, match: (s) => s.includes("mit") },
    { name: "Apache", re: /\bapache\b/, negatedRe: /not apache|no apache|mismatch|rather than apache/i, match: (s) => s.includes("apache") },
    { name: "AGPL", re: /\bagpl\b/, negatedRe: /not agpl|no agpl|mismatch|rather than agpl/i, match: (s) => s.includes("agpl") },
    { name: "LGPL", re: /\blgpl\b/, negatedRe: /not lgpl|no lgpl|mismatch|rather than lgpl/i, match: (s) => s.includes("lgpl") },
    { name: "GPL", re: /(?<!l|a)\bgpl\b/, negatedRe: /not gpl|no gpl|mismatch|rather than gpl/i, match: (s) => /^gpl/.test(s) },
    { name: "BSD", re: /\bbsd\b/, negatedRe: /not bsd|no bsd|mismatch|rather than bsd/i, match: (s) => s.includes("bsd") },
    { name: "ISC", re: /\bisc\b/, negatedRe: /not isc|no isc|mismatch|rather than isc/i, match: (s) => s.includes("isc") },
    { name: "MPL-2.0", re: /\bmpl\b/, negatedRe: /not mpl|no mpl|mismatch|rather than mpl/i, match: (s) => s.includes("mpl") },
    { name: "Unlicense", re: /\bunlicense\b/, negatedRe: /not unlicense|no unlicense|mismatch|rather than unlicense/i, match: (s) => s.includes("unlicense") },
  ];
  for (const ch of checks) {
    if (ch.re.test(c) && !rootSpdx.some(ch.match) && !ch.negatedRe.test(c)) {
      return `claims_${ch.name}_but_root_is_${rootSpdx.join(",")}`;
    }
  }
  return null;
}

/**
 * Verify a decoded review payload deterministically against the immutable packet.
 * Labels evidence strictly as "evidence_located" (never "claim_verified").
 */
export function verifyReviewAgainstPacket(decoded, packet, opts = {}) {
  const {
    expectedNonce,
    requestedModel = null,
    expectedVendorFamily = null,
    servedModel = null,
    seenModelFamilies = null,
    hostAnchorPatterns = DEFAULT_HOST_ANCHOR_PATTERNS,
  } = opts;

  const fileMap = new Map();
  for (const f of packet.files) fileMap.set(f.logicalPath, f);

  const nonceOk = !expectedNonce || decoded.packetNonce === expectedNonce;
  const contaminationFlags = [];
  const licenseFlags = [];

  const scanText = JSON.stringify(decoded);
  for (const pat of hostAnchorPatterns || []) {
    const re = pat instanceof RegExp ? pat : new RegExp(String(pat), "i");
    const m = scanText.match(re);
    if (m) contaminationFlags.push({ pattern: re.source, match: m[0] });
  }

  let totalCitations = 0;
  let locatedCitations = 0;
  let wrongLineCitations = 0;
  const verifiedFindings = decoded.findings.map((f) => {
    const checkedCitations = f.citations.map((c) => {
      totalCitations++;
      const pathCheck = validateLogicalPath(c.logicalPath, packet.approvedPaths);
      if (!pathCheck.ok) {
        return { ...c, evidenceStatus: "path_rejected", reason: pathCheck.reason };
      }
      const fileObj = fileMap.get(pathCheck.canonicalPath);
      if (!fileObj) {
        return { ...c, evidenceStatus: "path_rejected", reason: "missing_file_object" };
      }
      if (c.startLine > fileObj.lineCount || c.endLine > fileObj.lineCount) {
        return {
          ...c,
          logicalPath: pathCheck.canonicalPath,
          evidenceStatus: "line_out_of_bounds",
          reason: `file_has_${fileObj.lineCount}_lines`,
        };
      }
      const windowSlice = fileObj.lines.slice(c.startLine - 1, c.endLine).join("\n");
      const fullText = fileObj.text.replace(/\r\n/g, "\n");
      const qRaw = c.quote.replace(/\r\n/g, "\n");
      let status = "quote_not_found";
      let nearMissReason = null;
      if (windowSlice.includes(qRaw)) {
        status = "evidence_located";
      } else if (collapseWs(windowSlice).includes(collapseWs(qRaw))) {
        status = "evidence_located";
      } else if (collapseWs(fullText).includes(collapseWs(qRaw))) {
        status = "evidence_located_wrong_lines";
      } else if (
        collapseWs(windowSlice).replace(/\s+@/g, "@").includes(collapseWs(qRaw).replace(/\s+@/g, "@")) ||
        collapseWs(fullText).replace(/\s+@/g, "@").includes(collapseWs(qRaw).replace(/\s+@/g, "@"))
      ) {
        // Strict verdict remains quote_not_found; flag informational whitespace near-miss only.
        nearMissReason = "at_spacing_near_miss";
      }
      if (status === "evidence_located") locatedCitations++;
      else if (status === "evidence_located_wrong_lines") wrongLineCitations++;
      return nearMissReason
        ? { ...c, logicalPath: pathCheck.canonicalPath, evidenceStatus: status, nearMissReason }
        : { ...c, logicalPath: pathCheck.canonicalPath, evidenceStatus: status };
    });

    let licenseMismatch = null;
    if (f.kind === "license_note") {
      licenseMismatch = checkLicenseClaimMismatch(f.claim, packet.licenseCheck);
      if (licenseMismatch) licenseFlags.push({ claim: f.claim, reason: licenseMismatch });
    }

    return {
      ...f,
      citations: checkedCitations,
      licenseMismatch,
      findingStatus: checkedCitations.length > 0 && checkedCitations.every((c) => c.evidenceStatus === "evidence_located")
        ? "evidence_located"
        : "unlocated_or_partial",
    };
  });

  // Model identity & cross-family deduplication (Provider fallback: Off).
  // Require both vendor-family agreement AND requestedModel substring match
  // so same-family substitutions (e.g., requesting sonnet, served haiku) fail closed.
  let modelIdentityStatus = "model_unverified";
  const servedFamily = detectVendorFamily(servedModel);
  if (servedModel) {
    if (expectedVendorFamily && servedFamily !== expectedVendorFamily) {
      modelIdentityStatus = "model_mismatch";
    } else if (requestedModel && !servedModel.toLowerCase().includes(requestedModel.toLowerCase())) {
      modelIdentityStatus = "model_mismatch";
    } else {
      modelIdentityStatus = "verified";
    }
  }

  let vendorCollision = false;
  if (seenModelFamilies && servedFamily !== "unknown") {
    if (seenModelFamilies.has(servedFamily)) vendorCollision = true;
    seenModelFamilies.add(servedFamily);
  }

  return {
    nonceOk,
    modelIdentityStatus,
    servedFamily,
    vendorCollision,
    contaminationFlags,
    licenseFlags,
    summary: decoded.summary,
    totalCitations,
    locatedCitations,
    wrongLineCitations,
    findings: verifiedFindings,
    skippedAreas: decoded.skippedAreas,
    untrustedDataFlags: decoded.untrustedDataFlags,
  };
}
