// gitref-benchmark.mjs — clean-room reference implementation for GS-61:
//   1. Model-free Git-ref bug-repro benchmark verifier (detached temp worktree; rejects weak graders).
//   2. Compare runner isolating timeouts & exec errors from scoredPassRate.
//   3. Trace-burst grouper with opt-in args and repeated-error loop detection.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const EXEC_ERROR_RE = /\b(?:SyntaxError|ReferenceError|TypeError|ModuleNotFoundError|Cannot find module)\b/;

function extractErrorLine(stderr) {
  const lines = String(stderr ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  // On Windows, Node ESM SyntaxError puts the file:/// URL on line 0; match the actual error line.
  return lines.find((l) => EXEC_ERROR_RE.test(l)) ?? lines[0] ?? "";
}

function runCommandInRef({ repo, ref, command, args = [], timeoutMs = 2000 }) {
  const dir = mkdtempSync(join(tmpdir(), "gm-bench-wt-"));
  const add = spawnSync("git", ["worktree", "add", "--detach", "--quiet", dir, ref], {
    cwd: repo,
    encoding: "utf8",
  });
  if (add.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    return { outcome: "exec_error", exitCode: add.status, error: (add.stderr || "worktree add failed").trim() };
  }
  try {
    const start = performance.now();
    const res = spawnSync(command, args, {
      cwd: dir,
      encoding: "utf8",
      timeout: timeoutMs,
      killSignal: "SIGKILL",
      windowsHide: true,
    });
    const elapsedMs = Number((performance.now() - start).toFixed(2));
    if (res.error?.code === "ETIMEDOUT") {
      return { outcome: "timeout", exitCode: null, elapsedMs, stdout: (res.stdout || "").trim(), stderr: (res.stderr || "").trim() };
    }
    if (res.error) {
      return { outcome: "exec_error", exitCode: null, elapsedMs, error: res.error.message };
    }
    if (res.status !== 0 && EXEC_ERROR_RE.test(res.stderr || "")) {
      return {
        outcome: "exec_error",
        exitCode: res.status,
        elapsedMs,
        stdout: (res.stdout || "").trim(),
        stderr: extractErrorLine(res.stderr),
      };
    }
    return {
      outcome: res.status === 0 ? "pass" : "fail",
      exitCode: res.status,
      elapsedMs,
      stdout: (res.stdout || "").trim(),
      stderr: (res.stderr || "").trim(),
    };
  } finally {
    spawnSync("git", ["worktree", "remove", "--force", dir], { cwd: repo, stdio: "ignore" });
    rmSync(dir, { recursive: true, force: true });
  }
}

export function verifyBenchmarkCase({ repo, bugRef, fixRef, command, args = [], timeoutMs = 2000 }) {
  const onBug = runCommandInRef({ repo, ref: bugRef, command, args, timeoutMs });
  if (onBug.outcome === "pass") {
    return { verified: false, reason: "INVALID_GRADER_PASSES_ON_BUG", onBug, llmCalls: 0 };
  }
  if (onBug.outcome !== "fail") {
    return { verified: false, reason: `BUG_REF_${onBug.outcome.toUpperCase()}`, onBug, llmCalls: 0 };
  }
  const onFix = runCommandInRef({ repo, ref: fixRef, command, args, timeoutMs });
  if (onFix.outcome !== "pass") {
    return { verified: false, reason: `FIX_REF_${onFix.outcome.toUpperCase()}`, onBug, onFix, llmCalls: 0 };
  }
  return { verified: true, onBug, onFix, llmCalls: 0 };
}

export function compareBenchmarkRefs({ repo, refs, command, args = [], timeoutMs = 2000 }) {
  const results = refs.map((ref) => ({
    ref,
    ...runCommandInRef({ repo, ref, command, args, timeoutMs }),
  }));
  const passed = results.filter((r) => r.outcome === "pass").length;
  const failed = results.filter((r) => r.outcome === "fail").length;
  const timeouts = results.filter((r) => r.outcome === "timeout").length;
  const execErrors = results.filter((r) => r.outcome === "exec_error").length;
  const scoredRuns = passed + failed;
  return {
    totalRuns: results.length,
    scoredRuns,
    passed,
    failed,
    timeouts,
    execErrors,
    scoredPassRate: scoredRuns > 0 ? passed / scoredRuns : null,
    results,
  };
}

export function groupTraceBursts(events, { gapSec = 30, includeArgs = false, loopThreshold = 3 } = {}) {
  const bursts = [];
  const sigCounts = new Map();
  let current = null;

  for (const ev of events) {
    const t = typeof ev.ts === "number" ? ev.ts : Date.parse(ev.ts) / 1000;
    const item = {
      tool: ev.tool,
      error: ev.error ?? null,
      ts: t,
      ...(includeArgs && ev.args !== undefined ? { args: ev.args } : {}),
    };
    if (!current || t - current.endTs > gapSec) {
      current = { startTs: t, endTs: t, events: [item] };
      bursts.push(current);
    } else {
      current.endTs = t;
      current.events.push(item);
    }
    if (ev.error) {
      const sig = `${ev.tool}:${ev.error}`;
      sigCounts.set(sig, (sigCounts.get(sig) ?? 0) + 1);
    }
  }

  const detectedLoops = [...sigCounts.entries()]
    .filter(([, count]) => count >= loopThreshold)
    .map(([sig, count]) => ({ sig, count }));

  return {
    count: bursts.length,
    argsIncludedByDefault: Boolean(includeArgs),
    detectedLoops,
    bursts,
  };
}
