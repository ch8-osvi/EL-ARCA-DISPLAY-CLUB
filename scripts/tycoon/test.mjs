import assert from "node:assert/strict";
import {
  advance,
  initial,
  restore,
  route,
  walkable,
  products,
  readyFor,
  serviceTicks,
  quote,
  replacementCost,
  rackFree,
} from "../../src/app/tycoon/engine.ts";
let s = initial(false);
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
  while ((s.job || s.path.length || s.challenge) && t-- > 0) {
    if (s.challenge) act("resolve", 0);
    else tick();
  }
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
s = initial(false);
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
s = initial(false);
s.orders[1].time = 1;
tick();
assert.deepEqual(
  s.orders.map((o) => o.id),
  [1, 3],
);
tick(150);
assert.ok(s.orders.some((o) => o.id === 4));
s = initial(false);
s.money = 5000;
for (let i = 0; i < 7; i++) act("upgrade", i);
assert.equal(s.owned.length, 7);
s.orders[0].items = [3];
tick(250);
assert.ok(s.sales >= 2);
tick(350);
assert.equal(s.report.branch, 0, "Jagua exige despachos reales");
s = initial(false);
for (let n = 0; n < 26; n++) {
  for (let t = 0; !s.orders.some((o) => !o.entry) && t < 200; t++) tick();
  if (!s.orders.length) {
    act("buy", 0);
    tick(100);
  }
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

s = initial(false);
act("take", 0);
act("take", 1);
act("give", 2);
act("give", 1);
tick(190);
assert.equal(s.sales, 2);
assert.equal(s.money, 145);
s = initial(false);
s.owned = [3];
s.stock[0] = 1;
s.clock = 38;
s.orders[0].time = 861;
act("take", 0);
tick(45);
assert.deepEqual(s.bag, [0]);
assert.equal(s.stock[0], 0);
act("walk", 0, { x: 100, y: 205 });
tick(40);
assert.equal(s.job, null);
s = initial(false);
s.stock.fill(0);
s.orders = [];
tick(500);
assert.equal(s.orders.length, 0);
act("buy", 1);
tick(100);
assert.ok(s.orders.length);
s = initial(false);
s.owned = [1, 2, 3, 4, 5, 6];
s.auto = true;
let revenue = 0,
  spend = 0,
  missed = 0;
for (let t = 0; t < 360000; t++) {
  tick();
  if (t % 997 === 996) s = restore(JSON.stringify(s));
  if (t % 120 === 0) {
    assert.equal(
      s.bins.reduce((a, b) => a + b, 0),
      s.stock[2],
    );
    assert.ok(s.bins.every((_, i) => rackFree(s, i) >= 0));
    for (let i = 0; i < 3; i++) {
      const demand = s.orders
        .flatMap((o) => o.items)
        .filter((n) => n === i).length;
      assert.ok(s.stock[i] >= demand);
    }
    assert.equal(new Set(s.orders.map((o) => o.slot)).size, s.orders.length);
  }
  if (s.clock % 3600 === 0) {
    missed += s.previous.missed;
    revenue += s.previous.revenue + s.previous.bonus;
    spend += s.previous.cost + s.previous.commission;
    assert.equal(s.money, 100 + revenue - spend);
    assert.ok(s.previous.sales > 5);
  }
}
console.log({
  seed: s.seed,
  days: s.clock / 3600,
  sales: s.sales,
  missed,
  revenue,
  spend,
  cash: s.money,
});
s = initial(false);
s.money = 20;
act("auto");
s.stock.fill(0);
s.orders = [];
tick(200);
assert.equal(s.money, 20);
assert.equal(s.orders.length, 0);
act("buy", 1);
tick(200);
assert.ok(s.orders.length > 0);

s = initial(false);
s.sales = 2;
act("policy", 2);
doJob("take", 0);
doJob("give", 1);
assert.equal(s.money, 125, "se respeta el precio anterior");
tick(160);
const fresh = s.orders.find((o) => o.id === 4);
assert.equal(fresh.policy, 2);
act("policy", 0);
assert.equal(s.orders.find((o) => o.id === 4).policy, 2);
s = initial(false);
act("take", 0);
act("give", 1);
tick(14);
s = restore(JSON.stringify(s));
tick(100);
assert.equal(s.sales, 1);
assert.equal(s.money, 125);
assert.equal(s.stock[0], 4);
s = initial(false);
s.owned = [3];
tick(68);
const worker = s.team[0].order;
assert.ok(worker);
s = restore(JSON.stringify(s));
assert.equal(s.team[0].order, worker);
tick(150);
assert.ok(s.report.commission >= 5);
assert.equal(s.money, 100 + s.report.revenue - s.report.commission);
s = initial(false);
for (let i = 0; i < 6; i++) {
  s.orders = [{ ...initial(false).orders[0], id: 100 + i }];
  doJob("take", 0);
  if (!s.bag.length) {
    act("buy", 0);
    doJob("take", 0);
  }
  doJob("give", 100 + i);
}
assert.equal(s.report.bonus, 45);
assert.equal(s.money, 100 + s.report.revenue + s.report.bonus - s.report.cost);
console.log("OK · Precios, cola guardada, comisión y premio único");

for (const queued of [false, true]) {
  s = initial(false);
  s.delay = 1000;
  s.orders.length = 2;
  s.orders[1].items = [0];
  s.orders[0].time = 400;
  s.orders[1].time = 500;
  act("take", 0);
  if (queued) act("give", 2);
  s.owned = [3];
  tick(10);
  assert.equal(s.team[0].order, queued ? 1 : 2, "repartir pedidos iguales");
  s = restore(JSON.stringify(s));
  if (!queued) act("give", 1);
  tick(250);
  assert.equal(s.sales, 2);
  assert.equal(s.stock[0], 3);
  assert.equal(s.report.commission, 5);
  assert.equal(s.bag.length, 0);
}
s = initial(false);
s.orders.length = 2;
s.orders[1].items = [0];
s.stock[0] = 1;
s.owned = [3];
act("take", 0);
act("give", 1);
tick(10);
assert.equal(s.team[0].order, 0, "respetar la última unidad de Noé");
tick(100);
assert.equal(s.sales, 1);
assert.equal(s.stock[0], 0);

s = initial(false);
s.clock = 9;
s.orders.length = 2;
s.owned = [3];
s.orders[0].time = 45;
s.orders[1].time = 120;
tick();
assert.equal(s.team[0].order, 2);
tick(119);
assert.equal(s.sales, 1);
assert.equal(s.report.missed, 1);
assert.deepEqual(s.stock, [5, 4, 5, 0, 0, 4, 0]);
for (const items of [[0], [2, 0], [1, 1], [3], [4]]) {
  const role = Number(items[0] >= 3);
  for (const margin of [0, 1]) {
    s = initial(false);
    s.clock = 9;
    s.orders.length = 1;
    s.delay = 1000;
    s.owned = role ? [1, 2, 4] : [3];
    const o = s.orders[0];
    o.items = items;
    const duration = serviceTicks(s.team[role].pos, o, role);
    o.time = duration + margin;
    tick();
    assert.equal(s.team[role].order, margin ? 1 : 0);
    tick(duration - 1);
    assert.equal(s.sales, margin);
    assert.equal(s.report.missed, 1 - margin);
  }
}
console.log(
  "OK · Urgencia viable y límite exacto de entrega en caja, taller y CNC",
);

const insideCounter = { x: 60, y: 235 };
const start = { x: 60, y: 285 };
assert.deepEqual(route(start, insideCounter).at(-1), insideCounter);
assert.deepEqual(route(start, insideCounter, true).at(-1), { x: 40, y: 235 });
s = initial(false);
s.money = 1000;
s.pos = start;
act("take", 0);
assert.ok(s.path.some((p) => !walkable(p.x, p.y, true)));
act("upgrade", 5);
assert.equal(s.job.id, 0);
assert.equal(s.job.kind, "take");
let lastTile = s.pos;
for (const p of s.path) {
  assert.ok(walkable(p.x, p.y, true));
  assert.ok(walkable(lastTile.x, p.y, true) && walkable(p.x, lastTile.y, true));
  lastTile = p;
}
settle();
assert.deepEqual(s.bag, [0]);
assert.equal(s.money, 600);
assert.deepEqual(restore(JSON.stringify({ ...s, pos: insideCounter })).pos, {
  x: 40,
  y: 235,
});
s = initial(false);
s.money = 410;
s.pos = insideCounter;
act("upgrade", 5);
assert.deepEqual(s.pos, { x: 40, y: 235 });
for (const expanded of [false, true]) {
  for (const target of [...products, { x: 30, y: 410 }, { x: 320, y: 375 }]) {
    const path = route(start, target, expanded);
    assert.deepEqual(path.at(-1), { x: target.x, y: target.y });
    assert.ok(path.every((p) => walkable(p.x, p.y, expanded)));
  }
}
console.log(
  "OK · Mostrador ampliado, cambio en marcha y recuperación de partida",
);

s = initial();
assert.equal(s.orders.length, 1);
tick(4200);
assert.equal(s.orders[0].time, 900);
assert.equal(s.report.missed, 0);
assert.equal(s.orders.length, 1);
act("take", 2);
assert.equal(s.job, null);
act("take", 0);
act("take", 0);
settle();
assert.deepEqual(s.bag, [0]);
s = restore(JSON.stringify(s));
assert.equal(s.lesson, 1);
doJob("give", 1);
assert.equal(s.money, 125);
assert.equal(s.receipts[0].amount, 25);
assert.equal(s.receipts[0].cost, 10);
assert.equal(s.lesson, 2);
tick(94);
assert.equal(s.orders.length, 2);
const accessoryOrder = s.orders.find((o) => o.id === 3);
assert.equal(quote(accessoryOrder), 40);
assert.equal(replacementCost(accessoryOrder), 16);
doJob("take", 2);
act("give", 3);
tick(3);
act("take", 0);
assert.equal(s.job.id, 3);
assert.equal(s.job.kind, "give");
assert.equal(s.queue[0].id, 0);
s = restore(JSON.stringify(s));
settle();
assert.equal(s.money, 165);
assert.equal(s.receipts[0].label, "Funda transparente para Samsung Galaxy A12");
assert.equal(s.receipts[0].amount, 40);
assert.deepEqual(s.bag, [0]);
act("take", 1);
act("give", 2);
settle();
assert.equal(s.lesson, 3);
assert.equal(s.money, 210);
act("visit", 3);
assert.equal(s.lesson, 4);
act("visit", 4);
assert.equal(s.lesson, 0);
assert.equal(restore(JSON.stringify(s)).lesson, 0);
const legacy = initial(false);
delete legacy.lesson;
delete legacy.receipts;
assert.equal(restore(JSON.stringify(legacy)).lesson, 0);
for (const policy of [0, 1, 2]) {
  for (const id of [6, 7, 8]) {
    s = initial(false);
    s.orders = [{ ...s.orders[2], id, policy, legacyPrice: true, time: 300 }];
    s.delay = 800;
    s.next = id + 1;
    const base = quote(s.orders[0]);
    doJob("take", 2);
    doJob("give", id);
    assert.equal(base, [34, 40, 48][policy]);
    assert.equal(s.money - 100, base);
    assert.equal(s.receipts[0].amount, base);
    assert.equal(s.departed[0].amount, base);
  }
}
console.log(
  "OK · Guía, recarga, acciones durante entrega y nueve ventas de accesorios",
);
