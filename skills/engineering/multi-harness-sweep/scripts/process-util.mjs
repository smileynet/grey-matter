import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_ALLOW_ENV = [
  "SYSTEMROOT",
  "COMSPEC",
  "WINDIR",
  "TEMP",
  "TMP",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "HOMEDRIVE",
  "HOMEPATH",
  "PATHEXT",
  "PATH",
  "NUMBER_OF_PROCESSORS",
  "PROCESSOR_ARCHITECTURE",
  "OS",
  "USERDOMAIN",
  "USERNAME",
  "PROGRAMDATA",
  "PROGRAMFILES",
  "PROGRAMFILES(X86)",
  "COMMONPROGRAMFILES",
  "HOME",
];

/**
 * Build a minimal case-insensitive Windows env allowlist without leaking
 * unrelated vendor API keys or session tokens across harnesses.
 */
export function buildScrubbedEnv(extraAllowKeys = [], overrides = {}) {
  const allow = new Set([...DEFAULT_ALLOW_ENV, ...extraAllowKeys].map((k) => k.toUpperCase()));
  const out = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue;
    if (allow.has(k.toUpperCase())) {
      out[k] = v;
    }
  }
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined || v === null) {
      delete out[k];
    } else {
      out[k] = String(v);
    }
  }
  return out;
}

/**
 * Terminate a process tree on Windows via taskkill /T /F.
 * Never uses shell: true.
 */
export function killProcessTree(pid) {
  if (!pid || !Number.isInteger(pid) || pid <= 0) {
    return { attempted: false, terminatedConfirmed: false, error: "invalid_pid" };
  }
  if (process.platform === "win32") {
    const res = spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      shell: false,
      windowsHide: true,
      encoding: "utf8",
      timeout: 15_000,
    });
    const aliveAfter = isPidAlive(pid);
    return {
      attempted: true,
      exitCode: res.status,
      terminatedConfirmed: !aliveAfter,
      stdout: (res.stdout || "").trim(),
      stderr: (res.stderr || "").trim(),
    };
  }
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // already exited
    }
  }
  return { attempted: true, terminatedConfirmed: !isPidAlive(pid) };
}

export function isPidAlive(pid) {
  if (!pid || !Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err?.code === "EPERM";
  }
}

const activePids = new Set();

const SECRET_PATTERNS = [
  { re: /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, rep: "Bearer [REDACTED]" },
  { re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}/g, rep: "[REDACTED]" },
  { re: /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g, rep: "[REDACTED]" },
  { re: /(Authorization\s*:\s*)[^\r\n]+/gi, rep: "$1[REDACTED]" },
  {
    re: /((?:api[_-]?key|apiKey|oauth[_-]?token|oauthToken|access[_-]?token|accessToken|refresh[_-]?token|refreshToken|client[_-]?secret|clientSecret)["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi,
    rep: "$1[REDACTED]",
  },
];

/**
 * Redact common credential/token patterns before persisting diagnostics.
 */
export function redactSecrets(text) {
  if (typeof text !== "string" || text.length === 0) return "";
  let out = text;
  for (const { re, rep } of SECRET_PATTERNS) {
    out = out.replace(re, rep);
  }
  return out;
}

/**
 * Write a log file bounded to maxBytes (keeping 60% head + 40% tail when
 * truncated) with optional secret redaction.
 */
export function writeBoundedLog(filePath, rawText, maxBytes, { redact = false } = {}) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const text = redact ? redactSecrets(String(rawText || "")) : String(rawText || "");
  const buf = Buffer.from(text, "utf8");
  if (!maxBytes || maxBytes <= 0 || buf.length <= maxBytes) {
    fs.writeFileSync(filePath, buf);
    return { bytesWritten: buf.length, truncated: false };
  }
  const headBudget = Math.floor(maxBytes * 0.6);
  const tailBudget = Math.max(0, maxBytes - headBudget - 64);
  const omitted = buf.length - headBudget - tailBudget;
  const marker = Buffer.from(`\n... [TRUNCATED ${omitted} bytes] ...\n`, "utf8");
  const outBuf = Buffer.concat([
    buf.subarray(0, headBudget),
    marker,
    tailBudget > 0 ? buf.subarray(buf.length - tailBudget) : Buffer.alloc(0),
  ]);
  fs.writeFileSync(filePath, outBuf);
  return { bytesWritten: outBuf.length, truncated: true };
}

/**
 * Kill every currently active child process tree spawned via spawnSafe.
 */
export function killAllActiveChildren() {
  let killed = 0;
  for (const pid of [...activePids]) {
    killProcessTree(pid);
    activePids.delete(pid);
    killed++;
  }
  return killed;
}

/**
 * Spawn an executable directly (no shell), feed UTF-8 stdin with explicit EOF,
 * cap stdout/stderr buffers, and kill the entire Windows process tree on timeout.
 */
