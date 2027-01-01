import { z } from "zod";
import {
  initial,
  restore,
  parts,
  catalog,
  upgrades,
  walkable,
  type State,
} from "./engine";

export const classic = {
  alias: "Noé",
  skin: 0,
  hair: 0,
  color: 0,
  suit: 0,
  extra: 0,
  custom: false,
  decor: 0,
  week: 0,
  baseline: 0,
  paid: false,
};
export type Look = typeof classic;
export type Snapshot = { schema: 1; at: number; look: Look; state: State };
const num = z.number().int().min(0).max(1e10);
const text = z.string().max(512);
const bit = z.boolean();
const choice = (max: number) => num.max(max);
const look = z.strictObject({
  alias: z
    .string()
    .trim()
    .min(1)
    .max(20)
    .regex(/^[\p{L}\p{M}\d ._-]+$/u),
  skin: choice(4),
  hair: choice(3),
  color: choice(5),
  suit: choice(2),
  extra: choice(3),
  custom: bit,
  decor: choice(2),
  week: num,
  baseline: num,
  paid: bit,
});
const point = z
  .strictObject({ x: choice(400), y: choice(430) })
  .refine((p) => p.x % 5 === 0 && p.y % 5 === 0 && walkable(p.x, p.y));
const path = z.array(point).max(320);
const face = z.union([z.literal(-1), z.literal(1)]);
const job = z
  .strictObject({ kind: z.enum(["take", "give", "walk", "move"]), id: num })
  .refine((j) => j.kind !== "take" || j.id <= 6);
const order = z.strictObject({
  retried: bit.optional(),
  role: z.enum(["express", "urgent", "trade", "regular", "screen"]).optional(),
  prepared: num.optional(),
  part: choice(parts.length - 1).optional(),
  sku: choice(catalog.length - 1).optional(),
  legacyPrice: bit.optional(),
  policy: choice(2),
  id: num.positive(),
  slot: choice(3),
  items: z.array(choice(6)).min(1).max(12),
  limit: num.positive(),
  time: num.positive(),
  entry: num,
});
const receipt = z.strictObject({
  reaction: text.optional(),
  id: num,
  label: text,
  amount: num,
  cost: num,
  tip: num,
  fee: num,
  extra: num,
  reward: num,
  policy: choice(2),
  staff: bit,
});
const base = initial();
function scalars(sample: object) {
  return Object.fromEntries(
    Object.entries(sample).map(([k, v]) => [
      k,
      typeof v === "number"
        ? num
        : typeof v === "boolean"
          ? bit
          : typeof v === "string"
            ? text
            : z.never(),
    ]),
  );
}
const report = z.strictObject({
  ...scalars(base.report),
  units: z.array(num).length(7),
});
const state = z.strictObject({
  ...scalars(base),
  version: z.literal(2),
  volume: choice(100),
  rep: z.number().min(1).max(5),
  delay: z.number().int().min(-1e9).max(1e9),
  face,
  policy: choice(2),
  skill: choice(2),
  tier: choice(2),
  activeEvent: choice(7),
  eventStatus: choice(2),
  outfit: choice(3),
  lesson: choice(4),
  visits: z.array(num).length(8),
  delivery: z
    .strictObject({ product: choice(6), size: choice(2), due: num, id: num })
    .nullable(),
  manifest: z.array(num).length(3),
  priority: z.array(choice(4)).length(2),
  launches: z.array(choice(6)).max(20),
  receipts: z.array(receipt).max(5),
  stock: z.array(choice(1000000)).length(7),
  bins: z.array(num).length(catalog.length),
  parts: z.array(num).length(parts.length),
  bag: z.array(choice(6)).max(12),
  orders: z.array(order).max(4),
  owned: z.array(choice(upgrades.length - 1)).max(upgrades.length),
  pos: point,
  path,
  job: job.nullable(),
  queue: z.array(job).max(12),
  hold: z.array(bit).length(2),
  report,
  previous: report.nullable(),
  departed: z
    .array(
      z.strictObject({
        id: num,
        slot: choice(3),
        life: num,
        reaction: text,
        tip: num,
        streak: num,
        amount: num,
      }),
    )
    .max(24),
  team: z
    .array(
      z.strictObject({
        pos: point,
        order: num,
        path,
        stage: num,
        wait: num,
        face,
      }),
    )
    .length(2),
});
const schema = z.strictObject({
  schema: z.literal(1),
  at: z.number().int().nonnegative().max(8640000000000000),
  state,
  look,
});
export function validate(data: unknown): Snapshot {
  const x = schema.parse(data) as unknown as Snapshot;
  const s = x.state;
  if (
    !s.next ||
    new Set(s.owned).size !== s.owned.length ||
    new Set(s.orders.map((o) => o.slot)).size !== s.orders.length ||
    new Set(s.orders.map((o) => o.id)).size !== s.orders.length ||
    s.orders.some(
      (o) =>
        o.id >= s.next ||
        (o.part !== undefined && (o.items.length !== 1 || o.items[0] !== 3)),
    ) ||
    (s.delivery &&
      (s.delivery.id !== s.shipment ||
        ![0, 1, 5, 6].includes(s.delivery.product))) ||
    s.bins.reduce((a, b) => a + b, 0) !==
      s.stock[2] + s.manifest[2] + s.bag.filter((i) => i === 2).length
  )
    throw Error("invalid");
  return x;
}
export function imported(raw: string) {
  if (raw.length > 64000) throw Error("size");
  const data = JSON.parse(raw);
  const x = validate(
    data?.version === 2
      ? { schema: 1, at: Date.now(), look: classic, state: data }
      : data,
  );
  return { ...x, state: restore(JSON.stringify(x.state)) };
}
