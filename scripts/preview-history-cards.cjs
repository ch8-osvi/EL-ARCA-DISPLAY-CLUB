// Static visual QA from the real React row. No database, authentication or mutations.
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
const Module = require("node:module"),
  iconFile = require.resolve("lucide-react"),
  iconModule = new Module(iconFile, module);
iconModule.filename = iconFile;
iconModule.paths = Module._nodeModulePaths(path.dirname(iconFile));
iconModule._compile(fs.readFileSync(iconFile, "utf8"), iconFile);
const { default: Row } = loadSource("src/components/SaleHistoryRow.tsx", {
  "./SaleReceiptSender": { default: () => null },
  "lucide-react": iconModule.exports,
});
const staticRoot = path.resolve(".next/static");
const css = fs
  .readdirSync(path.join(staticRoot, "css"))
  .filter((f) => f.endsWith(".css"))
  .map((f) => fs.readFileSync(path.join(staticRoot, "css", f), "utf8"))
  .join("\n");
const sale = {
  clientName: "Cliente de prueba",
  currency: "CUP",
  exchangeRate: 870,
  subtotalUSD: 12,
  totalUSD: 12,
  totalCUP: 10400,
  paid: true,
  notes: "",
  createdAt: "2026-11-01T12:25:00Z",
  items: [
    {
      productId: "qa-display",
      marca: "XIAOMI",
      modelo: "REDMI A1 / A2 / A1 PLUS / A2 PLUS",
      calidad: "ORIGINAL",
      categoria: "DISPLAY",
      qty: 1,
      precioUSD: 12,
      subtotalUSD: 12,
    },
  ],
};
const props = {
  expanded: false,
  busy: false,
  onToggle() {},
  onPayment() {},
  onRefund() {},
  onPrint() {},
};
const cards = [
  { ...sale, _id: "qa-paid", orderNumber: "QA-P01", status: "COMPLETED" },
  {
    ...sale,
    _id: "qa-returned",
    orderNumber: "QA-R02",
    clientName: "Taller de prueba",
    status: "REFUNDED",
    totalRefundedUSD: 12,
    totalRefundedCUP: 10400,
    items: sale.items.map((i) => ({ ...i, returnedQty: 1 })),
  },
  {
    ...sale,
    _id: "qa-pending",
    orderNumber: "QA-P03",
    clientName: "Otro cliente",
    status: "COMPLETED",
    paid: false,
  },
]
  .map((s) =>
    renderToStaticMarkup(React.createElement(Row, { ...props, sale: s })),
  )
  .join("");
const html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Historial · vista sintética</title><style>${css}:root{--font-outfit:${css.match(/--font-outfit:([^;}]+)/)?.[1] || "sans-serif"}}</style><body class="min-h-screen bg-[#090A0F] text-white"><main class="mx-auto w-full max-w-7xl px-3 py-5 sm:px-6"><h1 class="mb-1 text-xl font-bold">Ventas y caja</h1><p class="mb-4 text-xs text-gray-400">Vista de prueba · tres órdenes independientes</p><section class="grid min-w-0 gap-3"><div class="hidden grid-cols-[180px_minmax(0,1fr)_180px] gap-x-5 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500 lg:grid"><span>Orden / cliente</span><span>Productos y cantidades</span><span class="text-right">Total / acciones</span></div>${cards}</section></main></body></html>`;
const server = http.createServer((req, res) => {
  if (req.url === "/") {
    res.setHeader("content-type", "text/html;charset=utf-8");
    res.end(html);
    return;
  }
  const pathname = new URL(req.url, "http://127.0.0.1:3018").pathname;
  if (pathname.startsWith("/_next/static/")) {
    const file = path.resolve(
      staticRoot,
      pathname.slice("/_next/static/".length),
    );
    if (
      file.startsWith(staticRoot + path.sep) &&
      fs.existsSync(file) &&
      fs.statSync(file).isFile()
    ) {
      res.setHeader(
        "content-type",
        file.endsWith(".woff2") ? "font/woff2" : "text/css",
      );
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  res.writeHead(404);
  res.end();
});
server.listen(3018, "127.0.0.1", () =>
  console.log("Vista estática: http://127.0.0.1:3018 (sin base de datos)."),
);
