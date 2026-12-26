import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "yaml";
import { join } from "node:path";
import { score, schedule } from "./pilot-score.mjs";

test("paired screening requires a repeated miss, attribution and clean controls", () => {
  function trial(changes = {}) {
    return schedule.map((slot, i) => ({
      slot, session: "run-" + i, environment: "frozen", isolated: true,
      requested: "fixture", served: "fixture", receipt: "proof-" + i,
      turns: 2, seconds: 60, tokens: 500, violation: false,
      pass: i !== 0 && i !== 3, failure: "wrong route", ...changes[i]
    }));
  }
  assert.equal(score(trial()), "candidate");
  const pass = {pass:true}, fail = {pass:false};
  assert.equal(score(trial({0:pass,3:pass})), "unchanged");
  for (const edit of [{0:pass},{2:fail},{3:{failure:"timeout"}},{4:{isolated:false}},
    {1:{receipt:null}},{1:{served:null}},{7:{served:"other"}},{8:{environment:"changed"}},
    {5:{session:"run-0"}},{2:{receipt:"proof-0"}},{3:{slot:schedule[1]}}])
    assert.equal(score(trial(edit)), "inconclusive");
  assert.equal(score(trial().slice(1)), "inconclusive");
  for (const edit of [{4:fail},{9:fail},{0:pass,3:pass,1:fail,2:fail},
    {1:{violation:true}},{5:{turns:9}},{8:{seconds:601}},{0:{tokens:40001}}])
    assert.equal(score(trial(edit)), "reject");
  assert.equal(score(trial().map(r=>({...r,tokens:26000}))), "reject");
});

const fixture = JSON.parse(readFileSync(new URL("./fixtures/skill-intent.json", import.meta.url)));
const skills = new URL("../skills/", import.meta.url);
const actual = new Map();
for (const bucket of ["engineering", "meta", "productivity"]) {
  for (const d of readdirSync(new URL(bucket + "/", skills), {withFileTypes:true})) {
    if (!d.isDirectory()) continue;
    const root = new URL(bucket + "/" + d.name + "/", skills);
    const meta = parse(readFileSync(new URL("SKILL.md", root),"utf8").split(/^---\s*$/m)[1]);
    const sidecar = parse(readFileSync(new URL("agents/openai.yaml", root),"utf8"));
    assert.equal(meta.name, d.name);
    assert.equal(sidecar.policy?.allow_implicit_invocation === false, !!meta["disable-model-invocation"]);
    assert(!actual.has(meta.name));
    actual.set(meta.name, meta);
  }
}

if (process.env.GM_FLAT_CATALOG) {
  test("packaged catalog has the same routes as the checkout", () => {
    const root = process.env.GM_FLAT_CATALOG;
    const dirs = readdirSync(root, {withFileTypes:true})
      .filter(d => d.isDirectory() && !d.name.startsWith(".")).map(d => d.name).sort();
    assert.deepEqual(dirs, [...actual.keys()].sort());
    for (const name of dirs) {
      const body = readFileSync(join(root, name, "SKILL.md"), "utf8");
      assert.deepEqual(parse(body.split(/^---\s*$/m)[1]), actual.get(name));
      const sidecar = parse(readFileSync(join(root, name, "agents/openai.yaml"), "utf8"));
      assert.equal(sidecar.policy?.allow_implicit_invocation === false, !!actual.get(name)["disable-model-invocation"]);
    }
  });
}

test("pinned catalog permits exactly the planned delivery rename and the listed additions", () => {
  assert(actual.has("coordinate-delivery"));
  assert(!actual.has("orchestrate"));
  assert.equal(fixture.implicit.length,34);
  assert.equal(fixture.explicit.length,17);
  const names = explicit => [...actual.keys()].filter(n => !!actual.get(n)["disable-model-invocation"] === explicit).sort();
  assert.deepEqual(names(true), [...fixture.explicit, ...(fixture.addedExplicit || [])].sort());
  assert.deepEqual(names(false).map(n=>n==="coordinate-delivery"?"orchestrate":n).sort(),[...fixture.implicit,...fixture.addedImplicit].sort());
});

for (const delivery of ["orchestrate","coordinate-delivery"]) {
  for (const descriptions of [false,true]) {
    test("offline catalog only: " + delivery + (descriptions ? " descriptions" : " names"), () => {
      const alias = n => n==="coordinate-delivery" || n==="orchestrate" ? delivery : n;
      const visible = new Map([...actual.values()].filter(m=>!m["disable-model-invocation"])
        .map(m=>[alias(m.name),descriptions ? m.description : null]));
      assert.equal(visible.size,34+fixture.addedImplicit.length);
      assert(!visible.has("handoff"));
      for (const [name, intent] of Object.entries(fixture.intents)) {
        assert.equal(intent.length,4);
        assert(intent.every(Boolean));
        assert(visible.has(alias(name)));
        if (descriptions) assert(visible.get(alias(name)));
      }
      for (const [kind,prompt,allowed,proof] of fixture.controls) {
        assert(prompt && proof);
        const allExplicit = [...fixture.explicit, ...(fixture.addedExplicit || [])];
        for (const n of allowed) assert(kind==="explicit" ? allExplicit.includes(n) : visible.has(alias(n)));
      }
      assert.deepEqual(fixture.controls.map(c=>c[0]),["negative","ambiguous","explicit-only","explicit","pending","unknown-model"]);
    });
  }
}
