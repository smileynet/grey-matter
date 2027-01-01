#!/usr/bin/env node
// Tests for serve-hub.mjs: multi-project discovery, sorting, strict allowlist security,
// zero-restart live updates, and method/traversal rejection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHubServer, evaluateTailscaleAuth, resolveProjectUrls } from "./serve-hub.mjs";

const SERVE_HUB = fileURLToPath(new URL("./serve-hub.mjs", import.meta.url));

function makeDashboard({ project, decisions = [], entries = [], tickets = [] }) {
  return `<!doctype html><html><body>
<script type="application/json" id="gm-config">${JSON.stringify({ project, decisions })}</script>
<script type="application/json" id="gm-entries">${JSON.stringify(entries)}</script>
<script type="application/json" id="gm-tickets">${JSON.stringify({ tickets })}</script>
</body></html>`;
}

async function withHub(setup, fn) {
  const root = mkdtempSync(join(tmpdir(), "gm-hub-"));
  const outside = mkdtempSync(join(tmpdir(), "gm-hub-outside-"));
  try {
    setup({ root, outside });
    const server = createHubServer({ roots: [root] });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    try { await fn({ root, outside, base }); }
    finally { await new Promise((ok) => server.close(ok)); }
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
}

test("serve-hub discovers projects, sorts open decisions first, and serves allowlisted assets only", async () => {
  await withHub(({ root, outside }) => {
    mkdirSync(join(root, "alpha", "docs", "shots"), { recursive: true });
    mkdirSync(join(root, "alpha", ".git"), { recursive: true });
    writeFileSync(join(root, "alpha", ".git", "config"), "[core]\n");
    writeFileSync(join(root, "alpha", ".env"), "SECRET=1\n");
    writeFileSync(join(root, "alpha", "README.md"), "unlinked\n");
    writeFileSync(join(root, "alpha", "docs", "shots", "demo.svg"), "<svg/>");
    writeFileSync(join(outside, "secret.txt"), "top-secret");
    symlinkSync(join(outside, "secret.txt"), join(root, "alpha", "docs", "escape.txt"));
    writeFileSync(join(root, "alpha", "docs", "status.html"), makeDashboard({
      project: "Alpha",
      entries: [{ id: "1", date: "2026-11-25", title: "Shipped A", visual: { type: "image", src: "shots/demo.svg" }, links: [{ href: "escape.txt" }] }],
      tickets: [{ id: "1", status: "open", blocked_by: [] }],
    }));

    mkdirSync(join(root, "beta", "docs"), { recursive: true });
    writeFileSync(join(root, "beta", "docs", "status.html"), makeDashboard({
      project: "Beta",
      decisions: [{ id: "d1", question: "Pick architecture?", status: "open" }],
      tickets: [{ id: "2", status: "in_progress", blocked_by: [] }],
    }));
  }, async ({ root, base }) => {
    const idx = await fetch(`${base}/`);
    assert.equal(idx.status, 200);
    assert.equal(idx.headers.get("cache-control"), "no-store");
    const html = await idx.text();
    assert.ok(html.indexOf("Beta") < html.indexOf("Alpha"), "project with open decision sorts first");
    assert.match(html, /Pick architecture\?/);

    const api = await (await fetch(`${base}/api/projects.json`)).json();
    assert.deepEqual(api.projects.map((p) => [p.slug, p.openDecisions, p.ready, p.inProgress]), [
      ["beta", 1, 0, 1],
      ["alpha", 0, 1, 0],
    ]);
    assert.ok(api.projects.every((p) => !("root" in p) && p.url === `/${p.slug}/docs/status.html`), "API exposes route URL without leaking host filesystem paths");

    // Allowlisted dashboard and linked asset succeed; redirect works.
    const redir = await fetch(`${base}/alpha`, { redirect: "manual" });
    assert.equal(redir.status, 302);
    assert.equal(redir.headers.get("location"), "/alpha/docs/status.html");
    assert.equal((await fetch(`${base}/alpha/docs/status.html`)).status, 200);
    assert.equal((await fetch(`${base}/alpha/docs/shots/demo.svg`)).status, 200);

    // Security blocks: .git, .env, unlinked files, traversal, symlink escape, mutations.
    for (const bad of [
      "/alpha/.git/config",
      "/alpha/.env",
      "/alpha/README.md",
      "/alpha/docs/escape.txt",
      "/alpha/docs/../../alpha/.env",
      "/missing/docs/status.html",
    ]) {
      assert.equal((await fetch(`${base}${bad}`)).status, 404, `expected 404 for ${bad}`);
    }
    for (const method of ["POST", "PUT", "DELETE"]) {
      assert.equal((await fetch(`${base}/alpha/docs/status.html`, { method })).status, 405);
    }

    // Zero-restart live discovery when a new repo adds docs/status.html.
    mkdirSync(join(root, "gamma", "docs"), { recursive: true });
    writeFileSync(join(root, "gamma", "docs", "status.html"), makeDashboard({ project: "Gamma" }));
    const refreshed = await (await fetch(`${base}/api/projects.json`)).json();
    assert.ok(refreshed.projects.some((p) => p.slug === "gamma"), "new project appears without restart");
  });
});

test("serve-hub resolves project URLs from hub.json and degrades cleanly when missing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gm-hub-cfg-"));
  try {
    const repo = join(dir, "my-app");
    mkdirSync(repo, { recursive: true });
    const cfgPath = join(dir, "hub.json");
    writeFileSync(cfgPath, JSON.stringify({
      baseUrl: "https://box.tailnet.ts.net/",
      lanUrl: "http://192.168.0.10:8765/",
      mdnsUrl: "http://box.local:8765",
    }));

    const resolved = await resolveProjectUrls(repo, { hash: "#decisions", configPath: cfgPath });
    assert.deepEqual(resolved, {
      configured: true,
      slug: "my-app",
      hub: {
        baseUrl: "https://box.tailnet.ts.net/",
        lanUrl: "http://192.168.0.10:8765/",
        mdnsUrl: "http://box.local:8765/",
      },
      urls: {
        baseUrl: "https://box.tailnet.ts.net/my-app/docs/status.html#decisions",
        lanUrl: "http://192.168.0.10:8765/my-app/docs/status.html#decisions",
        mdnsUrl: "http://box.local:8765/my-app/docs/status.html#decisions",
      },
      hubLinks: {
        lan: "http://box.local:8765/",
        tailscale: "https://box.tailnet.ts.net/",
      },
      links: {
        lan: "http://box.local:8765/my-app/docs/status.html#decisions",
        tailscale: "https://box.tailnet.ts.net/my-app/docs/status.html#decisions",
      },
      markdown: "[LAN (mDNS)](http://box.local:8765/my-app/docs/status.html#decisions) · [Tailscale](https://box.tailnet.ts.net/my-app/docs/status.html#decisions)",
    });

    const cliOut = JSON.parse(execFileSync(process.execPath, [SERVE_HUB, "--url", repo, "--hash", "overview", "--config", cfgPath], { encoding: "utf8" }));
    assert.equal(cliOut.urls.baseUrl, "https://box.tailnet.ts.net/my-app/docs/status.html#overview");
    assert.equal(cliOut.links.lan, "http://box.local:8765/my-app/docs/status.html#overview");

    const mdCliOut = execFileSync(process.execPath, [SERVE_HUB, "--url", repo, "--path", "docs/shots/demo.svg", "--markdown", "--config", cfgPath], { encoding: "utf8" }).trim();
    assert.equal(mdCliOut, "[LAN (mDNS)](http://box.local:8765/my-app/docs/shots/demo.svg) · [Tailscale](https://box.tailnet.ts.net/my-app/docs/shots/demo.svg)");

    // Falls back to lanUrl when mdnsUrl is absent; supports Tailscale-only or mDNS-only configs.
    const lanFallbackCfg = join(dir, "hub-lan.json");
    writeFileSync(lanFallbackCfg, JSON.stringify({ baseUrl: "https://box.tailnet.ts.net", lanUrl: "http://192.168.0.10:8765" }));
    const lanFallback = await resolveProjectUrls("my-app", { configPath: lanFallbackCfg });
    assert.equal(lanFallback.links.lan, "http://192.168.0.10:8765/my-app/docs/status.html");
    assert.equal(lanFallback.markdown, "[LAN](http://192.168.0.10:8765/my-app/docs/status.html) · [Tailscale](https://box.tailnet.ts.net/my-app/docs/status.html)");

    const tsOnlyCfg = join(dir, "hub-ts.json");
    writeFileSync(tsOnlyCfg, JSON.stringify({ baseUrl: "https://box.tailnet.ts.net" }));
    assert.equal((await resolveProjectUrls("my-app", { configPath: tsOnlyCfg })).markdown, "[Tailscale](https://box.tailnet.ts.net/my-app/docs/status.html)");

    const mdnsOnlyCfg = join(dir, "hub-mdns.json");
    writeFileSync(mdnsOnlyCfg, JSON.stringify({ mdnsUrl: "http://box.local:8765" }));
    assert.equal((await resolveProjectUrls("my-app", { configPath: mdnsOnlyCfg })).markdown, "[LAN (mDNS)](http://box.local:8765/my-app/docs/status.html)");

    // Unsafe paths are rejected cleanly.
    for (const badPath of ["../secret", ".git/config", ".env", ".env.local", ".scratch/note.md"]) {
      assert.equal(await resolveProjectUrls("my-app", { path: badPath, configPath: cfgPath }), null, `expected null for ${badPath}`);
      assert.throws(() => execFileSync(process.execPath, [SERVE_HUB, "--url", repo, "--path", badPath, "--markdown", "--config", cfgPath], { encoding: "utf8" }));
    }

    const missing = await resolveProjectUrls("my-app", { configPath: join(dir, "nope.json") });
    assert.equal(missing, null);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("serve-hub Tailscale inbox enforces loopback, identity, origin, size, and writes outside repo", async () => {
  // Non-loopback LAN socket cannot spoof Tailscale-User-Login.
  const spoofedLan = evaluateTailscaleAuth(
    { socket: { remoteAddress: "192.168.0.50" }, headers: { "tailscale-user-login": "owner@example.com" } },
    { allowedUsers: ["owner@example.com"] },
  );
  assert.equal(spoofedLan.viaTailscale, false);
  assert.equal(spoofedLan.userAllowed, false);

  const root = mkdtempSync(join(tmpdir(), "gm-hub-inbox-root-"));
  const inboxDir = mkdtempSync(join(tmpdir(), "gm-hub-inbox-state-"));
  const cfgPath = join(inboxDir, "hub.json");
  try {
    mkdirSync(join(root, "beta", "docs"), { recursive: true });
    const originalHtml = makeDashboard({
      project: "Beta",
      decisions: [{ id: "d1", question: "Ship mobile inbox?", status: "open" }],
    });
    writeFileSync(join(root, "beta", "docs", "status.html"), originalHtml);
    writeFileSync(cfgPath, JSON.stringify({
      baseUrl: "https://box.tailnet.ts.net",
      inbox: { enabled: true, dir: inboxDir, allowedUsers: ["owner@example.com"] },
    }));

    const server = createHubServer({
      roots: [root],
      baseUrl: "https://box.tailnet.ts.net",
      inbox: { enabled: true, dir: inboxDir, allowedUsers: ["owner@example.com"] },
    });
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    try {
      // Without Tailscale identity header: status says not writable, HTML not injected, POST rejected 403.
      const stPlain = await (await fetch(`${base}/api/inbox/status`)).json();
      assert.equal(stPlain.enabled, true);
      assert.equal(stPlain.writable, false);
      const htmlPlain = await (await fetch(`${base}/beta/docs/status.html`)).text();
      assert.doesNotMatch(htmlPlain, /\/_hub\/inbox\.js/);
      assert.equal((await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net" },
        body: JSON.stringify({ text: "Decisions for Beta" }),
      })).status, 403);

      // Disallowed Tailscale login -> 403.
      assert.equal((await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "other@example.com" },
        body: JSON.stringify({ text: "Decisions for Beta" }),
      })).status, 403);

      // Cross-origin CSRF attempt -> 403.
      assert.equal((await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://evil.example", "Tailscale-User-Login": "owner@example.com" },
        body: JSON.stringify({ text: "Decisions for Beta" }),
      })).status, 403);

      // Non-JSON content-type -> 415; unknown slug -> 404; oversized body -> 413.
      assert.equal((await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "text/plain", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "owner@example.com" },
        body: "plain",
      })).status, 415);
      assert.equal((await fetch(`${base}/api/inbox/unknown`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "owner@example.com" },
        body: JSON.stringify({ text: "Decisions" }),
      })).status, 404);
      assert.equal((await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "owner@example.com" },
        body: JSON.stringify({ text: "x".repeat(40000) }),
      })).status, 413);

      // Authenticated Tailscale GET injects progressive client script (without touching disk).
      const htmlTs = await (await fetch(`${base}/beta/docs/status.html`, {
        headers: { "Tailscale-User-Login": "owner@example.com" },
      })).text();
      assert.match(htmlTs, /<script src="\/_hub\/inbox\.js" defer><\/script><\/body>/);
      assert.equal((await fetch(`${base}/_hub/inbox.js`)).status, 200);

      // Valid Tailscale POST succeeds -> 201 and CLI reads & archives it.
      const okRes = await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "owner@example.com" },
        body: JSON.stringify({ project: "Beta", text: "Decisions for Beta\n\n1. Ship mobile inbox?\nChoice: Yes" }),
      });
      assert.equal(okRes.status, 201);
      const okBody = await okRes.json();
      assert.equal(okBody.ok, true);
      assert.equal(okBody.slug, "beta");

      const inboxRead = JSON.parse(execFileSync(process.execPath, [SERVE_HUB, "--inbox", "beta", "--config", cfgPath], { encoding: "utf8" }));
      assert.equal(inboxRead.projects[0].pendingCount, 1);
      assert.match(inboxRead.projects[0].items[0].content, /submitted_by: "owner@example\.com"/);
      assert.match(inboxRead.projects[0].items[0].content, /Ship mobile inbox\?/);

      const cleared = JSON.parse(execFileSync(process.execPath, [SERVE_HUB, "--inbox", join(root, "beta"), "--clear", "--config", cfgPath], { encoding: "utf8" }));
      assert.equal(cleared.cleared, 1);
      const afterClear = JSON.parse(execFileSync(process.execPath, [SERVE_HUB, "--inbox", join(root, "beta"), "--config", cfgPath], { encoding: "utf8" }));
      assert.equal(afterClear.projects[0].pendingCount, 0);

      // --wait times out cleanly with exit 124 when nothing arrives.
      const timeoutExit = await new Promise((resolveDone) => {
        const child = spawn(process.execPath, [SERVE_HUB, "--wait", join(root, "beta"), "--timeout", "0.2", "--config", cfgPath], { stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        child.stdout.on("data", (d) => { out += d; });
        child.on("close", (code) => resolveDone({ code, out }));
      });
      assert.equal(timeoutExit.code, 124);
      assert.equal(JSON.parse(timeoutExit.out).timedOut, true);

      // --wait wakes up immediately when a live Tailscale POST arrives.
      const waitChild = spawn(process.execPath, [SERVE_HUB, "--wait", join(root, "beta"), "--timeout", "5", "--config", cfgPath], { stdio: ["ignore", "pipe", "pipe"] });
      let waitOut = "";
      waitChild.stdout.on("data", (d) => { waitOut += d; });
      const waitDone = new Promise((resolveDone) => waitChild.on("close", (code) => resolveDone(code)));
      await new Promise((r) => setTimeout(r, 120));
      const livePost = await fetch(`${base}/api/inbox/beta`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: "https://box.tailnet.ts.net", "Tailscale-User-Login": "owner@example.com" },
        body: JSON.stringify({ project: "Beta", text: "Decisions for Beta\n\n1. Wake test?\nChoice: Yes" }),
      });
      assert.equal(livePost.status, 201);
      assert.equal(await waitDone, 0);
      const waitJson = JSON.parse(waitOut);
      assert.equal(waitJson.ok, true);
      assert.equal(waitJson.timedOut, false);
      assert.match(waitJson.items[0].content, /Wake test\?/);

      // --wait also returns immediately if an unread submission is already waiting.
      const immediateOut = JSON.parse(execFileSync(process.execPath, [SERVE_HUB, "--wait", "beta", "--timeout", "1", "--config", cfgPath], { encoding: "utf8" }));
      assert.equal(immediateOut.ok, true);
      assert.equal(immediateOut.items.length, 1);
    } finally {
      await new Promise((ok) => server.close(ok));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(inboxDir, { recursive: true, force: true });
  }
});

