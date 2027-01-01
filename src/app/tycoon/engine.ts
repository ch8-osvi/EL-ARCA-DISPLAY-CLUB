export type Point = { x: number; y: number };
export const products = [
  {
    name: "Tukola",
    art: "tukola",
    station: "fridge",
    cost: 10,
    price: 25,
    x: 65,
    y: 200,
  },
  {
    name: "Pelly",
    art: "pelly",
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
  {
    name: "Agua Ciego Montero",
    art: "agua",
    station: "fridge",
    cost: 6,
    price: 16,
    x: 65,
    y: 200,
  },
  {
    name: "Cerveza Cristal",
    art: "cristal",
    station: "fridge",
    cost: 14,
    price: 32,
    x: 65,
    y: 200,
  },
];
export function artSrc(name: string) {
  const vector = [
    "tukola",
    "pelly",
    "charger",
    "cable",
    "mica",
    "agua",
    "cristal",
  ].includes(name);
  return "/elarcagame/" + name + (vector ? ".svg" : ".webp");
}
export const services = ["Pantalla", "Puerto", "Batería", "SIM virtual"];
export const families = ["Redmi 9A", "Samsung Galaxy A12", "iPhone 11"];
export const categories = ["Funda", "Cable", "Mica"];
export const styles = [
  ["Transparente", "Antigolpes", "Silicona"],
  ["Lightning", "micro-USB (V8)", "USB-C (tipo C)"],
  ["Cristal templado", "Hidrogel mate", "Acrílico antiespía"],
];
// Names are order labels only. Connectors are never inferred from a handset.
export const catalog = categories.flatMap((category, group) =>
  styles[group].flatMap((style, design) =>
    (group === 1 ? [""] : families).map((phone, m) => {
      const variant =
        group === 1 ? style : style[0].toLowerCase() + style.slice(1);
      return {
        group,
        design,
        phone,
        style,
        name: category + " " + variant + (phone ? " para " + phone : ""),
        cost:
          [
            [15, 20, 16],
            [18, 12, 15],
            [12, 14, 18],
          ][group][design] + m,
        price:
          [
            [38, 46, 40],
            [44, 32, 38],
            [32, 36, 43],
          ][group][design] +
          m * 2,
      };
    }),
  ),
);
export function skuFor(o: Order) {
  const m = Math.floor(o.id / 3) % 3;
  return o.sku ?? [m, 9 + m, 12 + m][o.id % 3];
}
export function retail(sku: number, policy: number) {
  return Math.round(catalog[sku].price * prices[policy].price);
}
// A bag slot reserves one unit of rack capacity. The exact item is picked at checkout.
const mix = [
  1, 11, 15, 5, 9, 13, 6, 10, 20, 0, 16, 8, 12, 3, 19, 7, 14, 4, 17, 2, 18,
];
function assortment(count: number, orders: Order[] = []) {
  const bins = catalog.map(() => 0);
  for (const o of orders) {
    const n = Math.min(count, copies(o.items, 2));
    bins[skuFor(o)] += n;
    count -= n;
  }
  mix.forEach(
    (sku, i) =>
      (bins[sku] +=
        Math.floor(count / mix.length) + Number(i < count % mix.length)),
  );
  return bins;
}
export function rackFree(s: State, sku: number) {
  return (
    s.bins[sku] -
    s.orders.reduce(
      (sum, o) => sum + (skuFor(o) === sku ? copies(o.items, 2) : 0),
      0,
    )
  );
}
function availableSku(s: State, count: number) {
  for (let k = 0; k < mix.length; k++) {
    const sku = mix[(s.next * 5 + k) % mix.length];
    if (rackFree(s, sku) >= count) return sku;
  }
  return -1;
}
function fillRack(s: State, count: number) {
  for (let j = 0; j < count; j++) {
    s.bins[mix[s.cursor]]++;
    s.cursor = (s.cursor + 1) % mix.length;
  }
}
export const parts = services.flatMap((name, kind) =>
  families.map((family, m) => ({
    kind,
    family,
    name: name + " · " + family,
    cost: [26, 14, 19, 9][kind] + m * 2,
    price: [95, 68, 82, 57][kind] + m * 5,
  })),
);
export function partPrice(index: number, policy: number) {
  return Math.round(parts[index].price * prices[policy].price);
}
export function technical(n: number) {
  return n === 3 || n === 4;
}
export function market(s: State) {
  return [
    0,
    1,
    2,
    ...(s.sales >= 3 ? [5] : []),
    ...(s.owned.includes(8) ? [6] : []),
  ];
}
export function remaining(s: State, n: number) {
  return s.parts[n] - s.orders.filter((o) => o.part === n).length;
}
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
  return o.part !== undefined
    ? partPrice(o.part, o.policy)
    : o.items.reduce(
        (sum, n) =>
          sum +
          (n === 2 && !o.legacyPrice
            ? retail(skuFor(o), o.policy)
            : price(n, o.policy)),
        0,
      );
}
export const upgrades = [
  { name: "Bolsa grande · 8 unidades", cost: 85 },
  { name: "Taller EL ARCA", cost: 180 },
  { name: "Estación CNC", cost: 290 },
  { name: "Contratar dependiente", cost: 240 },
  { name: "Contratar técnico", cost: 320 },
  { name: "Ampliar el mostrador", cost: 400 },
  { name: "Sucursal de Jagua", cost: 560 },
  { name: "Vitrina iluminada · +10 % de paciencia", cost: 100 },
  { name: "Nevera doble · Cristal y 3 Tukolas", cost: 90 },
  { name: "Jardín interior · +1 de propina rápida", cost: 120 },
  { name: "Almacén · 5 de cada artículo", cost: 145 },
  { name: "Generador · mantiene el taller en apagones", cost: 135 },
  { name: "Kit de precisión · +5 en trabajos manuales", cost: 210 },
];
export const key = "arca.tycoon.v2";
export const slots = [230, 165, 100, 50];
export type Order = {
  retried?: boolean;
  role?: "express" | "urgent" | "trade" | "regular" | "screen";
  prepared?: number;
  part?: number;
  sku?: number;
  legacyPrice?: boolean;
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
  return o.part !== undefined
    ? parts[o.part].cost
    : o.items.reduce(
        (sum, n) =>
          sum +
          (n === 2 && !o.legacyPrice
            ? catalog[skuFor(o)].cost
            : products[n].cost),
        0,
      );
}
export function orderName(o: Order) {
  return o.part !== undefined
    ? parts[o.part].name
    : o.items
        .map((n) => (n === 2 ? catalog[skuFor(o)].name : products[n].name))
        .join(" + ");
}
type Receipt = {
  reaction?: string;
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
    visits: Array<number>(8).fill(0),
    prep: 0,
    outage: 0,
    shipment: 0,
    delivery: null as null | {
      product: number;
      size: number;
      due: number;
      id: number;
    },
    seed: 20261229,
    volume: 60,
    challenge: 0,
    crafts: 0,
    drills: 0,
    skill: 1,
    showClose: true,
    chapter: 0,
    outfit: 0,
    eventStatus: 0,
    activeEvent: 0,
    eventCount: 0,
    eventsWon: 0,
    tier: 0,
    claimed: false,
    daysWon: 0,
    streakPaid: false,
    shipped: 0,
    port: 0,
    totalShips: 0,
    manifest: [0, 0, 0],
    branchCash: 0,
    priority: [0, 0],
    decision: 0,
    banner: "",
    launches: [] as number[],
    lesson: guided ? 1 : 0,
    receipts: [] as Receipt[],
    rewardUntil: 0,
    policy: 1,
    money: 100,
    xp: 0,
    sales: 0,
    rep: 3,
    stock: [5, 5, 5, 0, 0, 4, 0],
    bins: assortment(5),
    cursor: 5,
    parts: parts.map(() => 1),
    serial: 0,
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
      reaction: string;
      tip: number;
      streak: number;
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
        bins: assortment(v.level > 2 ? v.stock[2] : 5),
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
          4,
          0,
        ],
      };
    }
    if (
      v.version === 2 &&
      [5, 7].includes(v.stock.length) &&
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
          o.part === undefined ||
          (Number.isInteger(o.part) &&
            parts[o.part] &&
            o.items.length === 1 &&
            o.items[0] === 3),
      ) &&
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
        ...(o.items.includes(2)
          ? {
              sku:
                Number.isInteger(o.sku) && catalog[o.sku!]
                  ? o.sku
                  : skuFor({ ...o, sku: undefined }),
              legacyPrice: !v.bins || !!o.legacyPrice,
            }
          : {}),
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
            (n: number) => technical(n) || v.stock[n] >= copies(o.items, n),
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
        visits: s.visits.map((_, i) =>
          Number.isSafeInteger(v.visits?.[i]) && v.visits[i] >= 0
            ? v.visits[i]
            : 0,
        ),
        delivery:
          v.delivery &&
          [0, 1, 5, 6].includes(v.delivery.product) &&
          [0, 1, 2].includes(v.delivery.size) &&
          Number.isSafeInteger(v.delivery.due) &&
          v.delivery.id === v.shipment &&
          Number.isSafeInteger(v.shipment)
            ? v.delivery
            : null,
        stock:
          v.stock.length === 5
            ? [...v.stock, 4, v.owned.includes(8) ? 3 : 0]
            : v.stock,
        parts: parts.map((_, n) =>
          Math.max(
            orders.filter((o: Order) => o.part === n).length,
            Number.isSafeInteger(v.parts?.[n]) ? v.parts[n] : 1,
          ),
        ),
        serial: Number.isSafeInteger(v.serial) && v.serial >= 0 ? v.serial : 0,
        drills: Number.isSafeInteger(v.drills) && v.drills >= 0 ? v.drills : 0,
        skill:
          v.skill === 0
            ? 0
            : v.skill === 2 && (v.crafts || 0) + (v.drills || 0) >= 3
              ? 2
              : 1,
        showClose: v.showClose !== false,
        streakPaid: v.streakPaid ?? v.report?.bonus >= 45,
        challenge: 0,
        lesson: [1, 2, 3, 4].includes(v.lesson) ? v.lesson : 0,
        receipts: Array.isArray(v.receipts)
          ? v.receipts.slice(0, 5).map((r: Receipt) => ({
              ...r,
              label: String(r.label)
                .replaceAll("Faro 0,0", "Cristal")
                .replaceAll("Refresco", "Tukola")
                .replaceAll("Agua Perla", "Agua Ciego Montero")
                .replaceAll("Confitura", "Pelly")
                .replaceAll("Sol S2", families[0])
                .replaceAll("Coral C4", families[1])
                .replaceAll("Bahía B7", families[2]),
            }))
          : [],
        pos: safePosition(v.pos, v.owned.includes(5)),
        orders,
        policy: prices[v.policy] ? v.policy : 1,
        team,
        report: {
          ...report(),
          ...v.report,
          units: report().units.map((_, i) => v.report?.units?.[i] ?? 0),
        },
        queue: [],
        path: [],
        job: null,
        wait: 0,
        departed: [],
      } as State;
      const count =
        loaded.stock[2] + copies(loaded.bag, 2) + loaded.manifest[2];
      if (
        !Array.isArray(v.bins) ||
        v.bins.length !== catalog.length ||
        !loaded.bins.every(
          (n, i) =>
            Number.isSafeInteger(n) && n >= 0 && rackFree(loaded, i) >= 0,
        ) ||
        loaded.bins.reduce((a, b) => a + b, 0) !== count
      )
        loaded.bins = assortment(count, orders);
      if (
        !Number.isInteger(loaded.cursor) ||
        loaded.cursor < 0 ||
        loaded.cursor >= mix.length
      )
        loaded.cursor = 5;
      // Rebuild paths from the map, never replay coordinates or payments from storage.
      const steps = [v.job, ...(Array.isArray(v.queue) ? v.queue : [])]
        .filter(Boolean)
        .slice(0, 12);
      const active = orders.find((o: Order) => o.id === v.challenge);
      if (
        active &&
        challengeKind(active) >= 2 &&
        owner(loaded, active.id) < 0 &&
        readyFor(loaded.bag, active.items)
      ) {
        loaded.challenge = active.id;
        loaded.queue = steps.filter(
          (j: Job) => j.kind === "take" || j.kind === "give",
        );
        return loaded;
      }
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
    quality: 0,
    waitPenalty: 0,
    happy: 0,
    goalPaid: false,
    eventWon: false,
    staff: 0,
    commission: 0,
    streak: 0,
    best: 0,
    bonus: 0,
    units: products.map(() => 0),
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
  if (i === 2) fillRack(s, count);
  if (special(s, 4)) progress(s, count);
}
function restock(s: State) {
  if (!s.auto) return;
  for (const i of market(s).sort((a, b) => unclaimed(s, a) - unclaimed(s, b))) {
    if (unclaimed(s, i) > 1) continue;
    const count = Math.min(5, Math.floor((s.money - 20) / products[i].cost));
    if (count > 0) {
      supply(s, i, count);
      if (s.clock >= s.until)
        say(s, "Reposición · +" + count + " " + products[i].name);
      return;
    }
  }
  if (s.owned.includes(1)) {
    const n = s.parts.findIndex(
      (qty, k) => qty === 0 && s.money >= parts[k].cost + 20,
    );
    if (n >= 0) buyPart(s, n);
  }
}
function buyPart(s: State, n: number) {
  if (!s.owned.includes(1) || !parts[n] || s.money < parts[n].cost) return;
  s.money -= parts[n].cost;
  s.report.cost += parts[n].cost;
  s.parts[n]++;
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
        for (const n of s.orders.find(
          (o) => o.id === j.id && o.prepared === undefined,
        )?.items ?? []) {
          const k = reserved.indexOf(n);
          if (k >= 0) reserved.splice(k, 1);
        }
      }
    }
    const candidates = s.orders
      .filter(
        (o) =>
          !o.entry &&
          o.prepared === undefined &&
          owner(s, o.id) < 0 &&
          !assigned(s, o) &&
          technical(o.items[0]) === (index === 1),
      )
      .sort((l, r) => {
        const priority = s.priority[index];
        const rank = (o: Order) =>
          priority === 1
            ? -quote(o)
            : priority === 2
              ? index === 1
                ? Number(o.items[0] !== 3)
                : o.items.length
              : 0;
        return rank(l) - rank(r) || l.time - r.time;
      });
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
            technical(n) ||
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
    for (const i of o.items) if (!technical(i)) s.stock[i]--;
    finish(s, o, true, true);
  }
}
export const finishes = ["Casa", "Galería", "Gran Salón"];
export function fitout(s: State) {
  const count = s.owned.filter((n) =>
    [1, 2, 5, 7, 8, 9, 10, 11, 12].includes(n),
  ).length;
  return {
    count,
    stage:
      count >= 5 && period(s).day >= 4 && s.sales >= 40
        ? 2
        : count >= 2
          ? 1
          : 0,
  };
}
export const sizes = [5, 10, 20];
export function lot(i: number, size: number) {
  const quantity = sizes[size],
    list = products[i].cost * quantity;
  const saving = Math.floor(list * [0.1, 0.15, 0.2][size]);
  return {
    i,
    size,
    quantity,
    saving,
    total: list - saving,
    wait: [360, 900, 1800][size],
  };
}
export function lowPower(s: State) {
  return s.outage > s.clock && !s.owned.includes(11);
}
export function service(o: Order) {
  if (o.prepared !== undefined)
    return ["Cita lista", "Ya volví. Toca mi pedido para entregar.", "✓"];
  switch (o.role) {
    case "express":
      return ["Apurado", "¡Salgo para el Prado! +3 si llegas rápido.", "⚡"];
    case "urgent":
      return [
        "Reparación urgente",
        "Me espera la guagua. +6 por rapidez.",
        "⚡",
      ];
    case "trade":
      return [
        o.items.includes(2) ? "Técnico mayorista" : "Mayorista",
        o.items.includes(2)
          ? "Para el taller del barrio. +5 si vas rápido."
          : "Para el equipo del muelle. +5 por rapidez.",
        "×" + o.items.length,
      ];
    case "regular":
      return ["Habitual", "Ya me conoces. Hoy tengo un rato más.", "♥"];
    case "screen":
      return [
        "Feria de micas",
        "Para el paseo por el Malecón. +4 por rapidez.",
        "✦",
      ];
    default:
      return [neighbor(o.id)[1], neighbor(o.id)[2], ""];
  }
}
export function due(s: State, o: Order) {
  return (
    quote(o) +
    (o.prepared !== undefined
      ? o.prepared + 6 + (s.owned.includes(12) ? 5 : 0)
      : 0)
  );
}
export function canDeliver(s: State, o: Order) {
  return o.prepared !== undefined || readyFor(s.bag, o.items);
}
export function appointment(s: State, o: Order) {
  return (
    o.part !== undefined &&
    o.role !== "urgent" &&
    !s.orders.some((v) => v.prepared !== undefined)
  );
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
  const part = parts
    .map(
      (_, n) =>
        ((s.serial % 4) * 3 +
          Math.floor(s.serial / 4) +
          n * 3 +
          Math.floor(n / 4)) %
        12,
    )
    .find((n) => remaining(s, n) > 0);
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
    ...(s.owned.includes(1) && part !== undefined ? [[3]] : []),
    ...(s.owned.includes(2) ? [[4]] : []),
  ];
  if (s.sales >= 3) {
    pool.push([5], [5, 1]);
    if (!rush || special(s, 3)) pool.push([5], [0, 5]);
  }
  if (s.owned.includes(8)) {
    pool.push([6], [6, 1]);
    if (period(s).name === "Tarde" || special(s, 7))
      pool.push([6], [6, 0], [6, 1]);
  }
  if (special(s, 0)) pool.push([0, 1, 0], [0, 1, 2]);
  const peak = rush || special(s, 5);
  if (s.sales >= 8 && (peak || special(s, 2))) pool.push([0, 1, 5], [1, 2, 5]);
  if (s.sales >= 18 && special(s, 2)) pool.push([2, 2, 1]);
  const micaDay = period(s).day % 3 === 2 && s.sales >= 5;
  const mica = micaDay
    ? catalog.findIndex((a, i) => a.group === 2 && rackFree(s, i) > 0)
    : -1;
  if (mica >= 0) pool.push([2], [1, 2]);
  const single = availableSku(s, 1),
    double = availableSku(s, 2);
  const available = pool.filter(
    (list) =>
      (!lowPower(s) || !technical(list[0])) &&
      (!list.includes(2) || (copies(list, 2) > 1 ? double : single) >= 0) &&
      list.every((n) => technical(n) || unclaimed(s, n) >= copies(list, n)),
  );
  if (!available.length) {
    s.delay = 20;
    return;
  }
  const id = s.next++;
  const preferred = available.filter((list) =>
    special(s, 0)
      ? list.length === 3
      : special(s, 5)
        ? list.length > 1
        : mica >= 0 && !s.eventStatus
          ? list.includes(2)
          : special(s, 2)
            ? list.length > 1
            : special(s, 3)
              ? list.includes(0) || list.includes(5)
              : special(s, 7)
                ? list.includes(1)
                : false,
  );
  const choices = preferred.length && id % 3 !== 0 ? preferred : available;
  // A new workstation gets a first commission. Regulars then prefer their specialty.
  const taste = [0, -1, 2, 1, 3, 0, -1, 4][(id - 1) % 8];
  const favorites = choices.filter((list) =>
    taste === -1 ? list.length === 2 : list.includes(taste),
  );
  const selection =
    favorites.length && Math.floor(id / 8) % 2 === 0 ? favorites : choices;
  const debut = lowPower(s) ? 0 : s.launches[0];
  const items =
    debut && s.owned.includes(debut - 2) && (debut !== 3 || part !== undefined)
      ? [debut]
      : selection[(id * 13 + s.clock) % selection.length];
  if (debut) s.launches = s.launches.slice(1);
  const o = customer(id, slot, items, 40);
  if (items.includes(2))
    o.sku = copies(items, 2) > 1 ? double : mica >= 0 ? mica : single;
  if (s.sales >= 5) {
    if (items[0] === 3 && id % 3 === 0) o.role = "urgent";
    else if (items.includes(2) && o.sku === mica) o.role = "screen";
    else if (items.length >= 3 || (special(s, 2) && items.length > 1))
      o.role = "trade";
    else if (!technical(items[0]) && items.length === 1 && id % 3 === 0)
      o.role = "express";
    else if (s.visits[(id - 1) % 8] >= 2) o.role = "regular";
  }
  if (items[0] === 3) {
    o.part = part;
    s.serial = (s.serial + 1) % 12;
  }
  o.limit = o.time = technical(items[0])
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
  o.time = o.limit = Math.round(
    o.time *
      prices[s.policy].patience *
      (s.owned.includes(7) ? 1.1 : 1) *
      (s.decision === 1 ? 1.15 : 1) *
      (o.role === "urgent" || o.role === "express"
        ? 0.8
        : o.role === "regular"
          ? 1.18
          : o.role === "trade"
            ? 1.25
            : 1) *
      (s.prep === (technical(items[0]) ? 2 : 1) ? 1.12 : 1),
  );
  if (s.sales < 5 && s.clock < 1200) o.limit = o.time = Math.max(o.time, 1200);
  s.orders.push(o);
  s.delay = Math.round(
    prices[s.policy].delay *
      (special(s, 5) || s.decision === 2 ? 0.7 : 1) *
      ((rush ? 52 : 103) + ((id * 17) % 36) + (3 - s.rep) * 12),
  );
}

