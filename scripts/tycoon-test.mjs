import assert from "node:assert/strict";
import {
  advance,
  initial,
  restore,
  route,
  walkable,
  products,
  readyFor,
} from "../src/app/elarcagame/engine.ts";
let s = initial();
function act(action, i, point) {
  s = advance(s, action, i, point);
  assert.ok(s.money >= 0 && s.stock.every((n) => n >= 0));
  assert.ok(walkable(s.pos.x, s.pos.y));
}
function tick(n = 1) {
  while (n-- > 0) act("tick");
}
function settle() {
  let t = 200;
  while ((s.job || s.path.length) && t-- > 0) tick();
  assert.ok(t > 0);
}
function doJob(action, i) {
  act(action, i);
  settle();
}
for (const p of [
  ...products,
  { x: 30, y: 415 },
  { x: 325, y: 375 },
  { x: 145, y: 120 },
]) {
  const path = route(s.pos, p);
  for (const n of path) {
    assert.ok(walkable(n.x, n.y));
    assert.ok(walkable(n.x, s.pos.y) && walkable(s.pos.x, n.y));
    s.pos = n;
  }
  assert.deepEqual(s.pos, { x: p.x, y: p.y });
}
s = initial();
act("walk", 0, { x: 200, y: 70 });
tick(2);
assert.ok(s.back);
act("walk", 0, { x: 200, y: 210 });
tick();
assert.ok(!s.back);
doJob("take", 0);
doJob("take", 1);
assert.equal(s.bag.length, 2);
assert.ok(s.orders.every((o) => o.time < 900));
act("give", 2);
doJob("give", 2);
assert.equal(s.money, 120);
assert.deepEqual(s.bag, [0]);
doJob("give", 2);
assert.equal(s.money, 120);
doJob("give", 1);
assert.equal(s.money, 145);
assert.equal(restore(JSON.stringify(s)).sales, 2);
assert.ok(!readyFor([0], [0, 0]));
s = initial();
s.orders[1].time = 1;
tick();
assert.deepEqual(
  s.orders.map((o) => o.id),
  [1, 3],
);
tick(150);
assert.ok(s.orders.some((o) => o.id === 4));
s = initial();
s.money = 5000;
for (let i = 0; i < 7; i++) act("upgrade", i);
assert.equal(s.owned.length, 7);
s.orders[0].items = [3];
tick(250);
assert.ok(s.sales >= 2);
tick(350);
assert.equal(s.branch, 0);
s = initial();
for (let n = 0; n < 26; n++) {
  for (let t = 0; !s.orders.some((o) => !o.entry) && t < 200; t++) tick();
  const o = s.orders.find((o) => !o.entry);
  for (const i of o.items) {
    if (!s.stock[i]) act("buy", i);
    doJob("take", i);
  }
  doJob("give", o.id);
  assert.equal(s.sales, n + 1);
}
console.log(
  "OK · recorridos, giros, pedidos simultáneos, personal, mejoras, 26 ventas",
);
