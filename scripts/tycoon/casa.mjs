import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  initial,
  advance,
  restore,
  period,
  shiftTicks,
  lowPower,
  fitout,
  eventIndex,
  lot,
  remaining,
  quote,
  service,
  market,
  balance,
  canDeliver,
} from "../../src/app/tycoon/engine.ts";
assert.equal(
  createHash("sha256")
    .update(readFileSync("public/elarcagame/EL_ARCA_TYCOON_Logo.png"))
    .digest("hex"),
  "cf55647e6538b6cc8241c6abd722983a6b9b50a4a8521e59d0b95034113e08a9",
);
const reload = (s) => restore(JSON.stringify(s));
let s;
const act = (a = "tick", i = 0) => {
  s = advance(s, a, i);
  assert(
    s.money >= 0 &&
      s.stock.every((n) => n >= 0) &&
      s.parts.every((n) => n >= 0),
  );
};
function spin(n) {
  while (n-- > 0) act();
}
const old = initial(false);
old.money = 1024;
old.owned = [1, 5, 7, 8];
old.sales = 53;
old.policy = 2;
old.stock = [9, 11, 5, 0, 0, 12, 9];
old.parts[2] = 8;
for (const k of ["shipment", "delivery", "outage", "visits", "prep"])
  delete old[k];
const copy = reload(old);
for (const k of [
  "money",
  "owned",
  "sales",
  "policy",
  "stock",
  "parts",
  "orders",
  "bins",
]) {
  if (k === "orders") {
    assert.deepEqual(copy.orders.map(quote), old.orders.map(quote));
    continue;
  }
  assert.deepEqual(copy[k], old[k]);
}
assert.equal(copy.delivery, null);
assert.equal(fitout(copy).stage, 1);
assert.equal(
  fitout({ ...copy, clock: shiftTicks * 3, owned: [...copy.owned, 2] }).stage,
  2,
);
assert.equal(fitout(initial()).stage, 0);
for (const product of [0, 1, 5, 6])
  for (const j of [0, 1, 2]) {
    s = initial(false);
    s.owned = [8];
    s.sales = 10;
    s.orders = [];
    s.delay = 6000;
    s.clock = 3590;
    const info = lot(product, j),
      code = 3 * product + j,
      n = s.stock[product];
    s.money = info.total - 1;
    act("lot", code);
    assert(!s.delivery);
    s.money = info.total;
    act("lot", code);
    assert.equal(s.money, 0);
    assert.equal(s.report.cost, info.total);
    const id = s.delivery.id;
    act("lot", 0);
    act("receive", id);
    assert.equal(s.stock[product], n);
    spin(info.wait - 1);
    s = reload(s);
    assert.equal(s.previous.cost, info.total);
    act("receive", id);
    assert(s.delivery);
    act();
    s = reload(s);
    act("receive", id + 1);
    assert(s.delivery);
    act("receive", id);
    act("receive", id);
    assert.equal(s.delivery, null);
    assert.equal(reload(s).stock[product], n + info.quantity);
  }
s = initial(false);
s.money = 1000;
for (const id of [6, 9, 18, -1, 0.1, 1000]) {
  act("lot", id);
  assert(!s.delivery);
}
act("lot", 0);
act("lot", 1);
assert.equal(s.money, 955);
act("single", 0);
assert.equal(s.money, 945);
act("prepare", 1);
act("prepare", 2);
assert.equal(s.prep, 1);
s = initial(false);
s.owned = [1, 4];
s.delay = 5000;
s.orders = [{ ...s.orders[0], items: [3], part: 0 }];
s.bag = [3];
s.challenge = 1;
act("book", 12);
act("book", 12);
assert.equal(s.money, 100);
assert.equal(remaining(s, 0), 0);
assert.equal(s.bag.length, 0);
spin(200);
s = reload(s);
act("give", 1);
assert.equal(s.job, null);
spin(600);
assert.equal(s.orders[0].entry, 0);
assert(canDeliver(s, s.orders[0]));
assert.equal(s.team[1].order, 0);
act("give", 1);
act("give", 1);
spin(8);
s = reload(s);
spin(140);
assert.equal(s.sales, 1);
assert.equal(s.parts[0], 0);
assert.equal(s.money, 213);
assert.equal(s.crafts, 1);
s = initial(false);
s.owned = [1];
s.launches = [3];
s.orders = [];
s.sales = 10;
while (eventIndex(s) !== 6) s.clock += shiftTicks;
act("eco");
assert(lowPower(s));
spin(180);
assert(s.orders.every((o) => o.items.every((n) => n !== 3)));
assert.deepEqual(s.launches, [3]);
s = reload(s);
s.money = 200;
act("upgrade", 11);
assert(!lowPower(s));
assert.equal(s.money, 200 - 135);

s = initial(false);
s.money = 1500;
s.owned = [1, 2, 3, 4, 5, 8];
s.auto = true;
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ts = require("typescript");
require.extensions[".ts"] = (m, p) =>
  m._compile(
    ts.transpileModule(readFileSync(p, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    p,
  );
const {
  classic,
  validate,
  imported,
} = require("../../src/app/tycoon/snapshot.ts");
const check = (s) =>
  validate({
    schema: 1,
    at: Date.now(),
    look: classic,
    state: JSON.parse(JSON.stringify(s)),
  });
assert.equal(imported(JSON.stringify(s)).state.money, s.money);
for (const bad of [
  { money: -1 },
  { stock: [] },
  { secret: "bad" },
  { orders: [{}] },
  { bag: [88] },
])
  assert.throws(() => check({ ...s, ...bad }));
const roles = new Set();
let collected = 0;
for (let day = 0; day < 100; day++) {
  const start = s.money;
  act("prepare", 1 + (day % 2));
  act(eventIndex(s) === 6 ? "eco" : "event");
  act("lot", (day % 2) * 3 + (day % 3));
  for (let n = 0; n < shiftTicks; n++) {
    if (s.delivery && s.delivery.due <= s.clock) {
      act("receive", s.delivery.id);
      collected++;
    }
    if (n % 100 === 0) check(s);
    if (n % 701 === 0) s = reload(s);
    act();
    if (n % 25 === 0) for (const o of s.orders) if (o.role) roles.add(o.role);
  }
  assert.equal(s.money, start + balance(s.previous));
  assert.equal(s.prep, 0);
}
assert.equal(roles.size, 5);
assert.equal(collected, 100);
assert.equal(period(s).day, 101);
console.log({
  days: 100,
  seed: s.seed,
  collected,
  roles: [...roles],
  sales: s.sales,
  cash: s.money,
  events: s.eventsWon,
});
