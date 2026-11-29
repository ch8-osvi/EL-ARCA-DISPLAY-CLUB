import connect from "./mongoose";
import { Sale } from "./models/Sale";
import { getHavanaDateKey, formatHavanaDateTime } from "./dateUtils";
import { receiptMoney } from "./saleReceipt";

export function isCashCloseCommand(text: string) {
  return /^(?:cerrar caja hoy|cierre de caja hoy|resumen de caja hoy)[.!?]?$/.test(
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f*]/g, "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " "),
  );
}

/** Every aggregate queries the whole database, independently of history pagination. */
export async function cashCloseSnapshot(now = new Date()) {
  await connect();
  const day = getHavanaDateKey(now);
  const onDay = (date: string) => ({
    $eq: [
      {
        $dateToString: { date, format: "%Y-%m-%d", timezone: "America/Havana" },
      },
      day,
    ],
  });
  const active = { status: { $nin: ["CANCELLED", "REFUNDED"] } };
  const net = (c: string) => ({
    $max: [
      0,
      { $subtract: [`$total${c}`, { $ifNull: [`$totalRefunded${c}`, 0] }] },
    ],
  });
  const queries = [
    () =>
      Sale.aggregate([
        {
          $match: {
            $or: [
              {
                "cashEvents.at": {
                  $gte: new Date(now.getTime() - 36 * 3600000),
                  $lte: now,
                },
              },
              {
                cashEvents: { $exists: false },
                createdAt: {
                  $gte: new Date(now.getTime() - 36 * 3600000),
                  $lte: now,
                },
              },
            ],
          },
        },
        {
          $project: {
            currency: { $ifNull: ["$currency", "USD"] },
            events: {
              $ifNull: [
                "$cashEvents",
                {
                  $cond: [
                    {
                      $and: [
                        { $eq: ["$paid", true] },
                        { $ne: ["$status", "CANCELLED"] },
                        { $ne: ["$status", "REFUNDED"] },
                      ],
                    },
                    [
                      {
                        at: "$createdAt",
                        usd: net("USD"),
                        cup: net("CUP"),
                        kind: "legacy",
                      },
                    ],
                    [],
                  ],
                },
              ],
            },
          },
        },
        { $unwind: "$events" },
        {
          $match: {
            $expr: {
              $and: [onDay("$events.at"), { $lte: ["$events.at", now] }],
            },
          },
        },
        {
          $group: {
            _id: "$currency",
            gross: {
              $sum: {
                $max: [
                  0,
                  {
                    $cond: [
                      { $eq: ["$currency", "CUP"] },
                      "$events.cup",
                      "$events.usd",
                    ],
                  },
                ],
              },
            },
            adjustments: {
              $sum: {
                $min: [
                  0,
                  {
                    $cond: [
                      { $eq: ["$currency", "CUP"] },
                      "$events.cup",
                      "$events.usd",
                    ],
                  },
                ],
              },
            },
            legacy: {
              $sum: { $cond: [{ $eq: ["$events.kind", "legacy"] }, 1, 0] },
            },
          },
        },
      ]),
    () =>
      Sale.aggregate([
        {
          $match: {
            ...active,
            paid: false,
            createdAt: { $lte: now },
            $expr: {
              $gt: [
                {
                  $cond: [
                    { $eq: ["$currency", "CUP"] },
                    net("CUP"),
                    net("USD"),
                  ],
                },
                0,
              ],
            },
          },
        },
        {
          $group: {
            _id: { $ifNull: ["$currency", "USD"] },
            count: { $sum: 1 },
            amount: {
              $sum: {
                $cond: [{ $eq: ["$currency", "CUP"] }, net("CUP"), net("USD")],
              },
            },
          },
        },
      ]),
    () =>
      Sale.aggregate([
        {
          $match: {
            status: { $ne: "CANCELLED" },
            createdAt: {
              $gte: new Date(now.getTime() - 36 * 3600000),
              $lte: now,
            },
            $expr: onDay("$createdAt"),
          },
        },
        { $unwind: "$items" },
        {
          $set: {
            remaining: {
              $max: [
                0,
                {
                  $subtract: [
                    "$items.qty",
                    { $ifNull: ["$items.returnedQty", 0] },
                  ],
                },
              ],
            },
          },
        },
        { $match: { remaining: { $gt: 0 } } },
        {
          $group: {
            _id: "$items.productId",
            qty: { $sum: "$remaining" },
            revenue: {
              $sum: { $multiply: ["$remaining", "$items.precioUSD"] },
            },
            marca: { $first: "$items.marca" },
            modelo: { $first: "$items.modelo" },
            calidad: { $first: "$items.calidad" },
            categoria: { $first: { $ifNull: ["$items.categoria", "DISPLAY"] } },
          },
        },
        { $sort: { qty: -1, revenue: -1, modelo: 1, _id: 1 } },
      ]),
  ];
  const cash = await queries[0]();
  const pending = await queries[1]();
  const units = await queries[2]();
  const amounts = (currency: string) => {
    const c = cash.find((row) => row._id === currency);
    const p = pending.find((row) => row._id === currency);
    return {
      collected: Number((c?.gross || 0).toFixed(2)),
      adjustments: Number((c?.adjustments || 0).toFixed(2)),
      net: Number(((c?.gross || 0) + (c?.adjustments || 0)).toFixed(2)),
      pending: Number((p?.amount || 0).toFixed(2)),
      pendingCount: p?.count || 0,
    };
  };
  return {
    day,
    asOf: now.toISOString(),
    USD: amounts("USD"),
    CUP: amounts("CUP"),
    pendingOrders: pending.reduce((n, r) => n + r.count, 0),
    screens: units
      .filter((r) => r.categoria === "DISPLAY")
      .reduce((n, r) => n + r.qty, 0),
    star: units[0] || null,
    legacy: cash.reduce((n, r) => n + r.legacy, 0),
  };
}
export function cashCloseText(
  snapshot: Awaited<ReturnType<typeof cashCloseSnapshot>>,
) {
  const money = (currency: "USD" | "CUP") =>
    `${receiptMoney(snapshot[currency].collected)} ${currency}\n   Devoluciones/ajustes: ${receiptMoney(snapshot[currency].adjustments)} · Neto: ${receiptMoney(snapshot[currency].net)} ${currency}`;
  const model = snapshot.star
    ? `${snapshot.star.marca} ${snapshot.star.modelo} (${snapshot.star.calidad})`
        .replace(/[\r\n*_`]/g, " ")
        .slice(0, 200)
    : "Sin despachos de pantallas";
  return [
    `*CIERRE DE CAJA · EL ARCA*`,
    `Corte: ${formatHavanaDateTime(snapshot.asOf)} · Cuba`,
    "",
    `💵 USD cobrado: ${money("USD")}`,
    `🇨🇺 CUP cobrado: ${money("CUP")}`,
    "",
    `📋 Créditos pendientes: ${snapshot.pendingOrders} órdenes (todas las fechas)`,
    `   ${receiptMoney(snapshot.USD.pending)} USD · ${receiptMoney(snapshot.CUP.pending)} CUP`,
    `📦 Pantallas despachadas hoy, netas de devoluciones: ${snapshot.screens}`,
    `🏆 Modelo estrella: ${model}${snapshot.star ? ` · ${snapshot.star.qty} uds` : ""}`,
    "",
    ...(snapshot.legacy
      ? [
          `Incluye ${snapshot.legacy} registros anteriores sin hora de cobro, según la fecha original de venta.`,
          "",
        ]
      : []),
    "Resumen informativo. No bloquea nuevas ventas ni modifica el stock.",
  ].join("\n");
}
