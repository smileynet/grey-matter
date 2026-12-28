// loop-and-ledger.mjs — clean-room reference implementation for GS-72:
//   1. LoopBrakes: 3-tier duplicate/oscillation/streak brakes with withheld-stateHash preservation.
//   2. SchemaRetirer: cache-boundary idle-tool schema retirement (never mid-warm-cache).
//   3. SubagentLedger: tool-layer mutation truth vs self-reported worker claims.
import { createHash } from "node:crypto";

export const SCHEMA_RETIRE_IDLE_TURNS = 6;
export const CACHE_BOUNDARY_REASONS = new Set(["new_tool_attached", "ttl_lapse", "compaction_commit"]);
const DEFAULT_READ_TOOLS = new Set(["read_file", "search", "grep", "list_dir", "check", "stat"]);
const DEFAULT_MUTATING_TOOLS = new Set(["write_file", "edit_file", "delete_file", "patch_file", "move_file"]);

function canonicalJson(val) {
  if (val === null || typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(canonicalJson).join(",")}]`;
  const keys = Object.keys(val).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(val[k])}`).join(",")}}`;
}

function hashValue(val) {
  return createHash("sha256").update(canonicalJson(val)).digest("hex").slice(0, 16);
}

export class LoopBrakes {
  constructor({
    readTools = DEFAULT_READ_TOOLS,
    mutatingTools = DEFAULT_MUTATING_TOOLS,
    streakLimit = 3,
  } = {}) {
    this.readTools = readTools instanceof Set ? readTools : new Set(readTools);
    this.mutatingTools = mutatingTools instanceof Set ? mutatingTools : new Set(mutatingTools);
    this.streakLimit = streakLimit;
    this.cache = new Map(); // sig -> { result, stateHash }
    this.history = []; // [{ tool, sig, stateHash, withheld }]
    this.pendingFreeReread = new Set(); // file paths granted 1 free read_file after old_string_miss
    this.withheldStreak = 0;
  }

  _signature(tool, args) {
    return `${tool}:${canonicalJson(args ?? {})}`;
  }

  _extractPaths(args) {
    if (!args || typeof args !== "object") return [];
    const keys = ["path", "from", "to", "source", "destination", "src", "dst", "oldPath", "newPath", "old_path", "new_path"];
    const paths = [];
    for (const k of keys) {
      if (typeof args[k] === "string" && args[k]) paths.push(args[k]);
    }
    return paths;
  }

  _invalidateAllReads(paths = []) {
    // Clear the full read/check cache so aggregate queries (check({}), search, grep,
    // list_dir) and both endpoints of moves/renames cannot stay stale after a mutation.
    this.cache.clear();
    for (const p of paths) {
      this.pendingFreeReread.delete(p);
    }
  }

  record(tool, args, execute) {
    const sig = this._signature(tool, args);
    const isRead = this.readTools.has(tool);
    const isMutating = this.mutatingTools.has(tool);
    const filePath = typeof args?.path === "string" ? args.path : null;

    // Tier 1: Exact-duplicate withholding for read/check tools only.
    if (isRead && this.cache.has(sig)) {
      if (tool === "read_file" && filePath && this.pendingFreeReread.has(filePath)) {
        this.pendingFreeReread.delete(filePath);
        const result = execute();
        const stateHash = result?.stateHash ?? hashValue(result);
        if (result?.ok !== false) {
          this.cache.set(sig, { result, stateHash });
        } else {
          this.cache.delete(sig);
        }
        this.withheldStreak = 0;
        this.history.push({ tool, sig, stateHash, withheld: false });
        return {
          status: "served_free_reread",
          withheld: false,
          result,
          oscillationNudge: false,
          escalateSummary: false,
        };
      }

      // CRITICAL FIX (GS-72): resolve stateHash from the cached entry (never hash the
      // synthetic withheld stub string), so Tier 2 oscillation detection sees true repeat state.
      const cached = this.cache.get(sig);
      const stateHash = cached.stateHash ?? cached.result?.stateHash ?? hashValue(cached.result);
      this.withheldStreak++;
      this.history.push({ tool, sig, stateHash, withheld: true });
      const { oscillationNudge, escalateSummary } = this._evaluateTiers();
      return {
        status: "withheld_duplicate",
        withheld: true,
        result: { ok: true, stub: `[WITHHELD duplicate ${tool} call — unchanged state]` },
        stateHash,
        oscillationNudge,
        escalateSummary,
      };
    }

    // Execute real call (mutating calls are never withheld).
    const result = execute();
    const stateHash = result?.stateHash ?? hashValue(result);

    if (isMutating) {
      if (result?.error === "old_string_miss" && filePath) {
        this.pendingFreeReread.add(filePath);
      } else if (result?.ok !== false) {
        this._invalidateAllReads(this._extractPaths(args));
      }
      this.withheldStreak = 0;
    } else if (isRead) {
      // Never cache failed reads as successful state; allow retries on failure.
      if (result?.ok !== false) {
        this.cache.set(sig, { result, stateHash });
      }
      this.withheldStreak = 0;
    }

    this.history.push({ tool, sig, stateHash, withheld: false });
    const { oscillationNudge, escalateSummary } = this._evaluateTiers();
    return {
      status: "served",
      withheld: false,
      result,
      stateHash,
      oscillationNudge,
      escalateSummary,
    };
  }

  _evaluateTiers() {
    let oscillationNudge = false;
    const h = this.history;
    // Tier 2: 4-round A->B->A->B oscillation gated on no-progress evidence (same stateHash or withheld).
    if (h.length >= 4) {
      const [r1, r2, r3, r4] = h.slice(-4);
      const abab = r1.sig === r3.sig && r2.sig === r4.sig && r1.sig !== r2.sig;
      const r3Repeated = r3.withheld || r3.stateHash === r1.stateHash;
      const r4Repeated = r4.withheld || r4.stateHash === r2.stateHash;
      if (abab && r3Repeated && r4Repeated) oscillationNudge = true;
    }
    // Tier 3: Consecutive withheld streak or oscillation escalates to progress summary.
    const escalateSummary = oscillationNudge || this.withheldStreak >= this.streakLimit;
    return { oscillationNudge, escalateSummary };
  }
}

export class SchemaRetirer {
  constructor({ idleTurns = SCHEMA_RETIRE_IDLE_TURNS } = {}) {
    this.idleTurns = idleTurns;
    this.turn = 0;
    this.tools = new Map(); // name -> { lastUsedTurn, prunedAt }
    this.disclosed = false;
  }

  register(name, usedAtTurn = this.turn) {
    if (!this.tools.has(name)) {
      this.tools.set(name, { lastUsedTurn: usedAtTurn, prunedAt: null });
    }
  }

  markUsed(name) {
    const entry = this.tools.get(name);
    if (entry) entry.lastUsedTurn = this.turn;
    else this.tools.set(name, { lastUsedTurn: this.turn, prunedAt: null });
  }

  advanceTurn(delta = 1) {
    this.turn += delta;
  }

  onCacheBoundary(reason) {
    if (!CACHE_BOUNDARY_REASONS.has(reason)) {
      return { retired: [], disclosedNow: false, reason };
    }
    const retired = [];
    for (const [name, entry] of this.tools) {
      if (entry.prunedAt !== null) continue;
      if (this.turn - entry.lastUsedTurn >= this.idleTurns) {
        entry.prunedAt = this.turn;
        retired.push(name);
      }
    }
    let disclosedNow = false;
    if (retired.length > 0 && !this.disclosed) {
      this.disclosed = true;
      disclosedNow = true;
    }
    return { retired, disclosedNow, reason };
  }
}

export class SubagentLedger {
  constructor() {
    this.mutations = []; // [{ tool, path, broken }]
  }

  recordMutation(tool, path, { ok = true, broken = false } = {}) {
    if (!ok) return;
    this.mutations.push({ tool, path, broken: Boolean(broken) });
  }

  entries() {
    return this.mutations.map((m) => `${m.tool} ${m.path}${m.broken ? " (left BROKEN)" : ""}`);
  }

  diffClaims(claimed = []) {
    const actualKeys = new Set(this.mutations.map((m) => `${m.tool} ${m.path}`));
    const falseClaims = [];
    for (const claim of claimed) {
      const normalized = String(claim).trim();
      if (!actualKeys.has(normalized)) falseClaims.push(normalized);
    }
    return {
      ledger: this.entries(),
      falseClaims,
      clean: falseClaims.length === 0 && !this.mutations.some((m) => m.broken),
    };
  }
}
