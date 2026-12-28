// untrusted-envelope.mjs — clean-room reference implementation for GS-66:
//   1. Secret scrubber (OpenAI, GitHub, AWS, Bearer tokens).
//   2. Per-call CSPRNG nonce-tagged untrusted-content envelope (neutralizes forged closing tags
//      and literal nonce echoes).
//   3. fsync-flushed hash-chained append-only JSONL audit log storing params_sha256 (no raw secrets).
import { createHash, randomBytes } from "node:crypto";
import { closeSync, existsSync, fstatSync, fsyncSync, openSync, readFileSync, readSync, writeSync } from "node:fs";

const SECRET_PATTERNS = [
  { name: "openai_key", re: /\bsk-[A-Za-z0-9_-]{16,}\b/g, mask: "[REDACTED:openai_key]" },
  {
    name: "github_token",
    re: /(?<![A-Za-z0-9_])(?:(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]+)(?![A-Za-z0-9_])/g,
    mask: "[REDACTED:github_token]",
  },
  { name: "aws_key", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, mask: "[REDACTED:aws_key]" },
  {
    name: "bearer",
    re: /(?<![A-Za-z0-9])Bearer\s+[A-Za-z0-9._~+/=-]{16,}(?![A-Za-z0-9._~+/=-])/gi,
    mask: "Bearer [REDACTED:bearer]",
  },
];

export function scrubSecrets(text) {
  let out = String(text ?? "");
  const redactedCounts = {};
  for (const { name, re, mask } of SECRET_PATTERNS) {
    re.lastIndex = 0;
    let count = 0;
    out = out.replace(re, () => {
      count++;
      return mask;
    });
    if (count > 0) redactedCounts[name] = count;
  }
  return { text: out, redactedCounts };
}

export function wrapUntrusted(rawText, { nonce = randomBytes(16).toString("hex"), label = "untrusted_data" } = {}) {
  const safeLabel = String(label).replace(/[^a-z0-9_-]/gi, "_");
  const { text: scrubbed, redactedCounts } = scrubSecrets(rawText);
  // Neutralize any forged opening/closing tags matching the envelope tag, and neutralize literal nonce echoes.
  const tagRe = new RegExp(`</?\\s*${safeLabel}\\b[^>]*>`, "gi");
  const body = scrubbed
    .replace(tagRe, (m) => `[NEUTRALIZED_TAG:${m.replace(/</g, "&lt;").replace(/>/g, "&gt;")}]`)
    .replaceAll(nonce, "[NEUTRALIZED_NONCE]");
  const envelope = `<${safeLabel} nonce="${nonce}">\n${body}\n</${safeLabel}>`;
  return {
    nonce,
    label: safeLabel,
    body,
    envelope,
    redactedCounts,
    contained: !tagRe.test(body) && !body.includes(nonce),
  };
}

function sha256(str) {
  return createHash("sha256").update(str, "utf8").digest("hex");
}

function canonicalEntryPayload(entry) {
  return JSON.stringify({
    seq: entry.seq,
    ts: entry.ts,
    tool: entry.tool,
    params_sha256: entry.params_sha256,
    outcome: entry.outcome,
    prev_hash: entry.prev_hash,
  });
}

function isPlainObject(val) {
  if (val === null || typeof val !== "object" || Array.isArray(val)) return false;
  const proto = Object.getPrototypeOf(val);
  return proto === Object.prototype || proto === null;
}

function hasValidEntryShape(entry) {
  return (
    isPlainObject(entry) &&
    Number.isSafeInteger(entry.seq) &&
    entry.seq >= 1 &&
    typeof entry.ts === "string" &&
    typeof entry.tool === "string" &&
    typeof entry.params_sha256 === "string" &&
    typeof entry.outcome === "string" &&
    typeof entry.prev_hash === "string" &&
    typeof entry.entry_hash === "string"
  );
}

export class HashChainedAuditLog {
  constructor(filePath) {
    this.filePath = filePath;
    this.seq = 0;
    this.tipHash = "0".repeat(64);
    if (existsSync(filePath)) {
      const check = verifyAuditChain(filePath);
      if (!check.chain_valid) {
        throw new Error(`Cannot append to corrupt audit log: ${check.error} (seq=${check.seq ?? check.actualSeq ?? "?"})`);
      }
      this.seq = check.entries;
      this.tipHash = check.tip_hash;
    }
  }

  append({ tool, params, outcome = "ok", ts = new Date().toISOString() }) {
    const { text: scrubbedParams } = scrubSecrets(JSON.stringify(params ?? {}));
    const entry = {
      seq: this.seq + 1,
      ts,
      tool: String(tool),
      params_sha256: sha256(scrubbedParams),
      outcome: String(outcome),
      prev_hash: this.tipHash,
    };
    entry.entry_hash = sha256(canonicalEntryPayload(entry));

    const payload = Buffer.from(JSON.stringify(entry) + "\n", "utf8");
    const fd = openSync(this.filePath, "a+");
    try {
      const { size } = fstatSync(fd);
      if (size > 0) {
        const lastByte = Buffer.alloc(1);
        readSync(fd, lastByte, 0, 1, size - 1);
        if (lastByte[0] !== 0x0a) {
          throw new Error("Cannot append to audit log missing trailing newline");
        }
      }
      let written = 0;
      while (written < payload.length) {
        const n = writeSync(fd, payload, written, payload.length - written);
        if (n <= 0) throw new Error("Short write to audit log");
        written += n;
      }
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    this.seq = entry.seq;
    this.tipHash = entry.entry_hash;
    return entry;
  }
}

export function verifyAuditChain(filePath) {
  if (!existsSync(filePath)) {
    return { chain_valid: true, entries: 0, tip_hash: "0".repeat(64) };
  }
  const raw = readFileSync(filePath, "utf8");
  if (raw.length === 0) {
    return { chain_valid: true, entries: 0, tip_hash: "0".repeat(64) };
  }
  const lines = raw.split(/\r?\n/).filter(Boolean);
  if (!raw.endsWith("\n")) {
    return { chain_valid: false, error: "MISSING_TRAILING_NEWLINE", line: lines.length };
  }
  let prevHash = "0".repeat(64);
  for (let i = 0; i < lines.length; i++) {
    let entry;
    try {
      entry = JSON.parse(lines[i]);
    } catch {
      return { chain_valid: false, error: "INVALID_JSON", line: i + 1 };
    }
    if (!hasValidEntryShape(entry)) {
      return { chain_valid: false, error: "INVALID_ENTRY_SHAPE", line: i + 1 };
    }
    const expectedSeq = i + 1;
    if (entry.seq !== expectedSeq) {
      return { chain_valid: false, error: "SEQ_GAP", expectedSeq, actualSeq: entry.seq };
    }
    if (entry.prev_hash !== prevHash) {
      return { chain_valid: false, error: "PREV_HASH_MISMATCH", seq: entry.seq };
    }
    const expectedHash = sha256(canonicalEntryPayload(entry));
    if (entry.entry_hash !== expectedHash) {
      return { chain_valid: false, error: "HASH_MISMATCH", seq: entry.seq };
    }
    prevHash = entry.entry_hash;
  }
  return { chain_valid: true, entries: lines.length, tip_hash: prevHash };
}
