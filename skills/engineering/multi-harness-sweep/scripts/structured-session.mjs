/**
 * Zero-dependency structured multi-turn session transport for multi-harness-sweep v1.4.
 * Supports:
 * - qwen  : ACP stdio (--acp --safe-mode --approval-mode plan)
 * - agy   : ACP stdio (acp --stdio --sandbox, empty tempCwd + explicit gemini-* pin)
 * - codex : app-server --stdio (disposable CODEX_HOME copying auth.json only; no user hooks)
 * - claude: stream-json (--tools "" --permission-prompts none, 5s graceful EOF close)
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { buildScrubbedEnv, isPidAlive, killProcessTree, redactSecrets, rmDirRetry } from "./process-util.mjs";
import { detectVendorFamily } from "./verify.mjs";

const EOF_SHUTDOWN_GRACE_MS = 5000;

/**
 * Filter ACP session/update notifications strictly to agent_message_chunk
 * so reasoning traces (agent_thought_chunk) never leak into final output.
 */
export function extractAcpMessageText(messages, fromIdx = 0) {
  const parts = [];
  for (let i = fromIdx; i < (messages || []).length; i++) {
    const m = messages[i];
    if (m?.method !== "session/update") continue;
    const upd = m.params?.update;
    if (!upd || upd.sessionUpdate !== "agent_message_chunk") continue;
    const c = upd.content;
    if (typeof c === "string") parts.push(c);
    else if (c?.type === "text" && typeof c.text === "string") parts.push(c.text);
  }
  return parts.join("").trim();
}

/**
 * Always reject incoming ACP session/request_permission calls cleanly during
 * read-only verification / escalation sessions.
 */
export function buildAcpPermissionDenyReply(req) {
  const opts = Array.isArray(req?.params?.options) ? req.params.options : [];
  const rejectOpt = opts.find((o) =>
    /reject|deny|cancel/i.test(`${o?.kind || ""} ${o?.optionId || ""} ${o?.id || ""} ${o?.name || ""}`),
  );
  const optId = rejectOpt?.optionId ?? rejectOpt?.id ?? null;
  if (optId) {
    return { jsonrpc: "2.0", id: req.id, result: { outcome: { outcome: "selected", optionId: optId } } };
  }
  return { jsonrpc: "2.0", id: req.id, result: { outcome: { outcome: "cancelled" } } };
}

/**
 * Fail closed if a multi-vendor CLI (notably agy) is asked to serve a model
 * belonging to another vendor family already present in the review panel.
 */
