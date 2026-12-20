import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const marker = "CODEX_WINDOWS_REGISTERED_CORE";

// A standalone CLI has no desktop provisioning service. Never edit the parent.
export function standaloneEnv(host, env = process.env, platform = process.platform) {
  if (host !== "codex" || platform !== "win32") return env;
  const child = { ...env };
  for (const key of Object.keys(child)) {
    if (key.toUpperCase() === marker) delete child[key];
  }
  return child;
}

const control = `
const fs = require("node:fs");
if (!fs.readFileSync("SKILL.md", "utf8").includes("name: harness-changelog")) process.exit(2);
try {
  fs.writeFileSync("write-control", "changed");
  process.exit(3);
} catch (error) {
  if (!["EACCES", "EPERM"].includes(error.code)) throw error;
}
console.log("read-ok write-denied");
`;

export function checkSandbox(env = process.env, platform = process.platform, run = spawnSync) {
  if (platform !== "win32" || !Object.keys(env).some(k => k.toUpperCase() === marker && env[k] === "1")) {
    return "needs-windows-desktop";
  }
  const cwd = mkdtempSync(join(tmpdir(), "gm-codex-read-"));
  try {
    copyFileSync(new URL("../SKILL.md", import.meta.url), join(cwd, "SKILL.md"));
    const file = join(cwd, "write-control");
    writeFileSync(file, "original");
    const probe = childEnv => {
      const result = run("codex.exe", ["sandbox", "-P", ":read-only", "--", process.execPath, "-e", control],
        { cwd, env: childEnv, encoding: "utf8", timeout: 30000, windowsHide: true });
      if (!existsSync(file) || readFileSync(file, "utf8") !== "original") return "write-escaped";
      if (result.error || result.signal) return "unavailable";
      if (result.status === 0 && result.stdout.trim() === "read-ok write-denied") return "passed";
      if (result.status !== 0 && result.stderr.includes("app runtime provisioning service is unavailable")) return "no-service";
      return "unverified";
    };
    const adapted = probe(standaloneEnv("codex", env, platform));
    if (adapted !== "passed") return adapted;
    const inherited = probe(env);
    if (inherited === "passed") return "review-removal";
    return inherited === "no-service" ? "confirmed" : inherited;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === "check" && args.length === 1) {
    const status = checkSandbox();
    console.log(status);
    process.exitCode = status === "confirmed" ? 0 : 1;
  } else if (["exec", "review"].includes(args[0])) {
    const result = spawnSync(process.platform === "win32" ? "codex.exe" : "codex", args,
      { env: standaloneEnv("codex"), stdio: "inherit", windowsHide: true });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } else {
    console.error("Usage: node codex-standalone.mjs check | exec ... | review ...");
    process.exitCode = 2;
  }
}
