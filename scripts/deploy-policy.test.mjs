import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {machineBinding} from "./deploy.mjs";
import {removeTree} from "./test-fixtures.mjs";

const here=dirname(fileURLToPath(import.meta.url));
const personal=JSON.stringify({classification:"personal",binding:machineBinding()});

function fixture(t, policy, gemini) {
  const home=mkdtempSync(join(tmpdir(),"host-fixture-"));
  t.after(()=>removeTree(home));
  const put=(rel,text)=>{
    const file=join(home,rel);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,text);
  };
  if(policy) put(".config/grey-matter/antigravity.json",policy);
  if(gemini) mkdirSync(join(home,".gemini"));
  mkdirSync(join(home,".kiro"));
  put("pack/.claude-plugin/plugin.json",'{"name":"sample","version":"1.0.0"}');
  put("pack/skills/example/SKILL.md","---\nname: example\ndescription: fixture\n---\nTest");
  // Observe the process boundary on Windows too, where a fake shell script
  // on PATH would not intercept execFileSync.
  put("fake.cjs",`
    const cp=require("node:child_process"), fs=require("node:fs");
    for(const key of ["spawnSync","execFileSync","spawn","execFile"]) {
      const original=cp[key];
      cp[key]=function(bin,args,...rest) {
        if(!/(^|[\\\\/])agy(-alt)?(\\.exe)?$/i.test(bin)) return original(bin,args,...rest);
        fs.appendFileSync(process.env.CALLS,args.join(" ")+"\\n");
        if(key==="spawnSync") return {status:0,stdout:"fake",stderr:""};
        throw Error("simulated tool denial");
      };
    }
    require("node:module").syncBuiltinESMExports();
  `);
  const env={...process.env,HOME:home,USERPROFILE:home,CALLS:join(home,"calls"),PATH:dirname(process.execPath),
    NODE_OPTIONS:"--require "+JSON.stringify(join(home,"fake.cjs").replaceAll("\\\\","/"))};
  for(const k of ["CODEX_HOME","CLAUDE_CONFIG_DIR","KIROCREW_HOME","ZCODE_HOME","KIMI_CODE_HOME","DSH_HOME","QWEN_HOME"]) delete env[k];
  const run=(...args)=>{
    const p=spawnSync(process.execPath,args,{cwd:here,env,encoding:"utf8",timeout:30000});
    assert.ifError(p.error);
    return {status:p.status,text:p.stdout+p.stderr};
  };
  const deploy=(...args)=>run("deploy.mjs",...args,"--pack",join(home,"pack"));
  return {home,put,run,deploy,calls:env.CALLS};
}

for(const [name,policy] of Object.entries({
  unknown:null,work:'{"classification":"work"}', conflict:personal, malformed:"{",
  unbound:'{"classification":"personal"}', copied:JSON.stringify({classification:"personal",binding:"a".repeat(64)})
})) {
  test("no Antigravity activation on "+name, t=>{
    for(const gemini of [false,true]){
      const f=fixture(t,policy,gemini);
      if(name==="conflict") f.put(".config/grey-matter/antigravity.work","");
      const root=join(f.home,".gemini/config/plugins/sample");
      const normal=f.deploy("--force");
      assert.equal(normal.status,0,normal.text);
      assert.match(normal.text,/Antigravity skipped:/);
      assert(existsSync(join(f.home,".kiro/skills/example/SKILL.md")));
      for(const args of [["agy","install"],["agy","install","--force"],["--root",root,"--force"],["agy","build","--out",root]]){
        const r=f.deploy(...args);
        assert.notEqual(r.status,0);
        assert.match(r.text,/Antigravity .*blocked:/);
      }
      const native=f.run("--input-type=module","-e",
        'import {nativeBinary,isolatedEnvironment} from "./release-native.mjs"; isolatedEnvironment("disposable"); nativeBinary("agy",{agy:"agy-alt"});');
      assert.notEqual(native.status,0);
      assert.match(native.text,/native evidence blocked/);
      assert(!existsSync(root));
      assert(!existsSync(f.calls));
    }
  });
}
test("personal preflight honors native denial and a work marker revokes it",t=>{
  const f=fixture(t,personal,true);
  const denied=f.deploy();
  assert.notEqual(denied.status,0);
  assert.match(denied.text,/simulated tool denial/);
  const calls=readFileSync(f.calls,"utf8");
  assert.match(calls,/^--version\nplugin validate /);
  assert(!existsSync(join(f.home,".kiro/skills/example")));
  f.put(".config/grey-matter/antigravity.work","");
  assert.equal(f.deploy().status,0);
  assert.equal(readFileSync(f.calls,"utf8"),calls);
});

test("work policy reaches wrappers, portfolio sync, discovery and historical probes",t=>{
  const f=fixture(t,'{"classification":"work"}',true);
  const pack=join(f.home,"pack");
  f.put("portfolio.json",JSON.stringify({packs:[{name:"sample",path:pack}]}));
  const portfolio=f.run("deploy.mjs","--pack",pack,"--portfolio",join(f.home,"portfolio.json"));
  assert.equal(portfolio.status,0,portfolio.text);
  assert.match(portfolio.text,/Antigravity skipped: work machine/);
  for(const args of [
    ["build-agy-plugin.mjs","install","--pack",pack,"--force"],
    ["probe-invocation-policy.mjs","agy"],
    ["spike-model-tier-implementation-t167.mjs","--provider","agy"],
  ]) {
    const r=f.run(...args);
    assert.notEqual(r.status,0,r.text);
    assert.match(r.text,/work machine/);
  }
  const discovery=f.run("../skills/meta/harness-changelog/scripts/harness-versions.mjs",
    "--only","agy,antigravity-app,antigravity-ide","--json");
  assert.equal(discovery.status,0,discovery.text);
  const {results}=JSON.parse(discovery.text);
  assert.equal(results.length,3);
  assert(results.every(r=>r.status==="skipped" && r.detail.includes("work machine")));
  assert(!existsSync(f.calls));
});