export function assertDistinctVendorModel(harnessId, modelId, expectedVendorFamily = null) {
  if (!modelId) return;
  const resolved = detectVendorFamily(modelId);
  if (expectedVendorFamily && resolved !== "unknown" && resolved !== expectedVendorFamily) {
    throw new Error(
      `Refusing cross-family model routing: harness "${harnessId}" requested "${modelId}" (family=${resolved}, expected=${expectedVendorFamily}).`,
    );
  }
  if (harnessId === "agy" && resolved !== "google") {
    throw new Error(
      `Refusing non-Google model "${modelId}" on agy ACP session (family=${resolved}). Pin an explicit gemini-* model.`,
    );
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function parseJsonSafe(s) {
  try { return JSON.parse((s || "").trim()); } catch { return null; }
}

function createDisposableCodexHome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mhs-codex-home-"));
  const userCodexHome = process.env.CODEX_HOME || path.join(os.homedir(), ".codex");
  const authSrc = path.join(userCodexHome, "auth.json");
  if (fs.existsSync(authSrc)) {
    fs.copyFileSync(authSrc, path.join(dir, "auth.json"));
  }
  // Intentionally omit hooks.json and config.toml so user-global hooks never run.
  return dir;
}

function createJsonLineTransport({ exe, args, cwd, env, label, onIncomingRequest }) {
  const proc = spawn(exe, args, {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    stdio: ["pipe", "pipe", "pipe"],
  });
  const lines = [];
  const stderrChunks = [];
  let buf = "";
  let closed = false;
  let exitInfo = null;
  let nextId = 1;
  const waiters = [];

  const notify = () => {
    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i];
      if (w.pred()) {
        waiters.splice(i, 1);
        clearTimeout(w.timer);
        w.resolve();
      }
    }
  };

  const send = (obj) => {
    if (closed) throw new Error(`${label}: stdin closed`);
    proc.stdin.write(JSON.stringify(obj) + "\n", "utf8");
  };

  proc.stdout.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let nl;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const obj = parseJsonSafe(line);
      if (!obj) continue;
      lines.push(obj);
      if (typeof obj.method === "string" && obj.id !== undefined && onIncomingRequest) {
        const reply = onIncomingRequest(obj);
        if (reply !== undefined) {
          try { send(reply); } catch { /* ignore */ }
        }
      }
      notify();
    }
  });
  proc.stderr.on("data", (chunk) => {
    if (stderrChunks.join("").length < 8000) stderrChunks.push(chunk.toString("utf8"));
  });
  proc.on("close", (code, signal) => {
    closed = true;
    exitInfo = { code, signal };
    notify();
  });
  proc.on("error", (err) => {
    stderrChunks.push(`SPAWN_ERROR: ${err.message}`);
    closed = true;
    exitInfo = { code: -1, signal: null, spawnError: err.message };
    notify();
  });

  const waitFor = (pred, valueFn, timeoutMs = 90_000, desc = "condition") =>
    new Promise((resolve, reject) => {
      if (pred()) return resolve(valueFn());
      if (closed) {
        return reject(new Error(`${label}: exited early waiting for ${desc}: ${redactSecrets(stderrChunks.join("")).slice(0, 300)}`));
      }
      const entry = { pred: () => pred() || closed, timer: null, resolve: null };
      entry.timer = setTimeout(() => {
        const idx = waiters.indexOf(entry);
        if (idx !== -1) waiters.splice(idx, 1);
        reject(new Error(`${label}: timeout (${timeoutMs}ms) waiting for ${desc}`));
      }, timeoutMs);
      entry.resolve = () => {
        if (!pred() && closed) {
          return reject(new Error(`${label}: exited waiting for ${desc}: exit=${JSON.stringify(exitInfo)}`));
        }
        resolve(valueFn());
      };
      waiters.push(entry);
    });

  const call = (method, params, timeoutMs = 90_000) => {
    const id = nextId++;
    send({ jsonrpc: "2.0", id, method, params });
    return waitFor(
      () => lines.some((l) => l.id === id && l.method === undefined),
      () => lines.find((l) => l.id === id && l.method === undefined),
      timeoutMs,
      `${method} (id=${id})`,
    );
  };

  const close = async (graceMs = EOF_SHUTDOWN_GRACE_MS) => {
    const pid = proc.pid;
    try { proc.stdin.end(); } catch { /* ignore */ }
    const deadline = Date.now() + graceMs;
    while (!closed && Date.now() < deadline) await sleep(100);
    let forceKilled = false;
    if (!closed && pid && isPidAlive(pid)) {
      killProcessTree(pid);
      forceKilled = true;
      await sleep(300);
    }
    return { pid, exitInfo, forceKilled, aliveAfter: pid ? isPidAlive(pid) : false };
  };

  return { lines, send, call, waitFor, close };
}

/**
 * Open a hardened, read-only structured multi-turn session for independent
 * verification / escalation of contested findings.
 */
