const test = require("node:test"),
  assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { loadSource } = require("./helpers/load-source.cjs");
const { nextCashEvents } = loadSource("src/lib/saleCash.ts");
const close = loadSource("src/lib/cashClose.ts", {
  "./mongoose": async () => {},
  "./models/Sale": { Sale: {} },
});
const now = new Date("2026-10-30T23:00:00Z"),
  old = new Date("2026-09-02T15:00:00Z");
const base = {
  paid: false,
  status: "COMPLETED",
  totalUSD: 20,
  totalCUP: 16700,
  totalRefundedUSD: 0,
  totalRefundedCUP: 0,
  createdAt: old,
  cashEvents: [],
};
test("caja: cobrar un crédito antiguo registra dinero hoy y no cambia su fecha original", () => {
  const events = nextCashEvents(base, { ...base, paid: true }, now);
  assert.equal(events.length, 1);
  assert.equal(events[0].at, now);
  assert.equal(events[0].usd, 20);
  assert.equal(events[0].cup, 16700);
  assert.equal(base.createdAt, old);
  assert.deepEqual(
    nextCashEvents(
      { ...base, paid: true, cashEvents: events },
      { ...base, paid: true },
      now,
    ),
    events,
    "repetir pagado no duplica caja",
  );
});
test("caja: devolución pagada resta hoy; crédito devuelto no simula una salida de efectivo", () => {
  const paid = {
    ...base,
    paid: true,
    cashEvents: [{ at: old, usd: 20, cup: 16700, kind: "payment" }],
  };
  const events = nextCashEvents(
    paid,
    {
      ...paid,
      totalRefundedUSD: 5,
      totalRefundedCUP: 4175,
      status: "PARTIALLY_REFUNDED",
    },
    now,
  );
  assert.equal(events.length, 2);
  assert.equal(events[1].usd, -5);
  assert.equal(events[1].cup, -4175);
  assert.equal(events[1].kind, "refund");
  assert.deepEqual(
    nextCashEvents(
      base,
      { ...base, totalRefundedUSD: 5, totalRefundedCUP: 4175 },
      now,
    ),
    [],
  );
});
test("caja: anulación y reversión de pago registran ajuste una vez; no alteran eventos anteriores", () => {
  const paid = {
    ...base,
    paid: true,
    cashEvents: [{ at: old, usd: 20, cup: 16700, kind: "payment" }],
  };
  assert.equal(
    nextCashEvents(paid, { ...paid, status: "CANCELLED" }, now).at(-1).usd,
    -20,
  );
  assert.equal(
    nextCashEvents(paid, { ...paid, paid: false }, now).at(-1).kind,
    "payment-reversal",
  );
  assert.equal(paid.cashEvents.length, 1);
  const legacy = nextCashEvents(
    { ...paid, cashEvents: undefined },
    { ...paid, totalRefundedUSD: 5, totalRefundedCUP: 4175 },
    now,
  );
  assert.equal(legacy[0].kind, "legacy");
  assert.equal(legacy[0].at, old);
  assert.equal(legacy[1].usd, -5);
});
test("cierre: reconoce únicamente una solicitud explícita del resumen", () => {
  for (const text of [
    "Cerrar caja hoy",
    "*CERRAR CAJA HOY*",
    "cierre de caja hoy.",
  ])
    assert.equal(close.isCashCloseCommand(text), true);
  for (const text of [
    "no cerrar caja hoy",
    "cliente dijo cerrar caja hoy",
    "cerrar caja ayer",
  ])
    assert.equal(close.isCashCloseCommand(text), false);
});
test("historial: filtros accesibles y tarjetas devueltas sin acción de cobro", () => {
  const icons = new Proxy({}, { get: () => () => null });
  const { default: Toolbar, DEFAULT_HISTORY_FILTERS } = loadSource(
    "src/components/HistoryToolbar.tsx",
    { "lucide-react": icons },
  );
  const toolbar = renderToStaticMarkup(
    React.createElement(Toolbar, {
      value: DEFAULT_HISTORY_FILTERS,
      onChange() {},
      brands: ["SAMSUNG"],
    }),
  );
  assert.match(toolbar, /Buscar en todo el historial/);
  assert.match(toolbar, /Más filtros/);
  assert.match(toolbar, /Período de las ventas/);
  // Real card hooks are bounded to initial state for server-rendered visual semantics.
  const { default: Row } = loadSource("src/components/SaleHistoryRow.tsx", {
    "lucide-react": icons,
    "./ProductIdentity": { default: () => null },
    "./SaleReceiptSender": { default: () => null },
  });
  const sale = {
    _id: "123",
    orderNumber: "QA123",
    clientName: "QA",
    items: [
      {
        productId: "p",
        marca: "QA",
        modelo: "A12",
        calidad: "ORIGINAL",
        qty: 1,
        precioUSD: 12,
        subtotalUSD: 12,
      },
    ],
    currency: "CUP",
    exchangeRate: 835,
    totalUSD: 12,
    totalCUP: 10000,
    totalRefundedUSD: 12,
    totalRefundedCUP: 10000,
    paid: false,
    status: "REFUNDED",
    createdAt: now.toISOString(),
  };
  const props = {
    sale,
    expanded: false,
    busy: false,
    onToggle() {},
    onPayment() {},
    onRefund() {},
    onPrint() {},
  };
  const html = renderToStaticMarkup(React.createElement(Row, props));
  assert.match(html, /Devuelta/);
  assert.doesNotMatch(html, /Registrar pago|PENDIENTE|Por cobrar/);
  assert.match(html, /A12/);
  assert.match(html, /Productos de la orden/);
  assert.doesNotMatch(html, /Ver detalles/);
  assert.match(html, /0.00/);
  const pending = renderToStaticMarkup(
    React.createElement(Row, {
      ...props,
      sale: {
        ...sale,
        status: "COMPLETED",
        totalRefundedUSD: 0,
        totalRefundedCUP: 0,
      },
    }),
  );
  assert.match(pending, /Registrar pago/);
  assert.match(pending, /PENDIENTE/);
  assert.doesNotMatch(pending, /Por cobrar/);
  assert.match(pending, /aria-expanded="false"/);
});
