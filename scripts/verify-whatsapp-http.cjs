// Runs only against the disposable local preview on port 3016, no transport is started.
const assert = require("node:assert/strict"),
  fs = require("node:fs");
const origin = "http://localhost:3016";
let cookie = "",
  checks = 0;
async function req(path, method = "GET", body, useCookie = true, extra = {}) {
  return fetch(origin + path, {
    method,
    headers: {
      origin,
      "Content-Type": "application/json",
      ...(useCookie && cookie ? { cookie } : {}),
      ...extra,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
async function json(path, method, body) {
  const r = await req(path, method, body);
  assert.ok(r.ok, `${path}: ${r.status} ${!r.ok ? await r.text() : ""}`);
  checks++;
  return r.json();
}
(async () => {
  for (const path of [
    "conversations",
    "knowledge",
    "health",
    "photo?phone=15550000000",
  ]) {
    assert.equal(
      (await req("/api/whatsapp/admin/" + path, "GET", null, false)).status,
      401,
    );
    checks++;
  }
  const login = await req("/api/auth/session", "POST", {
    password: "QAWhatsApp2026!OnlyLocal",
  });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  checks++;
  try {
    const first = await json("/api/whatsapp/admin/conversations");
    assert.equal(first.total, 45);
    assert.equal(first.rows.length, 40);
    const second = await json("/api/whatsapp/admin/conversations?page=2");
    assert.equal(second.rows.length, 5);
    assert.equal(
      new Set([...first.rows, ...second.rows].map((r) => r._id)).size,
      45,
    );
    const p = "15550000000",
      base = "/api/whatsapp/admin/conversations";
    const a = await json(base + "?phone=" + p);
    assert.equal(a.messages.length, 50);
    assert.equal(a.hasMore, true);
    const b = await json(
      base + "?phone=" + p + "&before=" + encodeURIComponent(a.cursor),
    );
    assert.equal(b.messages.length, 10);
    assert.equal(
      new Set([...a.messages, ...b.messages].map((m) => m._id)).size,
      60,
    );
    await json(base, "PATCH", {
      phone: p,
      action: "profile",
      alias: "Alias QA",
      review: "review",
    });
    const search = await json(base + "?search=Alias%20QA&status=review");
    assert.equal(search.rows[0]._id, p);
    await json(base, "PATCH", { phone: p, action: "resume" });
    assert.equal((await json(base + "?phone=" + p)).paused, false);
    await json(base, "PATCH", { phone: p, action: "pause" });
    assert.equal((await json(base + "?phone=" + p)).paused, true);
    const message = {
      to: p,
      text: "Mensaje sintético; no será enviado por WhatsApp",
      requestId: "test-chat-http-fixed-2026",
      takeAttention: true,
    };
    const send1 = await json("/api/whatsapp/admin/send", "POST", message),
      send2 = await json("/api/whatsapp/admin/send", "POST", message);
    assert.equal(send1.id, send2.id);
    const after = await json(base + "?phone=" + p);
    assert.equal(
      after.messages.filter((m) => m.messageId === send1.id).length,
      1,
    );
    assert.equal(after.paused, true);
    await json("/api/whatsapp/admin/knowledge", "PUT", {
      hours: "Horario QA",
      address: "Dirección QA",
      contact: "",
      warranty: "",
      delivery: "",
    });
    assert.equal(
      (await json("/api/whatsapp/admin/knowledge")).hours,
      "Horario QA",
    );
    await json("/api/whatsapp/admin/health");
    assert.equal(
      (
        await req(base, "PATCH", { phone: p, action: "pause" }, true, {
          origin: "https://other.test",
        })
      ).status,
      403,
    );
    checks++;
    assert.equal(
      (await req("/api/whatsapp/admin/photo?phone=15550000000")).status,
      404,
    );
    checks++;
    assert.equal(
      (await req("/api/whatsapp/admin/photo?phone=https://other.test")).status,
      400,
    );
    checks++;
    const result = {
      date: new Date().toISOString(),
      checks,
      scope:
        "Synthetic local preview DB; authentication, CSRF, directory, pagination, manual outbox dedup, knowledge and health; no WhatsApp sends",
    };
    fs.writeFileSync(
      "docs/qa-whatsapp-http-2026-11-01.json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } finally {
    await req("/api/auth/session", "DELETE");
  }
})().catch((e) => {
  console.error("FAIL:", e.message);
  process.exitCode = 1;
});
