// Read-only post-release checks; no messages, sales, stock changes or profile jobs.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
require("dotenv").config({ path: ".env.local", quiet: true });
const origin = "https://elarca-displayclub.vercel.app";
const deployment =
  process.argv[2] ||
  "https://el-arca-display-club-34pc70h9y-ch8-osvis-projects.vercel.app";
let cookie = "";
async function request(route, method = "GET", data) {
  return fetch(origin + route, {
    method,
    headers: {
      origin,
      "Content-Type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(data ? { body: JSON.stringify(data) } : {}),
    signal: AbortSignal.timeout(30000),
  });
}
async function scanLogs() {
  const cli = path.join(
    process.env.APPDATA,
    "npm/node_modules/vercel/dist/vc.js",
  );
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [
        cli,
        "logs",
        deployment,
        "--format=json",
        "--scope",
        "team_ZQpdrw8a2AMGriaBiIhDZema",
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    let pending = "",
      records = 0,
      errors = 0,
      accessError = false;
    child.stdout.on("data", (chunk) => {
      pending += chunk;
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines)
        try {
          const item = JSON.parse(line);
          records++;
          if (["error", "fatal", 50, 60].includes(item.level)) errors++;
        } catch {}
    });
    child.stderr.on("data", (chunk) => {
      if (/Error:|not authorized|forbidden/i.test(String(chunk)))
        accessError = true;
    });
    const timer = setTimeout(() => {
      child.kill();
    }, 20000);
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ available: false, records, errors });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({
        available: !accessError && (code === 0 || code === null || code === 1),
        windowSeconds: 20,
        records,
        errors,
      });
    });
  });
}
(async () => {
  const logScan = scanLogs();
  const login = await request("/api/auth/session", "POST", {
    password: process.env.ADMIN_PASSWORD,
  });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  let metrics;
  try {
    const response = await request("/api/whatsapp/admin/health");
    assert.equal(response.status, 200);
    const health = await response.json();
    assert.equal(health.bridgeConnected, true);
    metrics = {
      bridgeConnected: health.bridgeConnected,
      aiConfigured: health.aiConfigured,
      inbound: health.inbound,
      outbound: health.outbound,
      failed: health.failed,
    };
    const chat = await request("/admin/whatsapp/chat");
    assert.equal(chat.status, 200);
  } finally {
    await request("/api/auth/session", "DELETE");
    cookie = "";
  }
  const local = await fetch("http://127.0.0.1:7860/health").then((r) =>
    r.json(),
  );
  assert.equal(local.connected, true);
  assert.equal(local.protocol, 3);
  assert.equal(local.preparationLimit, 2);
  assert.equal(!!local.lastError, false);
  const result = {
    date: new Date().toISOString(),
    production: origin,
    deployment,
    deploymentId: process.argv[3] || "DunGaPHCDm52t7FVggBPMm8PZxMz",
    metrics,
    bridge: {
      connected: local.connected,
      protocol: local.protocol,
      preparationLimit: local.preparationLimit,
      error: !!local.lastError,
    },
    logs: await logScan,
    testMessagesSent: 0,
  };
  fs.writeFileSync(
    process.argv.includes("--release-review")
      ? "docs/qa-whatsapp-release-review-2026-11-01.json"
      : "docs/qa-whatsapp-activation-2026-11-01.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
})().catch((e) => {
  console.error("Verificación:", e.message);
  process.exitCode = 1;
});
