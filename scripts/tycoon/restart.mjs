import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initial } from "../../src/app/tycoon/engine.ts";
const origin = "http://localhost:3525";
let cookie = "",
  uid = "";
async function call(data) {
  return fetch(origin + "/tycoon/player", {
    method: data ? "POST" : "GET",
    headers: {
      origin,
      cookie,
      "content-type": "application/json",
      "x-player-view": uid,
      "x-tycoon": "25",
    },
    body: data ? JSON.stringify(data) : undefined,
  });
}
const r = await call({
  action: "signup",
  name: randomUUID().slice(0, 8),
  password: randomUUID(),
});
assert.equal(r.status, 200);
cookie = r.headers.get("set-cookie").split(";")[0];
uid = (await r.json()).uid;
const state = initial();
state.money = 712;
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
assert.equal(
  (
    await call({
      action: "save",
      op: randomUUID(),
      rev: 0,
      data: { schema: 1, at: Date.now(), state, look },
    })
  ).status,
  200,
);
console.log(
  "Restart the local Next process now. Waiting for it to stop and return.",
);
let offline = false;
for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  try {
    const res = await call();
    if (!offline) continue;
    const p = await res.json();
    assert.equal(p.rev, 1);
    assert.equal(p.data.state.money, 712);
    assert(p.uid === uid);
    console.log("Restart verified · session and checkpoint OK");
    process.exit(0);
  } catch (e) {
    if (e.name === "AssertionError") throw e;
    offline = true;
  }
}
throw Error("No restart detected");
