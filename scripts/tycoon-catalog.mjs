import assert from "node:assert/strict";
import {
  initial,
  restore,
  advance,
  quote,
  orderName,
  price,
  retail,
  skuFor,
  catalog,
  rackFree,
  replacementCost,
  parts,
} from "../src/app/elarcagame/engine.ts";
const reload = (s) => restore(JSON.stringify(s));
function check(s) {
  assert.equal(
    s.bins.reduce((a, b) => a + b, 0),
    s.stock[2] + s.bag.filter((n) => n === 2).length + s.manifest[2],
  );
  assert(s.bins.every((n, i) => n >= 0 && rackFree(s, i) >= 0));
  assert(s.money >= 0);
}
assert.equal(new Set(catalog.map((x) => x.name)).size, 21);
for (const [sku, item] of catalog.entries()) {
  let s = initial(false);
  s.orders = [];
  s.stock[2] = 0;
  s.bins.fill(0);
  s.money = item.cost - 1;
  assert.deepEqual(advance(s, "variant", sku), s);
  s.money = 100;
  s = advance(s, "variant", sku);
  assert.equal(s.money, 100 - item.cost);
  assert.equal(s.bins[sku], 1);
  s.stock[2]--;
  s.stock[0]--;
  s.bag = [2, 0];
  const o = {
    ...initial(false).orders[2],
    sku,
    items: [0, 2],
    policy: sku % 3,
  };
  s.orders = [o];
  s.challenge = 3;
  assert.equal(orderName(o), "Tukola + " + item.name);
  assert.equal(replacementCost(o), 10 + item.cost);
  const amount = price(0, o.policy) + retail(sku, o.policy);
  assert.equal(quote(o), amount);
  s = reload(advance(advance(s, "retry"), "cancel"));
  check(s);
  assert.equal(s.sales, 0);
  assert.equal(s.bins[sku], 1);
  s = advance(s, "give", 3);
  for (let i = 0; i < 160 && !s.challenge; i++) s = advance(s, "tick");
  assert.equal(s.challenge, 3);
  s = advance(reload(s), "resolve", 0);
  check(s);
  assert.equal(s.bins[sku], 0);
  assert.equal(s.money, 100 - item.cost + amount);
  assert.equal(s.sales, 1);
  assert.deepEqual(advance(s, "resolve", 0).money, s.money);
}
let s = initial(false);
s.owned = [1, 3, 6, 8];
s.policy = 2;
s.money = 785;
s.sales = 15;
s.next = 9;
s.parts = parts.map((_, i) => i + 1);
s.stock[2] = 6;
s.manifest[2] = 1;
s.bag = [2, 2];
s.orders = [
  { ...s.orders[0], items: [2, 2], policy: 0, id: 7 },
  { ...s.orders[1], items: [2], id: 8 },
  { ...s.orders[2], items: [3], part: 5 },
];
s.challenge = 7;
delete s.bins;
delete s.cursor;
const old = reload(s);
check(old);
for (const k of [
  "stock",
  "parts",
  "owned",
  "money",
  "sales",
  "policy",
  "manifest",
  "bag",
  "challenge",
])
  assert.deepEqual(old[k], s[k]);
assert.equal(quote(old.orders[0]), 68);
assert.equal(quote(reload(old).orders[1]), 40);
assert.equal(skuFor(old.orders[0]), 11);
const sold = advance(old, "resolve", 0);
check(sold);
assert.equal(sold.receipts[0].amount, 68);
assert.equal(sold.report.revenue, 68 + sold.receipts[0].tip);
assert.deepEqual(reload(sold).bins, sold.bins);
s = initial(false);
s.orders = [];
s.stock[2] = 0;
s.bins.fill(0);
s.money = 100;
s = advance(s, "buy", 2);
check(s);
assert.equal(s.money, 20);
assert.equal(s.stock[2], 5);
assert.equal(advance(s, "policy", 2).policy, 1);
s.sales = 2;
s = advance(s, "policy", 2);
assert.equal(reload(s).policy, 2);
assert.deepEqual(
  [0, 1, 2].map((n) => price(0, n)),
  [21, 25, 30],
);
console.log(
  "21 variantes · mixtos · reservas · migración 2.2 y 2.3 · compra · reintento · cobro único · políticas OK",
);
