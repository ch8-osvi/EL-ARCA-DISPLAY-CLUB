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
export const prices = [
  {
    name: "Oferta",
    price: 0.85,
    delay: 0.7,
    patience: 1.18,
    detail: "Precios −15 %. Más visitas y mayor paciencia.",
  },
  {
    name: "Normal",
    price: 1,
    delay: 1,
    patience: 1,
    detail: "Precios y tiempos habituales.",
  },
  {
    name: "Premium",
    price: 1.2,
    delay: 1.38,
    patience: 0.72,
    detail: "Precios +20 %. Menos visitas y menor paciencia.",
  },
];
export function price(i: number, policy: number) {
  return Math.round(products[i].price * prices[policy].price);
}
export function quote(o: Order) {
  return o.items.reduce((sum, n) => sum + price(n, o.policy), 0);
}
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
  policy: number;
  id: number;
  slot: number;
  items: number[];
  limit: number;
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
export function walkable(x: number, y: number, expanded = false) {
  return (
    !(expanded && x >= 45 && x < 75 && y >= 215 && y <= 265) &&
    x >= 15 &&
    x <= 385 &&
    y >= 65 &&
    y <= 425 &&
    (y <= 385 || x <= 45) &&
    (y >= 130 || (x >= 50 && x <= 350)) &&
    !obstacles.some(([l, t, r, b]) => x >= l && x <= r && y >= t && y <= b)
  );
}
// Fixed five-unit grid with a blocked border. Build each floor plan only once.
const columns = 82;
const cells = columns * 90;
function makeFloor(expanded: boolean) {
  const floor = new Uint8Array(cells);
  for (let y = 65; y <= 425; y += 5)
    for (let x = 15; x <= 385; x += 5) {
      floor[(y / 5) * columns + x / 5] = Number(walkable(x, y, expanded));
    }
  return floor;
}
const floors = [makeFloor(false), makeFloor(true)];
function cellPoint(k: number) {
  return { x: (k % columns) * 5, y: Math.floor(k / columns) * 5 };
}
export function route(from: Point, to: Point, expanded = false) {
  const floor = floors[Number(expanded)];
  const start = (from.y / 5) * columns + from.x / 5;
  if (!floor[start]) return [];
  const targetX = Math.round(to.x / 5),
    targetY = Math.round(to.y / 5);
  const parent = new Int16Array(cells);
  const queue = new Int16Array(cells);
  queue[0] = start;
  parent[start] = start;
  let best = start,
    distance = Infinity,
    end = 1;
  function visit(cell: number, dx: number, dy: number) {
    const next = cell + dx + dy;
    if (!floor[next] || parent[next]) return;
    if (dx && dy && (!floor[cell + dx] || !floor[cell + dy])) return;
    parent[next] = cell;
    queue[end++] = next;
  }
  for (let n = 0; n < end; n++) {
    const cell = queue[n],
      x = cell % columns,
      y = Math.floor(cell / columns);
    const d = (x - targetX) ** 2 + (y - targetY) ** 2;
    if (d < distance) {
      distance = d;
      best = cell;
    }
    if (!d) break;
    const dx = Math.sign(targetX - x),
      dy = Math.sign(targetY - y) * columns;
    visit(cell, dx, dy);
    visit(cell, dx, 0);
    visit(cell, 0, dy);
    visit(cell, 1, 0);
    visit(cell, 0, columns);
    visit(cell, -1, 0);
    visit(cell, 0, -columns);
    visit(cell, 1, columns);
    visit(cell, -1, columns);
    visit(cell, 1, -columns);
    visit(cell, -1, -columns);
  }
  const path: Point[] = [];
  for (let k = best; k !== start; k = parent[k]) path.push(cellPoint(k));
  return path.reverse();
}
// A previous save or an upgrade may put Noé inside the new counter.
function safePosition(pos: Point, expanded: boolean) {
  return walkable(pos.x, pos.y, expanded) ? pos : { x: 40, y: pos.y };
}
function customer(
  id: number,
  slot: number,
  items: number[],
  entry: number,
): Order {
  return { id, slot, items, policy: 1, limit: 900, time: 900, entry };
}
export function replacementCost(o: Order) {
  return o.items.reduce((sum, n) => sum + products[n].cost, 0);
}
export function itemName(n: number, id: number) {
  return n === 2 ? ["Funda", "Cable", "Cargador"][id % 3] : products[n].name;
}
export function orderName(o: Order) {
  return o.items.map((n) => itemName(n, o.id)).join(" + ");
}
type Receipt = {
  id: number;
  label: string;
  amount: number;
  cost: number;
  tip: number;
  fee: number;
  extra: number;
  reward: number;
  policy: number;
  staff: boolean;
};
export function initial(guided = true) {
  return {
    version: 2,
    lesson: guided ? 1 : 0,
    receipts: [] as Receipt[],
    rewardUntil: 0,
    policy: 1,
    money: 100,
    xp: 0,
    sales: 0,
    rep: 3,
    stock: [5, 5, 5, 0, 0],
    bag: [] as number[],
    orders: guided
      ? [customer(1, 0, [0], 0)]
      : [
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
    team: [employee(false), employee(true)],
    queue: [] as Job[],
    hold: [false, false],
    auto: false,
    report: report(),
    previous: null as ReturnType<typeof report> | null,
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
    if (!Number.isFinite(v.rep) || v.rep < 1 || v.rep > 5) return s;
    if (v.version === 1 && v.stock.length === 3) {
      for (const i of v.bag || []) if (i >= 0 && i < 3) v.stock[i]++;
      return {
        ...s,
        lesson: 0,
        orders: initial(false).orders,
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
      Number.isSafeInteger(v.clock) &&
      v.clock >= 0 &&
      Number.isSafeInteger(v.next) &&
      Number.isSafeInteger(v.delay) &&
      new Set(v.orders.map((o: Order) => o.id)).size === v.orders.length &&
      (!v.hold || Array.isArray(v.hold)) &&
      v.orders.every(
        (o: Order) =>
          Number.isInteger(o.id) &&
          o.id > 0 &&
          o.id < v.next &&
          slots[o.slot] &&
          o.time > 0 &&
          Number.isInteger(o.entry) &&
          o.items.length &&
          o.items.every((i) => Number.isInteger(i) && products[i]),
      ) &&
      v.bag.every((i: number) => products[i]) &&
      walkable(v.pos.x, v.pos.y) &&
      v.pos.x % 5 === 0 &&
      v.pos.y % 5 === 0
    ) {
      const orders = v.orders.map((o: Order) => ({
        ...o,
        limit: o.limit || 900,
        policy: prices[o.policy] ? o.policy : 1,
      }));
      const team = s.team.map((a, index) => {
        const old = v.team?.[index];
        if (!old?.order) return a;
        const o = orders.find((o: Order) => o.id === old.order);
        if (
          !o ||
          !v.owned.includes(3 + index) ||
          !o.items.every(
            (n: number) => n >= 3 || v.stock[n] >= copies(o.items, n),
          )
        )
          return a;
        const valid =
          old.pos &&
          walkable(old.pos.x, old.pos.y, true) &&
          old.pos.x % 5 === 0 &&
          old.pos.y % 5 === 0 &&
          Number.isInteger(old.stage) &&
          old.stage >= 0 &&
          old.stage <= o.items.length;
        const stage = valid ? old.stage : 0,
          pos = valid ? old.pos : a.pos;
        const target =
          stage === o.items.length ? counter(o.slot) : products[o.items[stage]];
        const path = route(pos, target, true);
        return {
          ...a,
          order: o.id,
          stage,
          pos,
          path,
          wait:
            !path.length && valid && Number.isInteger(old.wait) && old.wait >= 0
              ? old.wait
              : 0,
        };
      });
      const loaded: State = {
        ...s,
        ...v,
        lesson: [1, 2, 3, 4].includes(v.lesson) ? v.lesson : 0,
        receipts: Array.isArray(v.receipts) ? v.receipts.slice(0, 5) : [],
        pos: safePosition(v.pos, v.owned.includes(5)),
        orders,
        policy: prices[v.policy] ? v.policy : 1,
        team,
        report: { ...report(), ...v.report },
        queue: [],
        path: [],
        job: null,
        wait: 0,
        departed: [],
      } as State;
      // Rebuild paths from the map, never replay coordinates or payments from storage.
      const steps = [v.job, ...(Array.isArray(v.queue) ? v.queue : [])]
        .filter(Boolean)
        .slice(0, 12);
      return steps.reduce(
        (state: State, j: Job) =>
          ["take", "give"].includes(j.kind) && Number.isInteger(j.id)
            ? advance(state, j.kind, j.id)
            : state,
        loaded,
      );
    }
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

export const shiftTicks = 3600;
export function period(s: State) {
  const n = s.lesson === 1 ? 0 : s.clock % shiftTicks;
  return {
    day: s.lesson === 1 ? 1 : 1 + Math.floor(s.clock / shiftTicks),
    name: n < 1200 ? "Mañana" : n < 2400 ? "Hora punta" : "Tarde",
    rush: n >= 1200 && n < 2400,
    left: Math.ceil((1200 - (n % 1200)) / 20),
  };
}
function report() {
  return {
    sales: 0,
    missed: 0,
    revenue: 0,
    cost: 0,
    invested: 0,
    tips: 0,
    branch: 0,
    staff: 0,
    commission: 0,
    streak: 0,
    best: 0,
    bonus: 0,
    units: [0, 0, 0, 0, 0],
  };
}
function employee(technical: boolean) {
  return {
    pos: technical ? { x: 255, y: 100 } : { x: 315, y: 225 },
    order: 0,
    path: [] as Point[],
    stage: 0,
    wait: 0,
    face: 1,
  };
}
function copies(list: number[], id: number) {
  return list.reduce((v, n) => v + Number(n === id), 0);
}
export function owner(s: State, id: number) {
  return s.team.findIndex((a) => a.order === id);
}
export function freeStock(s: State, id: number) {
  return (
    s.stock[id] -
    s.orders.reduce(
      (v, o) => v + (owner(s, o.id) >= 0 ? copies(o.items, id) : 0),
      0,
    )
  );
}
export function unclaimed(s: State, id: number) {
  return (
    s.stock[id] +
    copies(s.bag, id) -
    s.orders.reduce((v, o) => v + copies(o.items, id), 0)
  );
}
export function pending(s: State) {
  return [...(s.job ? [s.job] : []), ...s.queue];
}
export function assigned(s: State, o: Order) {
  return pending(s).some((j) => j.kind === "give" && j.id === o.id);
}
function targetFor(s: State, j: Job) {
  if (j.kind === "take") return products[j.id];
  const o = s.orders.find((o) => o.id === j.id);
  return o ? counter(o.slot) : null;
}
function begin(s: State) {
  while (!s.job && s.queue.length) {
    const j = s.queue.shift()!;
    const target = targetFor(s, j);
    if (!target) continue;
    s.path = route(s.pos, target, s.owned.includes(5));
    s.job = j;
    s.wait = 0;
  }
}
function supply(s: State, i: number, count: number) {
  const cost = products[i].cost * count;
  if (s.money < cost) return;
  s.money -= cost;
  s.report.cost += cost;
  s.stock[i] += count;
}
function restock(s: State) {
  if (!s.auto) return;
  for (const i of [0, 1, 2].sort((a, b) => unclaimed(s, a) - unclaimed(s, b))) {
    if (unclaimed(s, i) > 1) continue;
    const count = Math.min(5, Math.floor((s.money - 20) / products[i].cost));
    if (count > 0) {
      supply(s, i, count);
      if (s.clock >= s.until)
        say(s, "Reposición · +" + count + " " + products[i].name);
      return;
    }
  }
}
// The same fixed paths and service times drive both scheduling and movement.
const staffPaths = new Map<string, Point[]>();
function staffPath(from: Point, to: Point) {
  const key = from.x + "," + from.y + ">" + to.x + "," + to.y;
  const saved = staffPaths.get(key);
  if (saved) return saved;
  // Staff always use the service side of the counter.
  const path = route(from, to, true);
  if (staffPaths.size >= 96) staffPaths.clear();
  staffPaths.set(key, path);
  return path;
}
function serviceTime(index: number, checkout: boolean) {
  return checkout ? 12 : index ? 110 : 46;
}
function counter(slot: number) {
  return { x: Math.max(85, slots[slot]), y: 205 };
}
export function serviceTicks(from: Point, o: Order, index: number) {
  // Each stop spends one tick starting the timer, then counts down to zero.
  let ticks = 0;
  for (const id of o.items) {
    const station = products[id];
    ticks += staffPath(from, station).length + 1 + serviceTime(index, false);
    from = station;
  }
  return (
    ticks +
    staffPath(from, counter(o.slot)).length +
    1 +
    serviceTime(index, true)
  );
}
function work(s: State, index: number) {
  const a = s.team[index];
  if (!s.owned.includes(index + 3)) return;
  if (!a.order) {
    if (s.clock % 10 !== 0 || s.hold[index]) return;
    // Allocate each unit to one customer, starting with explicit deliveries.
    const commands = pending(s);
    const reserved = [...s.bag];
    for (const j of commands) {
      if (j.kind === "take") reserved.push(j.id);
      else {
        for (const n of s.orders.find((o) => o.id === j.id)?.items ?? []) {
          const k = reserved.indexOf(n);
          if (k >= 0) reserved.splice(k, 1);
        }
      }
    }
    const candidates = s.orders
      .filter(
        (o) =>
          !o.entry &&
          owner(s, o.id) < 0 &&
          !assigned(s, o) &&
          o.items[0] >= 3 === (index === 1),
      )
      .sort((l, r) => l.time - r.time);
    const personal = new Set<number>();
    const protect = (o: Order) => {
      for (const n of o.items) {
        const k = reserved.indexOf(n);
        if (k < 0) continue;
        reserved.splice(k, 1);
        personal.add(o.id);
      }
    };
    for (const o of candidates) if (readyFor(reserved, o.items)) protect(o);
    for (const o of candidates) if (!personal.has(o.id)) protect(o);
    const choice = candidates.find(
      (o) =>
        !personal.has(o.id) &&
        o.limit - o.time >= 40 &&
        o.items.every(
          (n) =>
            n >= 3 ||
            freeStock(s, n) >=
              copies(o.items, n) +
                commands.filter((j) => j.kind === "take" && j.id === n).length,
        ) &&
        serviceTicks(a.pos, o, index) <= o.time,
    );
    if (!choice) return;
    a.order = choice.id;
    a.stage = 0;
    a.path = staffPath(a.pos, products[choice.items[0]]);
  }
  const o = s.orders.find((o) => o.id === a.order);
  if (!o) {
    a.order = 0;
    a.path = [];
    a.wait = 0;
    return;
  }
  if (a.path.length) {
    const p = a.path[0];
    a.face = Math.sign(p.x - a.pos.x) || a.face;
    a.pos = p;
    a.path = a.path.slice(1);
    return;
  }
  if (!a.wait) {
    a.wait = serviceTime(index, a.stage === o.items.length);
    return;
  }
  if (--a.wait) return;
  if (a.stage < o.items.length) {
    a.stage++;
    a.path = staffPath(
      a.pos,
      a.stage === o.items.length ? counter(o.slot) : products[o.items[a.stage]],
    );
  } else {
    for (const i of o.items) if (i < 3) s.stock[i]--;
    finish(s, o, true, true);
  }
}
function invite(s: State) {
  const slot = slots.findIndex(
    (_, n) =>
      (n < 3 || s.owned.includes(5)) &&
      !s.orders.some((o) => o.slot === n) &&
      !s.departed.some((o) => o.slot === n),
  );
  if (slot < 0) return;
  const { rush } = period(s);
  const pool = [
    [0],
    [1],
    [2],
    [0, 1],
    [0, 0],
    [1, 2],
    [0, 2],
    ...(rush
      ? [
          [0, 1],
          [2, 2],
        ]
      : []),
    ...(s.owned.includes(1) ? [[3]] : []),
    ...(s.owned.includes(2) ? [[4]] : []),
  ];
  const available = pool.filter((list) =>
    list.every((n) => n >= 3 || unclaimed(s, n) >= copies(list, n)),
  );
  if (!available.length) {
    s.delay = 20;
    return;
  }
  const id = s.next++;
  const items = available[(id * 13 + s.clock) % available.length];
  const o = customer(id, slot, items, 40);
  o.limit = o.time =
    items[0] >= 3
      ? 1000
      : rush
        ? items.length > 1
          ? 620
          : 410
        : items.length > 1
          ? 1050
          : id % 3 === 0
            ? 580
            : 860;
  o.policy = s.policy;
  o.time = o.limit = Math.round(o.time * prices[s.policy].patience);
  if (s.sales < 5 && s.clock < 1200) o.limit = o.time = Math.max(o.time, 1200);
  s.orders.push(o);
  s.delay = Math.round(
    prices[s.policy].delay *
      ((rush ? 52 : 103) + ((id * 17) % 36) + (3 - s.rep) * 12),
  );
}

function finish(s: State, o: Order, paid: boolean, staff = false) {
  if (!s.orders.some((a) => a.id === o.id)) return;
  const a = s.team.find((a) => a.order === o.id);
  if (a) {
    a.order = 0;
    a.path = [];
    a.wait = 0;
  }
  s.queue = s.queue.filter((j) => j.kind !== "give" || j.id !== o.id);
  const tip =
    paid && o.id > 3 && o.time >= o.limit * 0.65 ? Math.round(s.rep) : 0;
  const fee = paid && staff ? (o.items[0] >= 3 ? 12 : 5) : 0;
  const extra = paid && s.owned.includes(6) ? 5 : 0;

  const amount = paid ? quote(o) : 0;
  if (paid) {
    const previousBonus = s.report.bonus;
    s.money += amount + tip + extra - fee;
    s.report.commission += fee;
    if (!staff) {
      s.report.streak++;
      s.report.best = Math.max(s.report.best, s.report.streak);
      if (!s.report.bonus && s.report.streak >= 5) {
        s.report.bonus = 45;
        s.money += 45;
        say(s, "¡5 ventas seguidas! +45 monedas");
      }
    }
    const reward = s.report.bonus - previousBonus;
    if (reward) s.rewardUntil = s.clock + 60;
    s.receipts = [
      {
        id: o.id,
        label: orderName(o),
        amount,
        cost: replacementCost(o),
        fee,
        extra,
        tip,
        reward,
        policy: o.policy,
        staff,
      },
      ...s.receipts,
    ].slice(0, 5);
    s.report.sales++;
    s.report.revenue += amount + tip + extra;
    s.report.tips += tip;
    s.report.branch += extra;
    if (staff) s.report.staff++;
    for (const n of o.items) s.report.units[n]++;
    if (tip && !staff && s.report.streak !== 5)
      say(s, "¡Atención rápida! +" + tip + " de propina");
    s.xp += 10 * o.items.length;
    s.sales++;
    s.rep = Math.min(5, s.rep + 0.25);
  } else {
    s.report.missed++;
    s.report.streak = 0;
    s.rep = Math.max(1, s.rep - 0.5);
    say(s, "Un cliente se fue · Conservas tus productos");
  }
  if (s.delay < 0)
    s.delay = Math.max(
      10,
      Math.round(
        prices[s.policy].delay * ((period(s).rush ? 20 : 58) + (3 - s.rep) * 9),
      ),
    );
  s.departed.push({
    id: o.id,
    slot: o.slot,
    life: 36,
    amount: amount + tip + extra - fee,
  });
  s.orders = s.orders.filter((a) => a.id !== o.id);
  if (s.lesson === 1 && paid) {
    s.lesson = 2;
    s.clock = 0;
    s.until = 0;
    const pair = customer(2, 1, [0, 1], 40),
      accessory = customer(3, 2, [2], 90);
    pair.time = pair.limit = 1800;
    accessory.time = accessory.limit = 1500;
    s.orders = [pair, accessory];
    s.delay = 300;
  } else if (s.lesson === 2 && o.id === 2) s.lesson = 3;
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
      if (freeStock(s, job.id) < 1) return;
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
    team: prev.team.map((a) => ({ ...a })),
    queue: [...prev.queue],
    hold: [...prev.hold],
    report: { ...prev.report, units: [...prev.report.units] },
    bag: [...prev.bag],
    stock: [...prev.stock],
    orders: prev.orders.map((o) => ({ ...o })),
    departed: prev.departed.map((o) => ({ ...o })),
  };
  const has = (n: number) => s.owned.includes(n);
  const p = products[i];
  if (action === "skip") {
    if (s.lesson === 1) {
      s.orders.push(customer(2, 1, [1], 0), customer(3, 2, [2], 0));
      s.clock = 0;
      s.until = 0;
    }
    s.lesson = 0;
    return s;
  }
  if (action === "visit") {
    if (i === 3 && s.lesson === 3) s.lesson = 4;
    if (i === 4 && s.lesson === 4) s.lesson = 0;
    return s;
  }
  if (s.lesson === 1 && action !== "tick" && action !== "walk") {
    if (action === "take" && (i !== 0 || s.bag.length || s.job)) return prev;
    if (action === "give" && !s.bag.includes(0)) return prev;
    if (action !== "give" && action !== "take") return prev;
  }
  if (action === "policy" && prices[i]) {
    s.policy = i;
  } else if (action === "buy" && p && i < 3 && s.money >= p.cost) {
    const count = pack(s.money, i);
    supply(s, i, count);
  } else if (action === "auto") {
    s.auto = !s.auto;
    restock(s);
  } else if (action === "hold" && (i === 0 || i === 1)) {
    s.hold[i] = !s.hold[i];
  } else if (action === "upgrade") {
    const u = upgrades[i];
    if (!u || has(i) || s.money < u.cost + 10) return prev;
    if (i === 4 && !has(1) && !has(2)) return prev;
    s.report.invested += u.cost;
    s.money -= u.cost;
    s.owned = [...s.owned, i];
    if (i === 5) {
      const destination = s.path[s.path.length - 1];
      s.pos = safePosition(s.pos, true);
      if (destination) s.path = route(s.pos, destination, true);
    }
    say(s, u.name + " · ¡Listo!");
  } else if (action === "return") {
    for (const n of s.bag) if (n < 3) s.stock[n]++;
    s.bag = [];
    s.queue = [];
    s.job = null;
    s.wait = 0;
    s.path = [];
  } else if (["walk", "take", "give"].includes(action)) {
    if (action === "walk" && point) {
      if (s.job || s.queue.length)
        say(s, "Ruta cancelada · Conservas la bolsa");
      s.queue = [];
      s.job = null;
      s.wait = 0;
      s.path = route(s.pos, point, has(5));
    } else if (action === "take" || action === "give") {
      const commands = pending(s);
      const planned = commands
        .filter((a) => a.kind === "take")
        .map((a) => a.id);
      const bag = [...s.bag, ...planned];
      if (action === "take") {
        if (!p || (i >= 3 && !has(i - 2))) return prev;
        if (bag.length >= capacity(s)) {
          say(s, "Bolsa llena · Entrega o devuelve productos");
          return s;
        }
        if (i < 3 && freeStock(s, i) <= copies(planned, i)) {
          say(s, "Sin unidades libres · Tienda");
          return s;
        }
        s.queue.push({ kind: "take", id: i });
      } else {
        const o = s.orders.find((a) => a.id === i && !a.entry);
        if (!o || assigned(s, o)) return prev;
        if (owner(s, i) !== -1) {
          say(s, "El equipo ya atiende este pedido");
          return s;
        }
        for (const j of commands)
          if (j.kind === "give") {
            for (const n of s.orders.find((a) => a.id === j.id)?.items || []) {
              const k = bag.indexOf(n);
              if (k >= 0) bag.splice(k, 1);
            }
          }
        if (!readyFor(bag, o.items)) {
          say(s, "Recoge " + o.items.map((n) => products[n].name).join(" + "));
          return s;
        }
        s.queue.push({ kind: "give", id: i });
      }
      s.notice = "";
      if (!s.job) {
        s.path = [];
        begin(s);
      }
    }
  } else if (action === "tick") {
    const learning = s.lesson === 1;
    s.clock++;
    s.departed = s.departed.filter((o) => --o.life > 0);
    for (const o of s.orders) {
      if (o.entry > 0) o.entry--;
      else if (!learning && --o.time <= 0) finish(s, o, false);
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

    if (learning) return s;
    begin(s);
    work(s, 0);
    work(s, 1);
    if (s.clock % 60 === 0) restock(s);
    if (--s.delay <= 0) invite(s);
    if (s.clock % shiftTicks === 0) {
      s.previous = s.report;
      s.report = report();
      say(
        s,
        "Día " + period(s).day + " · " + s.previous.sales + " ventas ayer",
      );
    }
  }
  return s;
}
export function balance(r: State["report"]) {
  return r.revenue + r.bonus - r.cost - r.commission - r.invested;
}