export async function openStructuredSession({ harnessId, exe, entryJs = null, model = null, expectedVendorFamily = null, timeoutMs = 90_000 }) {
  assertDistinctVendorModel(harnessId, model, expectedVendorFamily);

  // Always isolate structured sessions in an empty temp working directory.
  // Particularly required for agy ACP because --sandbox does not gate in-cwd writes.
  const tempCwd = fs.mkdtempSync(path.join(os.tmpdir(), `mhs-sess-${harnessId}-`));
  const disposables = [tempCwd];
  const meta = {
    harnessId,
    protocol: null,
    servedModel: null,
    permissionDenials: 0,
    tempCwdIsolated: true,
  };

  const cleanupDisposables = () => {
    for (const d of disposables) rmDirRetry(d);
  };

  if (harnessId === "qwen" || harnessId === "agy") {
    const isQwen = harnessId === "qwen";
    const spawnExe = exe;
    const spawnArgs = isQwen
      ? [entryJs, "--acp", "--safe-mode", "--approval-mode", "plan"]
      : ["acp", "--stdio", "--sandbox"];
    const env = isQwen
      ? buildScrubbedEnv(["QWEN_CODE_HOME", "DASHSCOPE_API_KEY", "OPENAI_API_KEY", "OPENAI_BASE_URL"], {
        NO_UPDATE_NOTIFIER: "1",
        QWEN_DISABLE_AUTO_UPDATE: "1",
      })
      : buildScrubbedEnv(["GEMINI_API_KEY", "GOOGLE_API_KEY"]);
    meta.protocol = "acp_stdio";

    const tr = createJsonLineTransport({
      exe: spawnExe,
      args: spawnArgs,
      cwd: tempCwd,
      env,
      label: `${harnessId}-acp`,
      onIncomingRequest: (req) => {
        if (req.method === "session/request_permission") {
          meta.permissionDenials++;
          return buildAcpPermissionDenyReply(req);
        }
        return { jsonrpc: "2.0", id: req.id, error: { code: -32601, message: `denied: ${req.method}` } };
      },
    });

    try {
      await tr.call("initialize", {
        protocolVersion: 1,
        clientCapabilities: {},
        clientInfo: { name: "multi-harness-sweep", version: "1.4.0" },
      }, Math.min(timeoutMs, 30_000));
      const sess = await tr.call("session/new", { cwd: tempCwd, mcpServers: [] }, Math.min(timeoutMs, 35_000));
      const sessionId = sess?.result?.sessionId;
      if (!sessionId) throw new Error(`${harnessId} session/new missing sessionId`);
      meta.servedModel = sess.result.models?.currentModelId ?? null;

      // Pin mode=plan on agy ACP and explicit model when requested.
      const cfgOpts = Array.isArray(sess.result.configOptions) ? sess.result.configOptions : [];
      if (!isQwen && cfgOpts.some((c) => c.id === "mode")) {
        await tr.call("session/set_config_option", { sessionId, configId: "mode", value: "plan" }, 15_000).catch(() => {});
      }
      if (model) {
        const modelOpt = cfgOpts.find((c) => c.category === "model" || c.id === "model");
        if (modelOpt) {
          const targetVal = isQwen
            ? (modelOpt.options || []).find((o) => o.value === model || o.name === model || o.value?.startsWith(`${model}(`))?.value || model
            : model;
          const sw = await tr.call("session/set_config_option", { sessionId, configId: modelOpt.id, value: targetVal }, 15_000);
          if (sw?.result) meta.servedModel = targetVal;
        }
      }

      return {
        getMeta: () => ({ ...meta }),
        async sendTurn(text, turnTimeoutMs = timeoutMs) {
          const fromIdx = tr.lines.length;
          const t0 = Date.now();
          const res = await tr.call("session/prompt", {
            sessionId,
            prompt: [{ type: "text", text }],
          }, turnTimeoutMs);
          if (res?.error) throw new Error(`${harnessId} session/prompt error: ${redactSecrets(JSON.stringify(res.error)).slice(0, 300)}`);
          return {
            text: extractAcpMessageText(tr.lines, fromIdx),
            stopReason: res?.result?.stopReason ?? null,
            durationMs: Date.now() - t0,
            usage: res?.result?.usage ?? null,
          };
        },
        cancel() {
          try { tr.send({ jsonrpc: "2.0", method: "session/cancel", params: { sessionId } }); } catch { /* ignore */ }
        },
        async close() {
          const info = await tr.close(EOF_SHUTDOWN_GRACE_MS);
          cleanupDisposables();
          return info;
        },
      };
    } catch (err) {
      await tr.close(1000);
      cleanupDisposables();
      throw err;
    }
  }

  if (harnessId === "codex") {
    const disposableCodexHome = createDisposableCodexHome();
    disposables.push(disposableCodexHome);
    meta.protocol = "codex_app_server_stdio";
    const env = buildScrubbedEnv(["OPENAI_API_KEY", "OPENAI_BASE_URL"], { CODEX_HOME: disposableCodexHome });
    const tr = createJsonLineTransport({
      exe,
      args: ["app-server", "--stdio"],
      cwd: tempCwd,
      env,
      label: "codex-app-server",
      onIncomingRequest: (req) => {
        meta.permissionDenials++;
        return { jsonrpc: "2.0", id: req.id, result: { decision: "decline" } };
      },
    });
    let threadId = null;
    let activeTurnId = null;
    try {
      await tr.call("initialize", {
        clientInfo: { name: "multi-harness-sweep", version: "1.4.0" },
        capabilities: { experimentalApi: true },
      }, Math.min(timeoutMs, 30_000));
      tr.send({ jsonrpc: "2.0", method: "initialized", params: {} });
      const threadParams = { cwd: tempCwd, sandbox: "read-only" };
      if (model) threadParams.model = model;
      const thr = await tr.call("thread/start", threadParams, Math.min(timeoutMs, 25_000));
      threadId = thr?.result?.thread?.id || thr?.result?.threadId || null;
      if (!threadId) throw new Error("codex thread/start missing threadId");
      meta.servedModel = thr?.result?.model ?? thr?.result?.thread?.model ?? null;

      return {
        getMeta: () => ({ ...meta }),
        async sendTurn(text, turnTimeoutMs = timeoutMs) {
          const fromIdx = tr.lines.length;
          const t0 = Date.now();
          const start = await tr.call("turn/start", {
            threadId,
            input: [{ type: "text", text }],
          }, 20_000);
          activeTurnId = start?.result?.turn?.id || start?.result?.turnId || null;
          const done = await tr.waitFor(
            () => tr.lines.slice(fromIdx).some((m) => m.method === "turn/completed"),
            () => tr.lines.slice(fromIdx).find((m) => m.method === "turn/completed"),
            turnTimeoutMs,
            "codex turn/completed",
          );
          const finals = tr.lines
            .slice(fromIdx)
            .filter((m) => m.method === "item/completed" && m.params?.item?.type === "agentMessage")
            .map((m) => m.params.item.text || "")
            .join("")
            .trim();
          activeTurnId = null;
          return {
            text: finals,
            stopReason: done?.params?.turn?.status ?? null,
            durationMs: Date.now() - t0,
            usage: null,
          };
        },
        cancel() {
          if (threadId && activeTurnId) {
            try {
              tr.call("turn/interrupt", { threadId, turnId: activeTurnId }, 5000).catch(() => {});
            } catch { /* ignore */ }
          }
        },
        async close() {
          const info = await tr.close(EOF_SHUTDOWN_GRACE_MS);
          cleanupDisposables();
          return info;
        },
      };
    } catch (err) {
      await tr.close(1000);
      cleanupDisposables();
      throw err;
    }
  }

  if (harnessId === "claude") {
    meta.protocol = "claude_stream_json";
    const env = buildScrubbedEnv(["ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR"]);
    const args = [
      "--print",
      "--verbose",
      "--input-format", "stream-json",
      "--output-format", "stream-json",
      "--tools", "",
      "--permission-prompts", "none",
      "--no-session-persistence",
      "--disable-slash-commands",
      "--strict-mcp-config",
    ];
    if (model) args.push("--model", model);
    const tr = createJsonLineTransport({ exe, args, cwd: tempCwd, env, label: "claude-stream-json" });
    return {
      getMeta: () => ({ ...meta }),
      async sendTurn(text, turnTimeoutMs = timeoutMs) {
        const fromIdx = tr.lines.length;
        const t0 = Date.now();
        tr.send({ type: "user", message: { role: "user", content: text } });
        const res = await tr.waitFor(
          () => tr.lines.slice(fromIdx).some((m) => m.type === "result"),
          () => tr.lines.slice(fromIdx).find((m) => m.type === "result"),
          turnTimeoutMs,
          "claude stream-json result",
        );
        if (!meta.servedModel) {
          meta.servedModel = tr.lines.find((m) => m.type === "system" && m.subtype === "init")?.model ?? null;
        }
        if (res?.is_error) throw new Error(`claude stream-json error: ${redactSecrets(String(res.result || "")).slice(0, 300)}`);
        return {
          text: String(res?.result || "").trim(),
          stopReason: "end_turn",
          durationMs: Date.now() - t0,
          estCostUsd: res?.total_cost_usd ?? null,
          usage: res?.usage ?? null,
        };
      },
      cancel() {
        tr.close(0).catch(() => {});
      },
      async close() {
        const info = await tr.close(EOF_SHUTDOWN_GRACE_MS);
        cleanupDisposables();
        return info;
      },
    };
  }

  cleanupDisposables();
  throw new Error(`Unsupported structured session harness: ${harnessId}`);
}