function finish(s: State, o: Order, paid: boolean, staff = false, quality = 0) {
  if (!s.orders.some((a) => a.id === o.id)) return;
  const a = s.team.find((a) => a.order === o.id);
  if (a) {
    a.order = 0;
    a.path = [];
    a.wait = 0;
  }
  s.queue = s.queue.filter((j) => j.kind !== "give" || j.id !== o.id);
  const tip =
    paid && o.id > 3 && o.time >= o.limit * 0.65
      ? Math.round(s.rep) +
        Number(s.owned.includes(9)) +
        (o.role === "urgent"
          ? 6
          : o.role === "express"
            ? 3
            : o.role === "trade"
              ? 5
              : o.role === "screen"
                ? 4
                : 0)
      : 0;
  const fee = paid && staff ? (technical(o.items[0]) ? 12 : 5) : 0;
  const extra = paid
    ? (o.prepared !== undefined ? 6 : 0) +
      quality +
      (quality && s.owned.includes(12) ? 5 : 0)
    : 0;

  const amount = paid ? quote(o) : 0;
  if (paid) {
    if (o.part !== undefined) s.parts[o.part]--;
    if (o.items.includes(2)) s.bins[skuFor(o)] -= copies(o.items, 2);
    const previousBonus = s.report.bonus;
    s.money += amount + tip + extra - fee;
    s.report.commission += fee;
    if (!staff) {
      s.report.streak++;
      s.report.best = Math.max(s.report.best, s.report.streak);
      if (!s.streakPaid && s.report.streak >= 5) {
        s.streakPaid = true;
        s.banner = "¡5 ventas seguidas! +45";
        s.report.bonus += 45;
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
        reaction: reaction(o, quality, paid),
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
    s.visits = [...s.visits];
    s.visits[(o.id - 1) % 8]++;
    if (o.time >= o.limit * 0.35 || quality >= 5) s.report.happy++;
    s.report.revenue += amount + tip + extra;
    s.report.tips += tip;
    s.report.quality += extra;
    // A late delivery reduces the experience score only, never the agreed price.
    s.report.waitPenalty += Math.max(
      0,
      Math.round(30 * (1 - o.time / o.limit)) - quality,
    );
    if (staff) s.report.staff++;
    for (const n of o.items) s.report.units[n]++;
    if (tip && !staff && s.report.streak !== 5)
      say(s, "¡Atención rápida! +" + tip + " de propina");
    s.xp += 10 * o.items.length;
    s.sales++;
    if (s.eventStatus === 1)
      progress(
        s,
        [
          1,
          Number(!staff && o.time >= o.limit / 2),
          Number(o.items.length > 1),
          copies(o.items, 0) + copies(o.items, 5),
          0,
          1,
          1,
          copies(o.items, 1),
        ][s.activeEvent],
      );
    if (s.decision === 2 && s.report.sales === 10) prize(s, 45, "Reto de Beto");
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
    reaction: reaction(o, quality, paid),
    tip,
    streak: staff ? 0 : s.report.streak,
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
    if (!technical(job.id)) {
      if (freeStock(s, job.id) < 1) return;
      s.stock[job.id]--;
    }
    s.bag.push(job.id);
    say(s, products[job.id].name + " · Toca otro producto o un pedido");
  } else {
    const o = s.orders.find((a) => a.id === job.id);
    if (o?.prepared !== undefined) {
      s.crafts++;
      finish(s, o, true, false, o.prepared);
    } else if (o && readyFor(s.bag, o.items)) {
      if (challengeKind(o) >= 2) s.challenge = o.id;
      else completeSale(s, o);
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
    parts: [...prev.parts],
    bins: [...prev.bins],
    orders: prev.orders.map((o) => ({ ...o })),
    departed: prev.departed.map((o) => ({ ...o })),
  };
  const has = (n: number) => s.owned.includes(n);
  const p = products[i];
  if (s.challenge) {
    const o = s.orders.find((a) => a.id === s.challenge);
    if (action === "retry" && o) {
      o.retried = true;
      return s;
    }
    if (action === "cancel") {
      s.challenge = 0;
      s.queue = [];
      say(s, "Encargo pendiente · Conservas la bolsa");
      return s;
    }
    if (
      (action !== "resolve" && action !== "book") ||
      !o ||
      !readyFor(s.bag, o.items) ||
      ![0, 5, 12].includes(i)
    )
      return prev;
    s.challenge = 0;
    if (action === "book") {
      if (!appointment(s, o) || ![5, 12].includes(i)) return prev;
      s.bag.splice(s.bag.indexOf(3), 1);
      o.prepared = o.retried ? 5 : i;
      o.entry = 340;
      say(s, "Cita en 17 s · Entrega al volver · +6");
      begin(s);
      return s;
    }
    completeSale(
      s,
      o,
      challengeKind(o) === 2 ? 0 : o.retried ? Math.min(5, i) : i,
    );
    begin(s);
    return s;
  }
  if (
    action === "skill" &&
    [0, 1, 2].includes(i) &&
    (i !== 2 || hardReady(s))
  ) {
    s.skill = i;
    return s;
  }
  if (action === "drill") {
    s.drills++;
    return s;
  }
  if (action === "summary") {
    s.showClose = !s.showClose;
    return s;
  }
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
  if (action === "lot") {
    const product = Math.floor(i / 3),
      size = i % 3;
    if (
      !Number.isInteger(i) ||
      s.delivery ||
      !market(s).includes(product) ||
      product === 2
    )
      return prev;
    const info = lot(product, size);
    if (s.money < info.total) return prev;
    s.delivery = { product, size, due: s.clock + info.wait, id: ++s.shipment };
    s.report.cost += info.total;
    s.money -= info.total;
    if (special(s, 4)) progress(s, info.quantity);
    return s;
  }
  if (action === "receive") {
    const d = s.delivery;
    if (!d || d.id !== i || s.clock < d.due) return prev;
    s.stock[d.product] += sizes[d.size];
    s.delivery = null;
    say(s, "En estante · +" + sizes[d.size] + " " + products[d.product].name);
    return s;
  }
  if (action === "single" && market(s).includes(i) && i !== 2) {
    supply(s, i, 1);
    return s;
  }
  if (
    action === "prepare" &&
    !s.prep &&
    [1, 2].includes(i) &&
    s.clock % shiftTicks < 1200
  ) {
    s.prep = i;
    return s;
  }
  if (action === "eco" && !s.eventStatus && eventIndex(s) === 6) {
    s.eventStatus = 1;
    s.activeEvent = 6;
    s.outage = s.clock + 500;
    return s;
  }
  if (
    action === "event" &&
    !s.eventStatus &&
    (eventIndex(s) !== 6 || has(11))
  ) {
    s.eventStatus = 1;
    s.activeEvent = eventIndex(s);
  } else if (action === "tier" && !s.claimed && [0, 1, 2].includes(i))
    s.tier = i;
  else if (
    action === "claim" &&
    !s.claimed &&
    daily(s).value >= daily(s).target
  ) {
    s.claimed = true;
    prize(s, daily(s).reward, "Objetivo");
  } else if (
    action === "choice" &&
    period(s).day % 2 === 0 &&
    !s.decision &&
    [1, 2].includes(i)
  ) {
    s.decision = i;
    if (i === 2 && s.report.sales >= 10) prize(s, 45, "Reto de Beto");
  } else if (action === "story") {
    const m = mission(s);
    if (m && m[2] >= m[3]) {
      s.chapter++;
      prize(s, 25, m[4]);
    }
  } else if (
    action === "outfit" &&
    [0, 1, 2].includes(i) &&
    s.chapter >= i * 2 - 1
  )
    s.outfit = i;
  else if (action === "priority" && [0, 1].includes(i) && has(3 + i)) {
    s.priority = [...s.priority];
    s.priority[i] = (s.priority[i] + 1) % 3;
  } else if (
    action === "port" &&
    has(6) &&
    !s.manifest.some(Boolean) &&
    s.shipped < 3
  ) {
    s.port = (s.port + 1) % 3;
  } else if (
    action === "load" &&
    has(6) &&
    s.shipped < 3 &&
    [0, 1, 2].includes(i) &&
    spare(s, i) > 0 &&
    s.manifest[i] < cargo(s).needs[i]
  ) {
    s.manifest = [...s.manifest];
    s.manifest[i]++;
    s.stock[i]--;
  } else if (action === "unload" && has(6)) {
    s.manifest.forEach((count, n) => (s.stock[n] += count));
    s.manifest = [0, 0, 0];
  } else if (action === "dispatch" && has(6) && s.shipped < 3) {
    const c = cargo(s);
    if (!s.manifest.every((v, n) => v === c.needs[n])) return prev;
    for (let n = 0; n < s.manifest[2]; n++) {
      const sku = availableSku(s, 1);
      if (sku < 0) return prev;
      s.bins[sku]--;
    }
    s.manifest = [0, 0, 0];
    s.shipped++;
    s.port = 0;
    s.totalShips++;
    s.money += c.pay;
    s.report.revenue += c.pay;
    s.report.branch += c.pay;
    s.branchCash += c.pay;
    if (s.shipped === 3) prize(s, 40, "Ruta de Jagua");
  } else if (
    action === "policy" &&
    prices[i] &&
    (s.sales >= 2 || s.policy !== 1)
  ) {
    s.policy = i;
  } else if (action === "variant" && Number.isInteger(i) && catalog[i]) {
    const cost = catalog[i].cost;
    if (s.money < cost) return prev;
    s.money -= cost;
    s.report.cost += cost;
    s.stock[2]++;
    s.bins[i]++;
    if (special(s, 4)) progress(s, 1);
  } else if (action === "part") {
    buyPart(s, i);
  } else if (
    action === "buy" &&
    p &&
    market(s).includes(i) &&
    s.money >= p.cost
  ) {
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
    if (i === 1 || i === 2) {
      s.launches = [...s.launches, i + 2];
      s.delay = Math.min(s.delay, 40);
    }
    if (i === 8) {
      s.stock[0] += 3;
      s.stock[6] += 3;
    }
    if (i === 10) fillRack(s, 5);
    if (i === 10) for (let n = 0; n < 3; n++) s.stock[n] += 5;
    if (i === 5) {
      const destination = s.path[s.path.length - 1];
      s.pos = safePosition(s.pos, true);
      if (destination) s.path = route(s.pos, destination, true);
    }
    say(s, u.name + " · ¡Listo!");
  } else if (action === "return") {
    for (const n of s.bag) if (!technical(n)) s.stock[n]++;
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
        if (!p || (technical(i) ? !has(i - 2) : !market(s).includes(i)))
          return prev;
        if (bag.length >= capacity(s)) {
          say(s, "Bolsa llena · Entrega o devuelve productos");
          return s;
        }
        if (!technical(i) && freeStock(s, i) <= copies(planned, i)) {
          say(s, "Sin unidades libres · Almacén");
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
            for (const n of s.orders.find(
              (a) => a.id === j.id && a.prepared === undefined,
            )?.items || []) {
              const k = bag.indexOf(n);
              if (k >= 0) bag.splice(k, 1);
            }
          }
        if (o.prepared === undefined && !readyFor(bag, o.items)) {
          say(s, "Recoge " + orderName(o));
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
    if (s.delivery?.due === s.clock)
      say(s, "¡Llegó el lote! Toca la caja de la entrada");

    s.departed = s.departed.filter((o) => --o.life > 0);
    for (const o of s.orders) {
      if (o.entry > 0) {
        o.entry--;
        if (!o.entry && o.prepared !== undefined)
          say(s, "Cita lista · Toca el pedido #" + o.id + " para cobrar");
      } else if (o.prepared !== undefined) continue;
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
        s.wait = s.back && technical(s.job.id) ? 14 : 6;
      } else if (--s.wait === 0) arrive(s);
    }

    if (learning) return s;
    if (!s.challenge) {
      begin(s);
      work(s, 0);
      work(s, 1);
      if (s.clock % 60 === 0) restock(s);
      if (--s.delay <= 0) invite(s);
    }
    if (s.clock % shiftTicks === 0) closeDay(s);
  }
  return s;
}
function closeDay(s: State) {
  s.manifest.forEach((count, n) => (s.stock[n] += count));
  s.manifest = [0, 0, 0];
  s.report.goalPaid = s.claimed;
  s.report.eventWon = s.eventStatus === 2;
  s.daysWon = s.claimed ? s.daysWon + 1 : 0;
  s.claimed = false;
  s.streakPaid = false;
  s.eventStatus = 0;
  s.eventCount = 0;
  s.shipped = 0;
  s.port = 0;
  s.branchCash = 0;
  s.decision = 0;
  s.prep = 0;
  s.outage = 0;
  s.previous = s.report;
  s.report = report();
  say(s, "Día " + period(s).day + " · " + s.previous.sales + " ventas ayer");
}
export function balance(r: State["report"]) {
  return r.revenue + r.bonus - r.cost - r.commission - r.invested;
}

export const festivals = [
  [
    "Envío masivo",
    "Completa tres ventas para el ferry. Llegarán paquetes triples si hay existencias.",
    3,
    35,
  ],
  [
    "Visita VIP",
    "Atiende personalmente dos pedidos rápidos antes de media paciencia.",
    2,
    42,
  ],
  [
    "Mayorista",
    "Prepara dos pedidos dobles. Llegarán más combinaciones.",
    2,
    44,
  ],
  [
    "Calor en el Prado",
    "Sirve cuatro Tukolas o aguas Ciego Montero. Aumenta la demanda de bebidas.",
    4,
    38,
  ],
  [
    "Proveedor del puerto",
    "Compra cinco unidades. El proveedor devuelve 15 al completar el lote.",
    5,
    15,
  ],
  [
    "Hora punta",
    "Despacha cinco pedidos. Llegan más combos y las visitas se adelantan un 30 %.",
    5,
    50,
  ],
  [
    "Apagón",
    "Completa tres ventas. En ahorro, durante 25 s entran solo pedidos de Market y accesorios. Las citas siguen activas.",
    3,
    55,
  ],
  [
    "Fiesta del barrio",
    "Vende tres bolsas de Pelly para la verbena. Aumentan los pedidos de Pelly.",
    3,
    37,
  ],
] as const;
export function eventIndex(s: State, day = period(s).day) {
  const block = Math.floor((day - 1) / 8);
  return (
    ((day - 1) * (1 + 2 * ((s.seed + block) % 4)) + s.seed + 3 + block * 3) % 8
  );
}
export const neighbors = [
  ["Lía", "Habitual", "¡Un respiro antes del paseo por el Prado!", "Tukola"],
  ["Tato", "Mayorista", "La lancha de Jagua sale en un rato.", "Combos"],
  ["Mar", "Técnica", "Que encaje bien, lo llevo al muelle.", "Accesorios"],
  [
    "Beto",
    "Rival",
    "¡En mi tienda la cola es más larga! ¿Eso cuenta?",
    "Pelly",
  ],
  ["Ada", "Técnica", "En Punta Gorda apreciamos un buen acabado.", "Taller"],
  ["Félix", "Habitual", "Traje a mis vecinos de la bahía.", "Tukola"],
  ["Nina", "Mayorista", "Hoy hay función en el Terry. ¡Lleno total!", "Combos"],
  ["Leo", "Técnico", "Quiero grabar el perfil de la bahía.", "CNC"],
];
export function neighbor(id: number) {
  return neighbors[(id - 1) % neighbors.length];
}
export function daily(s: State) {
  const kind = (period(s).day - 1) % 4;
  const values = [
    s.report.sales - s.report.staff,
    s.report.units.reduce((a, b) => a + b, 0),
    s.report.best,
    s.report.revenue,
  ];
  const targets = [
    [3, 6, 10],
    [6, 12, 20],
    [2, 4, 7],
    [150, 300, 500],
  ];
  return {
    label: ["Ventas de Noé", "Unidades vendidas", "Racha personal", "Ingresos"][
      kind
    ],
    value: values[kind],
    target: targets[kind][s.tier],
    reward: [20, 45, 80][s.tier] + Math.min(5, s.daysWon) * 4,
  };
}
export function special(s: State, n: number) {
  return s.eventStatus === 1 && s.activeEvent === n;
}
export function cargo(s: State) {
  const route = (period(s).day + s.shipped + s.port) % 3;
  const orders = [
    [2, 1, 0],
    [0, 1, 1],
    [1, 0, 2],
  ];
  return {
    name: ["Ferry de Jagua", "Punta Gorda", "Teatro Terry"][route],
    needs: orders[route],
    pay: [62, 58, 92][route],
  };
}
export function spare(s: State, i: number) {
  return Math.max(
    0,
    Math.min(
      unclaimed(s, i),
      freeStock(s, i) -
        pending(s).filter((j) => j.kind === "take" && j.id === i).length,
    ),
  );
}
function prize(s: State, value: number, title: string) {
  s.money += value;
  s.report.bonus += value;
  s.banner = title + " +" + value;
  s.rewardUntil = s.clock + 62;
}
function progress(s: State, units: number) {
  if (s.eventStatus !== 1) return;
  const ev = festivals[s.activeEvent];
  s.eventCount += units;
  if (s.eventCount >= ev[2]) {
    s.eventStatus = 2;
    s.eventsWon++;
    prize(s, ev[3], ev[0]);
  }
}
export function mission(s: State) {
  return [
    [
      "El primer muelle",
      "Vende tres pedidos en el Prado",
      s.sales,
      3,
      "Camisa azul",
    ],
    [
      "El taller de Ada",
      "Completa una reparación o un corte con Noé",
      s.crafts,
      1,
      "Ada en caja",
    ],
    [
      "Reto de Beto",
      "Completa dos eventos de la bahía",
      s.eventsWon,
      2,
      "Camisa coral",
    ],
    [
      "Al otro lado",
      "Envía tres encargos desde Jagua",
      s.totalShips,
      3,
      "Leo en el taller",
    ],
  ][s.chapter] as [string, string, number, number, string] | undefined;
}
export function challengeKind(o: Order) {
  return Math.max(...o.items.map((n) => (n > 4 ? 0 : n)));
}

export const skillNames = ["Fácil", "Normal", "Difícil"];
export function hardReady(s: State) {
  return s.crafts + s.drills >= 3;
}
// Stable across renders, cancelled deliveries and reloads. No shared random stream.
export function challengePlan(
  seed: number,
  id: number,
  level: number,
  part = 0,
) {
  let state =
    (seed +
      Math.imul(id, 7919) +
      Math.imul(level, 3571) +
      Math.imul(part, 997)) >>>
    0;
  const pick = (bound: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * bound);
  };
  function shuffle<T>(input: T[]) {
    const a = [...input];
    for (let i = a.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const symbols = ["◆", "●", "▲", "✦"];
  const [a, b, c, d] = shuffle(symbols);
  const signature = level === 2 ? a + b + c : a + b;
  const options =
    level === 2
      ? shuffle([signature, a + c + b, b + a + c, a + b + d])
      : level
        ? shuffle([signature, b + a, a + c].slice(0, 2 + pick(2)))
        : families;
  const target = level ? pick(4) : 0;
  const nodes = level ? shuffle([0, 1, 2, 3]) : [0, 1, 2, 3];
  const axis = () => (pick(2) ? -1 : 1) * (level === 2 ? 1 + pick(2) : 1);
  return {
    level,
    signature,
    options,
    target,
    angle: level ? (target + 1 + pick(3)) % 4 : 1 + (id % 3),
    corners: shuffle([0, 1, 2, 3]).slice(0, level === 2 ? 3 : 2),
    cells: shuffle([10 + pick(20), 40 + pick(20), 70 + pick(20)]),
    high: level === 2 && pick(2) === 1,
    sequence: level ? shuffle([0, 1, 2]) : [id % 3, (id + 2) % 3, (id + 1) % 3],
    reverse: level === 2,
    nodes,
    shape: level ? pick(3) : id % 3,
    flipX: !!level && !!pick(2),
    flipY: !!level && !!pick(2),
    dx: level ? axis() : id % 2 ? 1 : -1,
    dy: level ? axis() : id % 3 ? 1 : -1,
  };
}
export function reaction(o: Order, quality: number, paid: boolean) {
  if (paid && o.id % 3 === 0 && o.role) {
    const replies = {
      regular: "¡Como cada mañana!",
      express: "¡Llego a la guagua!",
      urgent: "¡Salvaste mi turno!",
      screen: "¡Se ve de lujo!",
      trade: "¡Directo al Malecón!",
    };
    return replies[o.role];
  }
  const lines = !paid
    ? ["Vuelvo luego", "Se me va la lancha"]
    : quality === 12
      ? ["¡Como nuevo!", "¡Qué acabado!"]
      : quality
        ? ["Funciona de nuevo", "¡Lo salvaste!"]
        : o.time < o.limit / 4
          ? ["¡Justo a tiempo!", "¡Casi me voy!"]
          : o.items.length > 1
            ? ["¡Todo el combo!", "¡No falta nada!"]
            : o.time > o.limit * 0.7
              ? ["¡Qué rapidez!", "¡Volando, Noé!"]
              : ["¡Mil gracias!", "Hasta mañana"];
  return lines[(o.id + o.slot + Math.floor(o.time / 20)) % lines.length];
}
export function satisfaction(r: State["report"]) {
  const sum = r.sales + r.missed;
  return sum
    ? Math.round((100 * r.sales - (r.waitPenalty || 0)) / sum) + " %"
    : "Sin visitas";
}

export const taskTitle = orderName;
function completeSale(s: State, o: Order, quality = 0) {
  for (const n of o.items) s.bag.splice(s.bag.indexOf(n), 1);
  if (challengeKind(o) >= 3) s.crafts++;
  finish(s, o, true, false, quality);
}