export function spawnSafe(exe, args = [], opts = {}) {
  const {
    cwd = process.cwd(),
    env = buildScrubbedEnv(),
    stdinText = undefined,
    timeoutMs = 90_000,
    maxStdoutBytes = 10 * 1024 * 1024,
    maxStderrBytes = 2 * 1024 * 1024,
    captureRawStdout = false,
    onOutput = null,
  } = opts;

  return new Promise((resolve) => {
    const startMs = Date.now();
    let timedOut = false;
    let killResult = null;
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    const stdoutChunks = [];
    const stderrChunks = [];
    let spawnError = null;
    let settled = false;
    let timer = null;

    let child;
    try {
      child = spawn(exe, args, {
        cwd,
        env,
        shell: false,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
      });
    } catch (err) {
      resolve({
        pid: null,
        exitCode: null,
        signal: null,
        timedOut: false,
        terminatedConfirmed: true,
        spawnError: err?.message || String(err),
        durationMs: Date.now() - startMs,
        stdout: captureRawStdout ? Buffer.alloc(0) : "",
        stderr: "",
        stdoutTruncated: false,
        stderrTruncated: false,
        killResult: null,
      });
      return;
    }

    if (child.pid) activePids.add(child.pid);

    const finish = (exitCode, signal) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (child.pid) activePids.delete(child.pid);
      const outBuf = Buffer.concat(stdoutChunks);
      const errBuf = Buffer.concat(stderrChunks);
      resolve({
        pid: child.pid ?? null,
        exitCode,
        signal,
        timedOut,
        terminatedConfirmed: timedOut ? Boolean(killResult?.terminatedConfirmed) : true,
        spawnError,
        durationMs: Date.now() - startMs,
        stdout: captureRawStdout ? outBuf : outBuf.toString("utf8"),
        stderr: errBuf.toString("utf8"),
        stdoutTruncated,
        stderrTruncated,
        killResult,
      });
    };

    child.on("error", (err) => {
      spawnError = err?.message || String(err);
      if (!child.pid) finish(null, null);
    });

    child.stdin.on("error", () => {
      // Ignore EPIPE when child exits before reading all stdin.
    });

    child.stdout.on("data", (chunk) => {
      if (typeof onOutput === "function") {
        try { onOutput("stdout", chunk.length); } catch { /* ignore */ }
      }
      if (stdoutBytes >= maxStdoutBytes) {
        stdoutTruncated = true;
        return;
      }
      const remaining = maxStdoutBytes - stdoutBytes;
      if (chunk.length > remaining) {
        stdoutChunks.push(chunk.subarray(0, remaining));
        stdoutBytes += remaining;
        stdoutTruncated = true;
      } else {
        stdoutChunks.push(chunk);
        stdoutBytes += chunk.length;
      }
    });

    child.stderr.on("data", (chunk) => {
      if (typeof onOutput === "function") {
        try { onOutput("stderr", chunk.length); } catch { /* ignore */ }
      }
      if (stderrBytes >= maxStderrBytes) {
        stderrTruncated = true;
        return;
      }
      const remaining = maxStderrBytes - stderrBytes;
      if (chunk.length > remaining) {
        stderrChunks.push(chunk.subarray(0, remaining));
        stderrBytes += remaining;
        stderrTruncated = true;
      } else {
        stderrChunks.push(chunk);
        stderrBytes += chunk.length;
      }
    });

    child.on("close", (code, signal) => {
      finish(code, signal);
    });

    if (timeoutMs > 0) {
      timer = setTimeout(() => {
        timedOut = true;
        killResult = killProcessTree(child.pid);
        try {
          child.stdin.destroy();
        } catch {
          // ignore
        }
        try {
          child.stdout.destroy();
        } catch {
          // ignore
        }
        try {
          child.stderr.destroy();
        } catch {
          // ignore
        }
        // Fallback settle if Windows handle lingers after stream destroy.
        setTimeout(() => finish(null, "TIMEOUT"), 1500).unref();
      }, timeoutMs);
    }

    if (stdinText !== undefined && stdinText !== null) {
      child.stdin.write(stdinText, "utf8");
    }
    child.stdin.end();
  });
}

function sleepSync(ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // tiny bounded backoff for Windows rename/rm retries
  }
}

/**
 * Write JSON atomically in the destination directory with bounded Windows
 * Defender/indexer lock retries.
 */
export function atomicWriteJson(filePath, obj) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  const data = JSON.stringify(obj, null, 2) + "\n";
  fs.writeFileSync(tmpPath, data, "utf8");

  let lastErr = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.renameSync(tmpPath, filePath);
      return;
    } catch (err) {
      lastErr = err;
      if (err?.code === "EPERM" || err?.code === "EACCES" || err?.code === "EBUSY") {
        sleepSync(40 * (attempt + 1));
        continue;
      }
      break;
    }
  }
  try {
    fs.rmSync(tmpPath, { force: true });
  } catch {
    // ignore
  }
  throw lastErr;
}

/**
 * Remove a temporary directory with bounded retries for transient Windows locks.
 */
export function rmDirRetry(dirPath, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      return true;
    } catch (err) {
      if (i === attempts - 1) return false;
      if (err?.code === "EPERM" || err?.code === "EACCES" || err?.code === "EBUSY") {
        sleepSync(60 * (i + 1));
        continue;
      }
      return false;
    }
  }
  return false;
}

/**
 * Resolve a binary path using where.exe on Windows (shell: false).
 */
export function resolveWhere(name) {
  const res = spawnSync("where.exe", [name], {
    shell: false,
    windowsHide: true,
    encoding: "utf8",
    timeout: 5_000,
  });
  if (res.status !== 0) return [];
  return (res.stdout || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * Resolve a tool managed by mise without touching .cmd batch shims.
 */
export function resolveMiseWhich(name) {
  const res = spawnSync("mise", ["which", name], {
    shell: false,
    windowsHide: true,
    encoding: "utf8",
    timeout: 10_000,
  });
  if (res.status !== 0) return null;
  const p = (res.stdout || "").split(/\r?\n/).map((l) => l.trim()).find(Boolean);
  return p || null;
}