test("serve-hub resolves subfolder slugs under roots, allows transitive docs HTML, and --check reports servability", async () => {
  await withHub(({ root, outside }) => {
    mkdirSync(join(root, "media-lab", "docs", "research"), { recursive: true });
    writeFileSync(join(root, "media-lab", "README.md"), "unlinked root readme\n");
    writeFileSync(join(root, "media-lab", ".env"), "SECRET=1\n");
    writeFileSync(join(outside, "leak.html"), "<html>secret</html>");
    symlinkSync(join(outside, "leak.html"), join(root, "media-lab", "docs", "research", "leak.html"));
    writeFileSync(
      join(root, "media-lab", "docs", "research", "guide.html"),
      "<!doctype html><html><body>Guide</body></html>",
    );
    writeFileSync(
      join(root, "media-lab", "docs", "index.html"),
      '<!doctype html><html><body><a href="research/guide.html">Guide</a><a href="research/leak.html">Leak</a><a href="../README.md">Outside</a></body></html>',
    );
    writeFileSync(
      join(root, "media-lab", "docs", "status.html"),
      makeDashboard({
        project: "Media Lab",
        entries: [{ id: "1", date: "2026-12-22", title: "Hub", links: [{ href: "index.html" }] }],
      }),
    );

    mkdirSync(join(root, "no-status", "docs"), { recursive: true });
    writeFileSync(join(root, "no-status", "docs", "index.html"), "<html>no status</html>");
  }, async ({ root, base }) => {
    // Transitive docs HTML is served (depth 2: status -> index -> research/guide).
    assert.equal((await fetch(`${base}/media-lab/docs/status.html`)).status, 200);
    assert.equal((await fetch(`${base}/media-lab/docs/index.html`)).status, 200);
    assert.equal((await fetch(`${base}/media-lab/docs/research/guide.html`)).status, 200);
    // Security boundaries remain closed.
    assert.equal((await fetch(`${base}/media-lab/README.md`)).status, 404);
    assert.equal((await fetch(`${base}/media-lab/.env`)).status, 404);
    assert.equal((await fetch(`${base}/media-lab/docs/research/leak.html`)).status, 404);

    // Subfolder slug resolution and --check verification.
    const cfgPath = join(root, ".hub-test.json");
    writeFileSync(cfgPath, JSON.stringify({
      baseUrl: "https://box.tailnet.ts.net",
      mdnsUrl: "http://box.local:8765",
      roots: [root],
    }));

    const sub = await resolveProjectUrls(join(root, "media-lab", "docs"), {
      path: "index.html",
      configPath: cfgPath,
      check: true,
    });
    assert.equal(sub.slug, "media-lab");
    assert.equal(sub.urls.mdnsUrl, "http://box.local:8765/media-lab/docs/index.html");
    assert.equal(sub.servable, true);
    assert.deepEqual(sub.warnings, []);

    const guide = await resolveProjectUrls(join(root, "media-lab"), {
      path: "docs/research/guide.html",
      configPath: cfgPath,
      check: true,
    });
    assert.equal(guide.servable, true);

    const missingStatus = await resolveProjectUrls(join(root, "no-status"), {
      path: "docs/index.html",
      configPath: cfgPath,
      check: true,
    });
    assert.equal(missingStatus.servable, false);
    assert.match(missingStatus.warnings[0], /docs\/status\.html/);

    const unlinked = await resolveProjectUrls(join(root, "media-lab"), {
      path: "README.md",
      configPath: cfgPath,
      check: true,
    });
    assert.equal(unlinked.servable, false);
    assert.match(unlinked.warnings[0], /not linked/);

    // CLI --check exits 2 on unservable URL and 0 on servable URL.
    const okMd = execFileSync(process.execPath, [
      SERVE_HUB, "--url", join(root, "media-lab", "docs"), "--path", "index.html", "--check", "--markdown", "--config", cfgPath,
    ], { encoding: "utf8" }).trim();
    assert.equal(okMd, "[LAN (mDNS)](http://box.local:8765/media-lab/docs/index.html) · [Tailscale](https://box.tailnet.ts.net/media-lab/docs/index.html)");
    let failStatus = 0;
    try {
      execFileSync(process.execPath, [
        SERVE_HUB, "--url", join(root, "no-status"), "--path", "docs/index.html", "--check", "--markdown", "--config", cfgPath,
      ], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch (err) {
      failStatus = err.status;
    }
    assert.equal(failStatus, 2);
  });
});

test("serve-hub serves allowlisted media MIME types, depth-3 JSON/JS refs, and HTTP 206 byte ranges", async () => {
  await withHub(({ root, outside }) => {
    const assetsDir = join(root, "audio-lab", "docs", "examples", "assets");
    mkdirSync(join(root, "audio-lab", "docs", "research"), { recursive: true });
    mkdirSync(assetsDir, { recursive: true });
    mkdirSync(join(root, "audio-lab", ".scratch"), { recursive: true });

    writeFileSync(join(assetsDir, "take.mp3"), Buffer.from("0123456789ABCDEF"));
    writeFileSync(join(assetsDir, "stem.mp3"), Buffer.from("STEM-AUDIO-BYTES"));
    writeFileSync(join(assetsDir, "seed.wav"), Buffer.from("RIFFDATA"));
    writeFileSync(join(assetsDir, "caps.vtt"), "WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n");
    writeFileSync(join(assetsDir, "unlinked.mp3"), Buffer.from("NOPE"));
    writeFileSync(join(root, "audio-lab", ".scratch", "priv.mp3"), Buffer.from("PRIV"));
    writeFileSync(join(root, "audio-lab", ".env"), "SECRET=1\n");
    writeFileSync(join(outside, "ext.mp3"), Buffer.from("EXTERNAL"));
    symlinkSync(join(outside, "ext.mp3"), join(assetsDir, "ext.mp3"));

    // Depth 3: status.html -> index.html -> research/doc.html -> examples/bench.html -> assets/*
    writeFileSync(
      join(root, "audio-lab", "docs", "examples", "bench.html"),
      `<!doctype html><html><body>
<audio controls src="assets/take.mp3"></audio>
<audio controls src="assets/seed.wav"></audio>
<track src="assets/caps.vtt">
<a href="assets/ext.mp3">escape</a>
<a href="../../.scratch/priv.mp3">scratch</a>
<script>
const TRACKS = [{ id: "s1", "url": "assets/stem.mp3" }, { id: "bad", "url": "../../.env" }, { id: "tpl", "url": "assets/\${name}.mp3" }];
</script>
</body></html>`,
    );
    writeFileSync(
      join(root, "audio-lab", "docs", "research", "doc.html"),
      '<!doctype html><html><body><a href="../examples/bench.html">Bench</a></body></html>',
    );
    writeFileSync(
      join(root, "audio-lab", "docs", "index.html"),
      '<!doctype html><html><body><a href="research/doc.html">Doc</a></body></html>',
    );
    writeFileSync(
      join(root, "audio-lab", "docs", "status.html"),
      makeDashboard({
        project: "Audio Lab",
        entries: [{ id: "1", date: "2027-01-01", title: "Bench", links: [{ href: "index.html" }] }],
      }),
    );
  }, async ({ base }) => {
    const takeUrl = `${base}/audio-lab/docs/examples/assets/take.mp3`;
    const stemUrl = `${base}/audio-lab/docs/examples/assets/stem.mp3`;
    const wavUrl = `${base}/audio-lab/docs/examples/assets/seed.wav`;
    const vttUrl = `${base}/audio-lab/docs/examples/assets/caps.vtt`;

    // Full 200 OK exposes Accept-Ranges and proper MIME types.
    const full = await fetch(takeUrl);
    assert.equal(full.status, 200);
    assert.equal(full.headers.get("content-type"), "audio/mpeg");
    assert.equal(full.headers.get("accept-ranges"), "bytes");
    assert.equal(await full.text(), "0123456789ABCDEF");

    // JSON/JS-declared audio URL inside depth-3 HTML page is allowlisted.
    const stem = await fetch(stemUrl);
    assert.equal(stem.status, 200);
    assert.equal(stem.headers.get("content-type"), "audio/mpeg");
    assert.equal(await stem.text(), "STEM-AUDIO-BYTES");

    assert.equal((await fetch(wavUrl)).headers.get("content-type"), "audio/wav");
    assert.equal((await fetch(vttUrl)).headers.get("content-type"), "text/vtt; charset=utf-8");

    // Single byte range -> 206 Partial Content.
    const part = await fetch(takeUrl, { headers: { Range: "bytes=0-3" } });
    assert.equal(part.status, 206);
    assert.equal(part.headers.get("content-type"), "audio/mpeg");
    assert.equal(part.headers.get("accept-ranges"), "bytes");
    assert.equal(part.headers.get("content-range"), "bytes 0-3/16");
    assert.equal(part.headers.get("content-length"), "4");
    assert.equal(await part.text(), "0123");

    // Suffix byte range -> 206 Partial Content.
    const suffix = await fetch(takeUrl, { headers: { Range: "bytes=-4" } });
    assert.equal(suffix.status, 206);
    assert.equal(suffix.headers.get("content-range"), "bytes 12-15/16");
    assert.equal(await suffix.text(), "CDEF");

    // HEAD with Range returns headers without body.
    const head = await fetch(takeUrl, { method: "HEAD", headers: { Range: "bytes=2-5" } });
    assert.equal(head.status, 206);
    assert.equal(head.headers.get("content-range"), "bytes 2-5/16");
    assert.equal(head.headers.get("content-length"), "4");
    assert.equal(await head.text(), "");

    // Out-of-bounds range -> 416 Range Not Satisfiable.
    const oob = await fetch(takeUrl, { headers: { Range: "bytes=9999-10000" } });
    assert.equal(oob.status, 416);
    assert.equal(oob.headers.get("accept-ranges"), "bytes");
    assert.equal(oob.headers.get("content-range"), "bytes */16");

    // Security boundaries stay closed.
    for (const bad of [
      "/audio-lab/docs/examples/assets/unlinked.mp3",
      "/audio-lab/docs/examples/assets/ext.mp3",
      "/audio-lab/.scratch/priv.mp3",
      "/audio-lab/.env",
    ]) {
      assert.equal((await fetch(`${base}${bad}`)).status, 404, `expected 404 for ${bad}`);
    }
  });
});
