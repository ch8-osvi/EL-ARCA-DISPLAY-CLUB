export type Point = { x: number; y: number };
export const products = [
  {
    name: "Refresco",
    art: "soda",
    station: "fridge",
    cost: 10,
    price: 25,
    x: 65,
    y: 200,
  },
  {
    name: "Confitura",
    art: "chips",
    station: "shelf",
    cost: 8,
    price: 20,
    x: 130,
    y: 200,
  },
  {
    name: "Accesorios",
    art: "phone",
    station: "rack",
    cost: 16,
    price: 40,
    x: 335,
    y: 195,
  },
  {
    name: "Reparación",
    art: "scope",
    station: "scope",
    cost: 0,
    price: 65,
    x: 285,
    y: 95,
  },
  {
    name: "CNC",
    art: "cnc",
    station: "cnc",
    cost: 0,
    price: 90,
    x: 205,
    y: 95,
  },
];
export const upgrades = [
  { name: "Bolsa grande · 8 unidades", cost: 85 },
  { name: "Taller EL ARCA", cost: 180 },
  { name: "Estación CNC", cost: 290 },
  { name: "Contratar dependiente", cost: 240 },
  { name: "Contratar técnico", cost: 320 },
  { name: "Ampliar el mostrador", cost: 400 },
  { name: "Segunda sucursal", cost: 800 },
];
export const key = "arca.tycoon.v2";
export const slots = [230, 165, 100, 50];
export type Order = {
  id: number;
  slot: number;
  items: number[];
  time: number;
  entry: number;
};
type Job = { kind: string; id: number };
const obstacles = [
  [40, 45, 100, 92],
  [165, 40, 245, 85],
  [295, 40, 360, 100],
  [100, 125, 135, 155],
  [155, 125, 280, 155],
  [40, 120, 95, 190],
  [96, 160, 140, 190],
  [345, 145, 390, 230],
  [75, 215, 300, 265],
  [260, 240, 305, 310],
  [260, 300, 395, 345],
  [80, 355, 260, 370],
  [365, 260, 395, 305],
];
export function walkable(x: number, y: number) {
  return (
    x >= 15 &&
    x <= 385 &&
    y >= 65 &&
    y <= 425 &&
    (y <= 385 || x <= 45) &&
    (y >= 130 || (x >= 50 && x <= 350)) &&
    !obstacles.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b)
  );
}
// Eight neighbours, with diagonal corner cutting forbidden. Coordinates are the feet.
export function route(from: Point, to: Point) {
  const id = (x: number, y: number) => y * 500 + x;
  const start = id(from.x, from.y);
  const queue = [from],
    parent = new Map<number, Point>();
  const target = { x: Math.round(to.x / 5) * 5, y: Math.round(to.y / 5) * 5 };
  let best = from,
    distance = Infinity;
  for (let n = 0; n < queue.length; n++) {
    const current = queue[n];
    const d = (current.x - target.x) ** 2 + (current.y - target.y) ** 2;
    if (d < distance) {
      distance = d;
      best = current;
    }
    if (d === 0) break;
    const dx = Math.sign(target.x - current.x) * 5,
      dy = Math.sign(target.y - current.y) * 5;
    for (const [a, b] of [
      [dx, dy],
      [dx, 0],
      [0, dy],
      [5, 0],
      [0, 5],
      [-5, 0],
      [0, -5],
      [5, 5],
      [-5, 5],
      [5, -5],
      [-5, -5],
    ]) {
      const x = current.x + a,
        y = current.y + b,
        k = id(x, y);
      if (k === start || parent.has(k) || !walkable(x, y)) continue;
      if (a && b && (!walkable(current.x, y) || !walkable(x, current.y)))
        continue;
      parent.set(k, current);
      queue.push({ x, y });
    }
  }
  const path: Point[] = [];
  while (best !== from) {
    path.push(best);
    best = parent.get(id(best.x, best.y))!;
  }
  return path.reverse();
}
function customer(
  id: number,
  slot: number,
  items: number[],
  entry: number,
): Order {
  return { id, slot, items, time: 900, entry };
}
export function initial() {
  return {
    version: 2,
    money: 100,
    xp: 0,
    sales: 0,
    rep: 3,
    stock: [5, 5, 5, 0, 0],
    bag: [] as number[],
    orders: [
      customer(1, 0, [0], 0),
      customer(2, 1, [1], 0),
      customer(3, 2, [2], 0),
    ],
    next: 4,
    delay: 100,
    sound: true,
    low: false,
    owned: [] as number[],
    pos: { x: 200, y: 205 },
    path: [] as Point[],
    job: null as Job | null,
    wait: 0,
    face: 1,
    back: false,
    clock: 0,
    notice: "",
    until: 0,
    departed: [] as {
      id: number;
      slot: number;
      life: number;
      amount: number;
    }[],
    helper: 0,
    tech: 0,
    branch: 0,
  };
}
export type State = ReturnType<typeof initial>;
export function restore(raw: string | null) {
  const s = initial();
  try {
    const v = JSON.parse(raw || "null");
    if (
      !v ||
      !Array.isArray(v.stock) ||
      ![v.money, v.sales, v.xp, ...v.stock].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      )
    )
      return s;
    if (v.version === 1 && v.stock.length === 3) {
      for (const i of v.bag || []) if (i >= 0 && i < 3) v.stock[i]++;
      return {
        ...s,
        money: v.money,
        xp: v.xp,
        sales: v.sales,
        rep: v.rep,
        stock: [
          v.stock[0],
          v.level > 1 ? v.stock[1] : 5,
          v.level > 2 ? v.stock[2] : 5,
          0,
          0,
        ],
      };
    }
    if (
      v.version === 2 &&
      v.stock.length === 5 &&
      Array.isArray(v.owned) &&
      Array.isArray(v.orders) &&
      v.orders.length <= 4 &&
      v.orders.every(
        (o: Order) => o.items.length && o.items.every((i) => products[i]),
      ) &&
      v.bag.every((i: number) => products[i]) &&
      walkable(v.pos.x, v.pos.y) &&
      v.pos.x % 5 === 0 &&
      v.pos.y % 5 === 0
    )
      return { ...v, path: [], job: null, wait: 0, departed: [] } as State;
  } catch {}
  return s;
}
export function capacity(s: State) {
  return s.owned.includes(0) ? 8 : 4;
}
export function readyFor(bag: number[], items: number[]) {
  const available = bag.slice();
  for (const n of items) {
    const i = available.indexOf(n);
    if (i < 0) return false;
    available.splice(i, 1);
  }
  return true;
}
export function pack(money: number, i: number) {
  return money >= products[i].cost * 5 ? 5 : 1;
}
function say(s: State, msg: string) {
  s.notice = msg;
  s.until = s.clock + 36;
}
function finish(s: State, o: Order, paid: boolean) {
  const amount = paid ? o.items.reduce((a, i) => a + products[i].price, 0) : 0;
  if (paid) {
    s.money += amount;
    s.xp += 10 * o.items.length;
    s.sales++;
    s.rep = Math.min(5, s.rep + 0.25);
  } else {
    s.rep = Math.max(1, s.rep - 0.5);
    say(s, "Un cliente se fue · Conservas tus productos");
  }
  s.departed.push({ id: o.id, slot: o.slot, life: 36, amount });
  s.orders = s.orders.filter((a) => a.id !== o.id);
  if (s.job?.kind === "give" && s.job.id === o.id) {
    s.job = null;
    s.path = [];
    s.wait = 0;
  }
}
function arrive(s: State) {
  const job = s.job!;
  s.job = null;
  if (job.kind === "take") {
    if (s.bag.length >= capacity(s)) {
      say(s, "Bolsa llena · Entrega o devuelve productos");
      return;
    }
    if (job.id < 3) {
      if (!s.stock[job.id]) return;
      s.stock[job.id]--;
    }
    s.bag.push(job.id);
    say(s, products[job.id].name + " · Toca otro producto o un pedido");
  } else {
    const o = s.orders.find((a) => a.id === job.id);
    if (o && readyFor(s.bag, o.items)) {
      for (const i of o.items) s.bag.splice(s.bag.indexOf(i), 1);
      finish(s, o, true);
    }
  }
}
export function advance(
  prev: State,
  action: string,
  i = 0,
  point?: Point,
): State {
  const s = {
    ...prev,
    bag: [...prev.bag],
    stock: [...prev.stock],
    orders: prev.orders.map((o) => ({ ...o })),
    departed: prev.departed.map((o) => ({ ...o })),
  };
  const has = (n: number) => s.owned.includes(n);
  const p = products[i];
  if (action === "buy" && p && i < 3 && s.money >= p.cost) {
    const count = pack(s.money, i);
    s.money -= p.cost * count;
    s.stock[i] += count;
  } else if (action === "upgrade") {
    const u = upgrades[i];
    if (!u || has(i) || s.money < u.cost + 10) return prev;
    s.money -= u.cost;
    s.owned = [...s.owned, i];
    say(s, u.name + " · ¡Listo!");
  } else if (action === "return") {
    for (const n of s.bag) if (n < 3) s.stock[n]++;
    s.bag = [];
    s.job = null;
    s.wait = 0;
    s.path = [];
  } else if (["walk", "take", "give"].includes(action)) {
    let target = point;
    if (action === "take") {
      if (!p || (i >= 3 && !has(i - 2))) return prev;
      if (i < 3 && !s.stock[i]) {
        say(s, "Repón en Tienda");
        return s;
      }
      target = p;
    }
    if (action === "give") {
      const o = s.orders.find((a) => a.id === i && !a.entry);
      if (!o) return prev;
      if (!readyFor(s.bag, o.items)) {
        say(s, "Recoge " + o.items.map((n) => products[n].name).join(" + "));
        return s;
      }
      target = { x: Math.max(85, slots[o.slot]), y: 205 };
    }
    if (!target) return prev;
    s.path = route(s.pos, target);
    s.wait = 0;
    s.job = action === "walk" ? null : { kind: action, id: i };
    s.notice = "";
  } else if (action === "tick") {
    s.clock++;
    s.departed = s.departed.filter((o) => --o.life > 0);
    for (const o of s.orders) {
      if (o.entry > 0) o.entry--;
      else if (--o.time <= 0) finish(s, o, false);
    }
    if (s.path.length) {
      const next = s.path[0];
      if (next.x !== s.pos.x) s.face = Math.sign(next.x - s.pos.x);
      // Retain orientation on short horizontal links in a diagonal route.
      s.back =
        next.y < s.pos.y ||
        (next.y === s.pos.y &&
          s.back &&
          s.path.slice(1, 4).some((p) => p.y < s.pos.y));
      s.pos = next;
      s.path = s.path.slice(1);
    } else if (s.job) {
      if (!s.wait) {
        s.back = s.job.kind === "take";
        if (s.back) s.face = s.job.id < 2 ? -1 : 1;
        s.wait = s.back && s.job.id >= 3 ? 60 : 6;
      } else if (--s.wait === 0) arrive(s);
    }
    if (has(3) && ++s.helper >= 200) {
      s.helper = 0;
      const o = s.orders.find(
        (a) =>
          !a.entry &&
          a.items.length === 1 &&
          a.items[0] < 3 &&
          s.stock[a.items[0]] > 0 &&
          !s.bag.includes(a.items[0]),
      );
      if (o) {
        s.stock[o.items[0]]--;
        finish(s, o, true);
      }
    }
    if (has(4) && ++s.tech >= 240) {
      s.tech = 0;
      const o = s.orders.find(
        (a) =>
          !a.entry &&
          a.items[0] >= 3 &&
          !s.bag.includes(a.items[0]) &&
          s.job?.id !== a.items[0],
      );
      if (o) finish(s, o, true);
    }
    if (has(6) && ++s.branch >= 600) {
      s.money += 50;
      s.branch = 0;
      say(s, "Sucursal · +50 monedas");
    }
    if (--s.delay <= 0) {
      const slot = slots.findIndex(
        (_, n) =>
          (n < 3 || has(5)) &&
          !s.orders.some((o) => o.slot === n) &&
          !s.departed.some((o) => o.slot === n),
      );
      if (slot >= 0) {
        const id = s.next++;
        const pool = [
          [0],
          [1],
          [2],
          [0, 1],
          [0, 0],
          [1, 2],
          [0, 2],
          ...(has(1) ? [[3]] : []),
          ...(has(2) ? [[4]] : []),
        ];
        const available = pool.filter((list) =>
          list.every(
            (n) =>
              n >= 3 ||
              s.stock[n] + s.bag.filter((v) => v === n).length >=
                list.filter((v) => v === n).length,
          ),
        );
        const items = available.length
          ? available[(id * 13 + s.clock) % available.length]
          : [0];
        s.orders.push(customer(id, slot, items, 40));
        s.delay = 90 + ((id * 17) % 50);
      }
    }
  }
  return s;
}
