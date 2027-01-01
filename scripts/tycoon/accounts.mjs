import assert from "node:assert/strict";
import { initial } from "../../src/app/tycoon/engine.ts";
import { randomUUID } from "node:crypto";
const origin = "http://localhost:3525",
  url = origin + "/tycoon/player";
const password = randomUUID();
const body = () => ({
  action: "signup",
  name: randomUUID().slice(0, 8),
  password,
});
const request = (data, user = {}, headers = {}) =>
  fetch(url, {
    method: data ? "POST" : "GET",
    headers: {
      "content-type": "application/json",
      origin,
      "x-tycoon": "25",
      "x-player-view": user.uid ?? "",
      cookie: user.cookie ?? "",
      ...headers,
    },
    body: data ? JSON.stringify(data) : undefined,
  });
const status = async (expected, result) =>
  assert.equal((await result).status, expected);
async function signup(data) {
  const r = await request(data);
  assert.equal(r.status, 200);
  const cookie = r.headers.get("set-cookie");
  for (const x of [
    "HttpOnly",
    "Secure",
    "SameSite=strict",
    "Max-Age=",
    "Path=/",
  ])
    assert(cookie.toLowerCase().includes(x.toLowerCase()));
  return { ...(await r.json()), cookie: cookie.split(";")[0] };
}
await status(401, request());
await status(401, request(null, { cookie: "admin=invalid" }));
await status(403, request(body(), {}, { origin: "https://example.org" }));
await status(403, request(body(), {}, { "x-tycoon": "no" }));
await status(413, request({ padding: "a".repeat(66000) }));
const login = body(),
  a = await signup(login),
  b = await signup(body());
await status(409, request(login));
await status(
  401,
  fetch(origin + "/api/admin/seguimiento", { headers: { cookie: a.cookie } }),
);
await status(
  401,
  fetch(origin + "/api/products?all=1", { headers: { cookie: a.cookie } }),
);
const look = {
  alias: "Noé",
  skin: 0,
  hair: 0,
  color: 0,
  suit: 0,
  extra: 0,
  custom: false,
  decor: 0,
  week: 1,
  baseline: 0,
  paid: false,
};
const data = { schema: 1, at: Date.now(), look, state: initial() };
const cmd = { action: "save", data, op: randomUUID(), rev: 0 };
await status(401, request(cmd));
await status(400, request({ ...cmd, uid: a.uid }, b));
await status(403, request(cmd, b, { "x-player-view": a.uid }));
await status(
  422,
  request(
    { ...cmd, data: { ...data, state: { ...data.state, money: -1 } } },
    a,
  ),
);
await status(200, request(cmd, a));
await status(200, request(cmd, a));
assert.equal((await (await request(null, a)).json()).rev, 1);
assert.equal((await (await request(null, b)).json()).data, undefined);
const pair = await Promise.all(
  [1, 2].map((i) =>
    request(
      {
        ...cmd,
        op: randomUUID(),
        rev: 1,
        data: { ...data, state: { ...data.state, money: 100 + i } },
      },
      a,
    ),
  ),
);
assert.deepEqual(pair.map((r) => r.status).sort(), [200, 409]);
const r = await request(null, a);
assert.match(r.headers.get("cache-control"), /no-store/);
const current = await r.json();
assert.equal(current.rev, 2);
assert.equal(current.backup.state.money, 100);
assert(!("hash" in current));
await status(200, request({ action: "logout" }, a));
await status(401, request(null, a));
const retry = await signup({ ...login, action: "login" });
assert.equal(retry.rev, 2);
await status(200, request({ action: "delete", password }, retry));
await status(401, request(null, retry));
const invalid = { ...body(), action: "login" };
for (let i = 0; i < 10; i++) await status(401, request(invalid));
await status(429, request(invalid));
console.log(
  "OK · signup, secure cookie, CSRF, no-store, validation, tenant separation, admin, conflict, backup, idempotency, logout, delete, limits",
);
