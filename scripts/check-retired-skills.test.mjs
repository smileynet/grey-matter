import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { discoverActiveSkills, validateLedger } from "./check-retired-skills.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");

test("repo retired-skills.json is valid and does not retire active skills like handoff", () => {
  const ledger = JSON.parse(readFileSync(join(REPO, "retired-skills.json"), "utf8"));
  const active = discoverActiveSkills(join(REPO, "skills"));
  assert.ok(active.has("handoff"), "handoff must remain active");
  assert.ok(active.has("coordinate-delivery"), "coordinate-delivery must remain active");
  assert.equal(Object.hasOwn(ledger, "handoff"), false);
  assert.equal(ledger.orchestrate, "coordinate-delivery");
  assert.deepEqual(validateLedger(ledger, active), []);
});

test("catches cycle, dangling target, active collision, and invalid entries", () => {
  const active = new Set(["diagnosing-bugs", "tdd", "handoff"]);
  const bad = {
    "old-a": "old-b",
    "old-b": "old-a",
    "old-self": "old-self",
    "old-ghost": "does-not-exist",
    "diagnosing-bugs": "tdd",
    "handoff": null,
    "BAD_SLUG": null,
  };
  const errors = validateLedger(bad, active);
  assert.ok(errors.some((e) => e.includes("cycle") && e.includes("old-a")));
  assert.ok(errors.some((e) => e.includes("cycle") && e.includes("old-b")));
  assert.ok(errors.some((e) => e.includes("cycle") && e.includes("old-self")));
  assert.ok(errors.some((e) => e.includes("dangling target") && e.includes("old-ghost")));
  assert.ok(errors.some((e) => e.includes("collision") && e.includes("diagnosing-bugs")));
  assert.ok(errors.some((e) => e.includes("collision") && e.includes("handoff")));
  assert.ok(errors.some((e) => e.includes("invalid retired slug") && e.includes("BAD_SLUG")));
});

test("accepts null retirement targets for deleted non-renamed skills", () => {
  const active = new Set(["tdd"]);
  assert.deepEqual(validateLedger({ "removed-legacy": null }, active), []);
});
