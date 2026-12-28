import test from "node:test";
import assert from "node:assert/strict";
import { LoopBrakes, SchemaRetirer, SubagentLedger } from "./lib/loop-and-ledger.mjs";

test("LoopBrakes: genuine check-edit-check repair loop produces zero false positives", () => {
  const b = new LoopBrakes();
  const c1 = b.record("check", { path: "app.js" }, () => ({ ok: false, stateHash: "s1" }));
  const e1 = b.record("edit_file", { path: "app.js" }, () => ({ ok: true, stateHash: "s2" }));
  const c2 = b.record("check", { path: "app.js" }, () => ({ ok: true, stateHash: "s3" }));
  assert.equal(c1.withheld, false);
  assert.equal(e1.withheld, false);
  assert.equal(c2.withheld, false);
  assert.equal(c2.oscillationNudge, false);
  assert.equal(c2.escalateSummary, false);
});

test("LoopBrakes: edit old_string_miss grants one free read_file reread, then withholds duplicate", () => {
  const b = new LoopBrakes();
  const r1 = b.record("read_file", { path: "a.gd" }, () => ({ ok: true, text: "v1" }));
  const e1 = b.record("edit_file", { path: "a.gd" }, () => ({ ok: false, error: "old_string_miss" }));
  const r2 = b.record("read_file", { path: "a.gd" }, () => ({ ok: true, text: "v1" }));
  const r3 = b.record("read_file", { path: "a.gd" }, () => ({ ok: true, text: "v1" }));
  assert.equal(r1.status, "served");
  assert.equal(e1.status, "served");
  assert.equal(r2.status, "served_free_reread");
  assert.equal(r3.status, "withheld_duplicate");
});

test("LoopBrakes: A->B->A->B oscillation is caught even when r3/r4 are withheld (stateHash fix)", () => {
  const b = new LoopBrakes();
  const r1 = b.record("read_file", { path: "a.gd" }, () => ({ ok: true, stateHash: "ha" }));
  const r2 = b.record("read_file", { path: "b.gd" }, () => ({ ok: true, stateHash: "hb" }));
  const r3 = b.record("read_file", { path: "a.gd" }, () => ({ ok: true, stateHash: "ha" }));
  const r4 = b.record("read_file", { path: "b.gd" }, () => ({ ok: true, stateHash: "hb" }));
  assert.equal(r1.withheld, false);
  assert.equal(r2.withheld, false);
  assert.equal(r3.withheld, true);
  assert.equal(r3.stateHash, "ha");
  assert.equal(r4.withheld, true);
  assert.equal(r4.stateHash, "hb");
  assert.equal(r4.oscillationNudge, true);
  assert.equal(r4.escalateSummary, true);
});

test("SchemaRetirer: retires idle tools only on cache boundaries with one-way disclosure latch", () => {
  const sr = new SchemaRetirer({ idleTurns: 6 });
  sr.register("unused_mcp_tool", 0);
  sr.register("another_idle", 0);
  sr.advanceTurn(6);
  const warm = sr.onCacheBoundary("warm_turn");
  assert.deepEqual(warm.retired, []);
  assert.equal(warm.disclosedNow, false);

  const lapse = sr.onCacheBoundary("ttl_lapse");
  assert.deepEqual(lapse.retired.sort(), ["another_idle", "unused_mcp_tool"]);
  assert.equal(lapse.disclosedNow, true);

  sr.register("late_idle", 6);
  sr.advanceTurn(6);
  const compaction = sr.onCacheBoundary("compaction_commit");
  assert.deepEqual(compaction.retired, ["late_idle"]);
  assert.equal(compaction.disclosedNow, false);
});

test("SubagentLedger: catches lying worker claim and records broken mutation", () => {
  const ledger = new SubagentLedger();
  ledger.recordMutation("write_file", "loot.gd", { ok: true, broken: true });
  ledger.recordMutation("edit_file", "weapon.gd", { ok: false });
  const diff = ledger.diffClaims(["write_file loot.gd", "edit_file weapon.gd"]);
  assert.deepEqual(diff.ledger, ["write_file loot.gd (left BROKEN)"]);
  assert.deepEqual(diff.falseClaims, ["edit_file weapon.gd"]);
  assert.equal(diff.clean, false);
});
