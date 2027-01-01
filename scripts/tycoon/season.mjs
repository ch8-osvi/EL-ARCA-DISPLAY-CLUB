import assert from "node:assert/strict";
import {
  advance,
  initial,
  restore,
  period,
  shiftTicks,
  cargo,
  eventIndex,
  daily,
  balance,
  festivals,
  spare,
  rackFree,
} from "../../src/app/tycoon/engine.ts";
let s;
function step(a = "tick", n = 0) {
  s = advance(s, a, n);
  assert(s.money >= 0 && s.stock.every((v) => v >= 0));
}
function spin(n) {
  while (n-- > 0) step();
}
for (const kind of [2, 3, 4]) {
  s = initial(false);
  s.owned = [1, 2];
  s.orders.length = 1;
  s.orders[0].items = [kind];
  s.delay = 500;
  step("take", kind);
  step("give", 1);
  spin(140);
  assert.equal(s.challenge, 1);
  const state = JSON.stringify(s);
  spin(55);
  assert.equal(JSON.stringify(s), state);
  s = restore(state);
  assert.equal(s.challenge, 1);
  step("cancel");
  assert.deepEqual(s.bag, [kind]);
  step("give", 1);
  spin(60);
  step("resolve", 12);
  step("resolve", 12);
  assert.equal(s.report.branch, 0);
  assert.equal(s.report.quality, kind === 2 ? 0 : 12);
  assert.equal(s.money, 100 + [44, 77, 102][kind - 2]);
  assert.equal(s.sales, 1);
}
s = initial(false);
s.owned = [6];
s.money = 0;
for (let n = 0; n < 3; n++) {
  const c = cargo(s);
  step("dispatch");
  assert.equal(s.shipped, n);
  for (let i = 0; i < 3; i++)
    for (let k = 0; k < c.needs[i]; k++) {
      assert(spare(s, i) > 0);
      step("load", i);
    }
  s = restore(JSON.stringify(s));
  step("dispatch");
  step("dispatch");
  assert.equal(s.shipped, n + 1);
}
assert.equal(s.money, 252);
assert.equal(s.report.branch, 212);
assert.equal(s.report.bonus, 40);
s = initial(false);
s.owned = [6];
step("load", 1);
s.clock = 3599;
step();
assert.equal(s.stock[1], 5);
s = initial(false);
s.owned = [3];
s.orders[1].items = [1, 2];
step("priority", 0);
spin(40);
assert.equal(s.team[0].order, 2);
s = initial(false);
s.clock = 3599;
s.orders[0].items = [2];
s.bag = [2];
s.job = { kind: "give", id: 1 };
s.wait = 1;
step();
assert(s.previous);
assert.equal(s.challenge, 1);
step("resolve");
assert.equal(s.report.sales, 1);
s = initial(false);
s.report.sales = 10;
s.report.streak = 4;
step("claim");
step("claim");
step("event");
s.bag = [0];
step("give", 1);
spin(50);
assert.equal(s.report.bonus, 65);
assert.equal(s.money, 100 + balance(s.report));
const seen = new Set();
for (let day = 1; day <= 8; day++) {
  s = initial(false);
  s.clock = (day - 1) * 3600;
  const i = eventIndex(s);
  seen.add(i);
  if (i === 6) {
    step("event");
    assert.equal(s.eventStatus, 0);
    s.owned = [11];
  }
  step("event");
  assert.equal(s.eventStatus, 1);
  if (i === 4) step("buy", 1);
  else
    for (let k = 0; k < festivals[i][2]; k++) {
      const items = i === 2 ? [0, 1] : i === 7 ? [1] : [0];
      s.orders = [
        {
          slot: 0,
          id: k + 1,
          items,
          policy: 1,
          time: 800,
          limit: 900,
          entry: 0,
        },
      ];
      s.next = k + 2;
      s.delay = 1000;
      s.bag = [...items];
      step("give", k + 1);
      spin(44);
    }
  assert.equal(s.eventStatus, 2);
  assert.equal(s.eventsWon, 1);
  assert.equal(s.money, 100 + balance(s.report));
}
assert.equal(seen.size, 8);
s = initial(false);
s.money = 2000;
s.owned = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
s.auto = true;
let days = 0,
  miss = 0,
  claimed = 0;
for (let d = 0; d < 100; d++) {
  const start = s.money;
  step("tier", d % 3);
  step("event");
  step("choice", 1 + (d % 2));
  step("priority", d % 2);
  for (let t = 0; t < shiftTicks; t++) {
    if (t % 800 === 1) {
      const bins = s.bins;
      s = restore(JSON.stringify(s));
      assert.deepEqual(s.bins, bins);
      assert.equal(
        s.bins.reduce((a, b) => a + b, 0),
        s.stock[2],
      );
      assert.ok(s.bins.every((_, i) => rackFree(s, i) >= 0));
    }
    if (!s.claimed && daily(s).value >= daily(s).target) {
      step("claim");
      claimed++;
    }
    step();
  }
  assert.equal(s.money, start + balance(s.previous));
  miss += s.previous.missed;
  days++;
}
console.log({
  seed: s.seed,
  days,
  events: s.eventsWon,
  claimed,
  sales: s.sales,
  miss,
  cash: s.money,
  day: period(s).day,
});

// Upgrade path with the initial 100 coins. No fixtures or paid shortcuts.
s = initial(false);
step("auto");
step("event");
const bought = [];
for (let t = 0; t < 3 * shiftTicks; t++) {
  if (s.challenge) {
    step("resolve", 5);
  }
  if (!s.job && !s.queue.length) {
    const o = s.orders.find((o) => !o.entry);
    if (o) {
      const bag = [...s.bag];
      for (const n of o.items) {
        const k = bag.indexOf(n);
        if (k >= 0) bag.splice(k, 1);
        else step("take", n);
      }
      step("give", o.id);
    }
  }
  const unlock = [1, 2, 6][bought.length];
  if (unlock) {
    step("upgrade", unlock);
    if (s.owned.includes(unlock)) bought.push([unlock, s.sales, period(s).day]);
  }
  step();
}
assert.equal(bought.length, 3);
assert(s.crafts > 0);
console.log({ bought, crafts: s.crafts });
const legacy = initial(false);
for (const n of [
  "volume",
  "seed",
  "launches",
  "challenge",
  "streakPaid",
  "priority",
  "manifest",
])
  delete legacy[n];
legacy.money = 478;
legacy.owned = [1, 2, 6];
legacy.report.bonus = 45;
delete legacy.report.quality;
s = restore(JSON.stringify(legacy));
assert.equal(s.money, 478);
assert(s.streakPaid);
assert.equal(s.report.quality, 0);
assert.deepEqual(s.owned, [1, 2, 6]);
assert.equal(s.volume, 60);
assert.equal(s.seed, 20261229);
step("load", 1);
assert.equal(s.manifest[1], 1);
