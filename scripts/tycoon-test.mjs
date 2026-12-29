import assert from "node:assert/strict";
import { advance, initial, restore } from "../src/app/elarcagame/engine.ts";
let s = initial();
const act = (a, i) => {
  s = advance(s, a, i);
  assert.ok(s.money >= 0 && s.stock.every((n) => n >= 0));
};
function wait(check) {
  for (let t = 0; t < 200; t++) {
    if (check()) return;
    act("tick");
  }
  assert.fail("Tiempo excedido");
}
for (let n = 1; n <= 22; n++) {
  wait(() => s.orders.length && !s.orders[0].entry && !s.exiting);
  const o = s.orders[0];
  for (const i of o.items) {
    if (!s.stock[i]) act("buy", i);
    act("take", i);
    act("take", i);
    wait(() => s.motion === "idle");
    assert.ok(s.bag.includes(i));
  }
  act("give", o.id);
  act("give", o.id);
  wait(() => s.sales === n);
  assert.deepEqual(restore(JSON.stringify(s)), s);
  if (n === 5) {
    assert.equal(s.money, 225);
    assert.equal(s.xp, 50);
    act("buy", 0);
    act("unlock");
    assert.equal(s.level, 2);
    assert.equal(s.money, 25);
  }
  if (n === 12) {
    act("unlock");
    assert.equal(s.level, 3);
  }
}
assert.ok(s.xp > 220);
s = initial();
s.orders[0].entry = 0;
s.orders[0].time = 22;
act("take", 0);
wait(() => s.bag.length);
act("give", 1);
wait(() => s.exiting);
assert.equal(s.money, 100);
assert.equal(s.stock[0], 5);
assert.equal(restore("invalid").sales, 0);
console.log("OK: 22 ventas, 3 niveles, caducidad, doble toque y guardado");
