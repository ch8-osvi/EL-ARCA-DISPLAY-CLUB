// Protected preview verification using existing Vercel CLI authentication.
// Application credentials/cookies are passed to curl via stdin, never command arguments.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  { spawn } = require("node:child_process");
require("dotenv").config({ path: ".env.local", quiet: true });
const url = new URL(process.argv[2]);
assert.equal(url.protocol, "https:");
assert.match(
  url.hostname,
  /^el-arca-display-club-[a-z0-9]+-ch8-osvis-projects\.vercel\.app$/,
);
const cli = path.join(
  process.env.APPDATA,
  "npm/node_modules/vercel/dist/vc.js",
);
assert.ok(fs.existsSync(cli));
let cookie = "",
  checks = 0;
async function request(route, method = "GET", body) {
  const lines = [
    "silent",
    "show-error",
    "include",
    `request = ${JSON.stringify(method)}`,
    `header = ${JSON.stringify("Origin: " + url.origin)}`,
    `header = "Content-Type: application/json"`,
  ];
  if (cookie) lines.push(`header = ${JSON.stringify("Cookie: " + cookie)}`);
  if (body) lines.push(`data = ${JSON.stringify(JSON.stringify(body))}`);
  const text = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        cli,
        "curl",
        route,
        "--deployment",
        url.origin,
        "--scope",
        "team_ZQpdrw8a2AMGriaBiIhDZema",
        "--",
        "--config",
        "-",
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
    );
    let output = "";
    child.stdout.on("data", (c) => (output += c));
    child.stderr.on("data", () => {});
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0
        ? resolve(output)
        : reject(
            Error("Vercel curl falló; no se muestran cabeceras privadas."),
          ),
    );
    child.stdin.end(lines.join("\n") + "\n");
  });
  const blocks = text.split(/\r?\n\r?\n/),
    start = blocks.findIndex((b) => /^HTTP\//.test(b));
  assert.ok(start >= 0, "Faltan cabeceras HTTP");
  const headers = blocks[start],
    status = Number(headers.match(/^HTTP\/\S+ (\d+)/)?.[1]);
  const raw = blocks.slice(start + 1).join("\n\n");
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    data = null;
  }
  return {
    status,
    data,
    cookie: headers.match(
      /set-cookie:\s*(el_arca_admin_session=[^;\r\n]+)/i,
    )?.[1],
  };
}
(async () => {
  assert.equal((await request("/api/whatsapp/admin/health")).status, 401);
  checks++;
  assert.equal(
    (await request("/api/whatsapp/webhook")).data?.status,
    "accepting_events",
  );
  checks++;
  const login = await request("/api/auth/session", "POST", {
    password: process.env.ADMIN_PASSWORD,
  });
  assert.equal(login.status, 200, "Acceso administrativo del preview");
  assert.ok(login.cookie);
  cookie = login.cookie;
  checks++;
  try {
    for (const endpoint of ["conversations", "knowledge", "health"]) {
      const r = await request("/api/whatsapp/admin/" + endpoint);
      assert.equal(r.status, 200, endpoint);
      assert.ok(r.data && !r.data.error, endpoint);
      checks++;
    }
    for (const route of [
      "/admin/whatsapp",
      "/admin/whatsapp/chat",
      "/admin/whatsapp/campanas",
    ]) {
      assert.equal((await request(route)).status, 200);
      checks++;
    }
    assert.equal(
      (await request("/api/whatsapp/admin/photo?phone=invalid")).status,
      400,
    );
    checks++;
  } finally {
    assert.equal((await request("/api/auth/session", "DELETE")).status, 200);
    cookie = "";
    checks++;
  }
  assert.equal(
    (await request("/api/whatsapp/admin/conversations")).status,
    401,
  );
  checks++;
  const result = {
    date: new Date().toISOString(),
    preview: url.origin,
    checks,
    scope:
      "Protected deployment; existing Vercel authentication; read-only application checks and temporary admin session; no WhatsApp sends",
  };
  fs.writeFileSync(
    process.argv.includes("--release-review")
      ? "docs/qa-whatsapp-release-staged-2026-11-01.json"
      : process.argv.includes("--production")
        ? "docs/qa-whatsapp-production-2026-11-01.json"
        : "docs/qa-whatsapp-preview-2026-11-01.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
})().catch((e) => {
  console.error("FAIL preview:", e.message);
  process.exitCode = 1;
});
