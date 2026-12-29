export const products = [
  { name: "Refresco", art: "soda", station: "fridge", cost: 10, price: 25 },
  { name: "Confitura", art: "chips", station: "shelf", cost: 8, price: 20 },
  { name: "Funda", art: "phone", station: "rack", cost: 16, price: 40 },
];
export const zones = ["Mercado", "Confituras", "Accesorios"];
export const goals = [
  { sales: 5, cost: 150 },
  { sales: 12, cost: 160 },
];
export function pack(money: number, i: number) {
  const cost = products[i].cost;
  return money >= 5 * cost ? 5 : 1;
}
export const key = "arca.tycoon.v1";
type Order = { id: number; items: number[]; time: number; entry: number };
export function initial() {
  return {
    version: 1,
    level: 1,
    money: 100,
    xp: 0,
    rep: 3,
    sales: 0,
    stock: [5, 0, 0],
    orders: [{ id: 1, items: [0], time: 300, entry: 14 }] as Order[],
    next: 2,
    delay: 90,
    bag: [] as number[],
    target: -1,
    motion: "idle",
    ticks: 0,
    gain: 0,
    exiting: 0,
    sound: true,
    low: false,
  };
}
export type State = ReturnType<typeof initial>;
export function restore(raw: string | null): State {
  try {
    const s = JSON.parse(raw || "null");
    if (
      s?.version === 1 &&
      [1, 2, 3].includes(s.level) &&
      s.stock?.length === 3 &&
      [s.money, s.sales, s.xp, ...s.stock].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) &&
      Array.isArray(s.bag) &&
      Array.isArray(s.orders) &&
      s.orders.length <= 3 &&
      s.orders.every(
        (o: Order) =>
          o.items.length && o.items.every((i) => products[i] && i < s.level),
      )
    )
      return s;
  } catch {}
  return initial();
}
export function advance(prev: State, action: string, i = 0): State {
  const s = {
    ...prev,
    stock: [...prev.stock],
    orders: prev.orders.map((o) => ({ ...o })),
  };
  const order = s.orders[0];
  const p = products[i];
  if (action === "buy" && p && i < s.level && s.money >= p.cost) {
    const count = pack(s.money, i);
    s.money -= p.cost * count;
    s.stock[i] += count;
  } else if (action === "unlock") {
    const g = goals[s.level - 1];
    if (!g || s.sales < g.sales || s.money < g.cost) return prev;
    s.money -= g.cost;
    s.stock[s.level] = 5;
    s.level++;
    // Introduce the new product in the next unassigned order.
    s.delay = 12;
  } else if (
    action === "take" &&
    order &&
    !order.entry &&
    s.motion === "idle" &&
    order.items.includes(i) &&
    !s.bag.includes(i) &&
    s.stock[i] > 0
  ) {
    s.target = i;
    s.motion = "move";
    s.ticks = 8;
  } else if (
    action === "give" &&
    order?.id === i &&
    s.motion === "idle" &&
    order.items.every((n) => s.bag.includes(n))
  ) {
    s.motion = "handover";
    s.ticks = 7;
  } else if (action === "tick") {
    if (s.exiting > 0) s.exiting--;
    if (order && !s.exiting) {
      if (order.entry > 0) order.entry--;
      else if (--order.time <= 0) {
        for (const n of s.bag) s.stock[n]++;
        s.bag = [];
        s.orders.shift();
        s.motion = "idle";
        s.ticks = 0;
        s.exiting = 14;
        s.gain = 0;
        s.rep = Math.max(1, s.rep - 1);
      }
    }
    if (s.ticks > 0 && --s.ticks === 0) {
      switch (s.motion) {
        case "move":
          s.motion = "pickup";
          s.ticks = 3;
          break;
        case "pickup":
          s.stock[s.target]--;
          s.bag = [...s.bag, s.target];
          s.motion = "carry";
          s.ticks = 8;
          break;
        case "handover":
          s.gain = order.items.reduce((v, n) => v + products[n].price, 0);
          s.money += s.gain;
          s.sales++;
          s.xp += 10 * order.items.length;
          s.rep = Math.min(5, s.rep + 0.25);
          s.orders.shift();
          s.bag = [];
          s.motion = "pay";
          s.ticks = 12;
          s.exiting = 14;
          break;
        default:
          s.motion = "idle";
      }
    }
    if (s.orders.length < 3 && --s.delay <= 0) {
      const id = s.next++;
      let items =
        s.level === 1
          ? [0]
          : s.level === 2
            ? [id % 2]
            : [[2, 0], [1, 2], [0, 2], [2]][id % 4];
      // With limited cash, let players sell remaining stock individually.
      const available = s.stock.findIndex((n) => n > 0);
      if (s.money < 26 && available >= 0 && items.some((i) => !s.stock[i]))
        items = [available];
      s.orders.push({ id, items, time: 300, entry: s.orders.length ? 6 : 14 });
      s.delay = 70 + ((id * 31) % 51);
    }
  }
  return s;
}
