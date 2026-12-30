import assert from "node:assert/strict";
import {
  initial,
  advance,
  challengePlan,
  restore,
  hardReady,
  reaction,
  satisfaction,
  parts,
} from "../src/app/elarcagame/engine.ts";
const seed = 20261229;
for (const level of [0, 1, 2]) {
  const plans = new Set(),
    shapes = new Set();
  for (let i = 1; i <= 240; i++) {
    const p = challengePlan(seed, i, level, i % 12);
    assert.deepEqual(p, challengePlan(seed, i, level, i % 12));
    assert.notDeepEqual(p, challengePlan(seed + 1, i, level, i % 12));
    assert.equal(p.nodes.length, 4);
    assert.equal(new Set(p.nodes).size, 4);
    assert.equal(new Set(p.sequence).size, 3);
    assert.equal(new Set(p.cells).size, 3);
    assert.equal(new Set(p.corners).size, p.corners.length);
    assert.notEqual(p.angle, p.target);
    if (level) {
      assert(p.options.includes(p.signature));
      assert.equal(p.options.length, new Set(p.options).size);
      assert(p.options.length >= 2 && p.options.length <= 4);
    }
    plans.add(JSON.stringify(p));
    shapes.add(p.shape);
  }
  assert.equal(shapes.size, 3);
  assert(plans.size > 200);
}
let s = initial(false);
const run = (action, i = 0) => (s = advance(s, action, i));
const tick = (n) => {
  while (n--) run("tick");
};
delete s.drills;
delete s.skill;
delete s.showClose;
s.money = 245;
s.owned = [1];
s.orders = [{ ...s.orders[0], items: [3], part: 3 }];
s.delay = 700;
s = restore(JSON.stringify(s));
assert.equal(s.skill, 1);
assert(s.showClose);
assert.equal(s.money, 245);
run("skill", 2);
assert.equal(s.skill, 1);
for (let i = 0; i < 3; i++) run("drill");
assert(hardReady(s));
run("skill", 2);
s = restore(JSON.stringify(s));
assert.equal(s.skill, 2);
run("take", 3);
run("give", 1);
tick(130);
assert.equal(s.challenge, 1);
for (let i = 0; i < 3; i++) {
  run("retry");
  run("retry");
  s = restore(JSON.stringify(s));
  assert(s.orders[0].retried);
  run("cancel");
  assert.equal(s.parts[3], 1);
  assert.equal(s.money, 245);
  run("give", 1);
  tick(35);
  assert.equal(s.challenge, 1);
}
run("resolve", 12);
run("resolve", 12);
assert.equal(s.receipts[0].extra, 5);
assert.equal(s.money, 250 + parts[3].price);
assert.equal(s.parts[3], 0);
assert.equal(s.sales, 1);
s = initial(false);
s.clock = 3599;
s.claimed = true;
s.eventStatus = 2;
s.orders[0].time = 120;
s.delay = 40;
run("take", 0);
run("give", 1);
const ids = s.orders.map((o) => o.id);
tick(1);
assert.deepEqual(
  s.orders.map((o) => o.id),
  ids,
);
assert.equal(s.orders[0].time, 119);
assert(s.previous.goalPaid);
assert(s.previous.eventWon);
assert.equal(s.queue.length, 1);
s = restore(JSON.stringify(s));
tick(80);
assert.equal(s.money, 125);
run("summary");
assert(!restore(JSON.stringify(s)).showClose);
const o = initial(false).orders[0];
assert.equal(
  new Set([
    reaction(o, 5, true),
    reaction(o, 12, true),
    reaction(o, 0, true),
    reaction({ ...o, items: [0, 1] }, 0, true),
    reaction({ ...o, time: 1 }, 0, true),
    reaction(o, 0, false),
  ]).size,
  6,
);
assert.equal(
  satisfaction({ ...s.report, sales: 3, missed: 1, waitPenalty: 0 }),
  "75 %",
);
assert.equal(
  satisfaction({ ...s.report, sales: 3, missed: 1, waitPenalty: 20 }),
  "70 %",
);
console.log(
  "720 retos reproducibles · migración 2.1 · desbloqueo · reintentos · cierre · reacciones OK",
);
