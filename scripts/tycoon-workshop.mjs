import assert from "node:assert/strict";
import {
  initial,
  restore,
  parts,
  advance,
  remaining,
  partPrice,
  quote,
  replacementCost,
  balance,
  market,
} from "../src/app/elarcagame/engine.ts";
let s;
const run = (a = "tick", i = 0) => {
  s = advance(s, a, i);
  assert(
    s.money >= 0 &&
      [...s.stock, ...s.parts].every((v) => Number.isInteger(v) && v >= 0),
  );
  for (let j = 0; j < 12; j++) assert(remaining(s, j) >= 0);
};
const tick = (n) => {
  while (n--) run();
};
for (let i = 0; i < 12; i++) {
  s = initial(false);
  s.owned = [1];
  s.delay = 800;
  s.orders = [{ ...s.orders[0], items: [3], part: i, policy: i % 3 }];
  assert.equal(remaining(s, i), 0);
  assert.equal(quote(s.orders[0]), partPrice(i, i % 3));
  assert.equal(replacementCost(s.orders[0]), parts[i].cost);
  run("take", 3);
  run("give", 1);
  tick(160);
  assert.equal(s.challenge, 1);
  run("cancel");
  assert.equal(s.parts[i], 1);
  run("give", 1);
  tick(30);
  s = restore(JSON.stringify(s));
  assert.equal(s.challenge, 1);
  run("resolve", 12);
  run("resolve", 12);
  assert.equal(s.sales, 1);
  assert.equal(s.parts[i], 0);
  assert.equal(s.money, 112 + partPrice(i, i % 3));
  run("part", i);
  assert.equal(s.parts[i], 1);
  assert.equal(s.money, 112 + partPrice(i, i % 3) - parts[i].cost);
  assert.equal(s.money, 100 + balance(s.report));
  s.money = parts[i].cost - 1;
  run("part", i);
  assert.equal(s.parts[i], 1);
  s = initial(false);
  s.owned = [1, 4];
  s.delay = 500;
  s.orders = [{ ...s.orders[0], items: [3], part: i }];
  tick(300);
  assert.equal(s.report.commission, 12);
  assert.equal(s.parts[i], 0);
  assert.equal(s.sales, 1);
  assert.equal(s.money, 88 + parts[i].price);
}
s = initial(false);
s.owned = [1];
s.serial = 0;
s.orders = [];
s.parts.fill(0);
s.stock.fill(0);
s.delay = 1;
tick(40);
assert.equal(s.orders.length, 0);
run("part", 7);
tick(40);
assert.equal(s.orders[0].part, 7);
s.orders[0].time = 1;
s.orders[0].entry = 0;
tick(1);
assert.equal(s.parts[7], 1);
s = initial(false);
assert.deepEqual(market(s), [0, 1, 2]);
run("take", 6);
assert(!s.job);
s.sales = 3;
s.money = 500;
run("upgrade", 8);
s.delay = 1000;
s.orders = [{ ...s.orders[0], items: [5, 6, 1] }];
run("take", 5);
run("take", 6);
run("take", 1);
run("give", 1);
tick(240);
assert.equal(s.money, 478);
assert.equal(s.challenge, 0);
assert.deepEqual(s.stock.slice(5), [3, 2]);
assert.equal(s.receipts[0].cost, 28);
s = initial(false);
s.owned = [3, 4, 1, 8];
s.orders = [{ ...s.orders[0], items: [6, 5] }];
s.stock[6] = 1;
s.delay = 900;
tick(50);
assert.equal(s.team[0].order, 1);
assert.equal(s.team[1].order, 0);
tick(220);
assert.equal(s.money, 143);
assert.equal(s.report.commission, 5);
s = initial(false);
s.stock.length = 5;
s.report.units.length = 5;
delete s.parts;
delete s.serial;
s.owned = [1, 8];
s.orders = [{ ...s.orders[0], items: [3] }];
s.bag = [3];
s.challenge = 1;
s = restore(JSON.stringify(s));
assert.equal(s.challenge, 1);
assert.equal(s.report.units.length, 7);
assert.deepEqual(s.stock.slice(5), [4, 3]);
run("resolve", 5);
assert.equal(s.money, 170);
assert(s.parts.every((v) => v === 1));
console.log(
  "12 variantes, reservas, cancelación, caducidad, técnico, bebidas y migración 2.0 OK",
);
