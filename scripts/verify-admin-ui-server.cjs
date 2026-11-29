// Disposable local UI environment. Never uses the business database name.
require("./local-network.cjs");
const http = require("node:http");
const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const { loadSource } = require("./tests/helpers/load-source.cjs");
if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI requerido");
const database = "codex_ui_verification_" + randomBytes(6).toString("hex");
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
process.env.NEXT_DIST_DIR ||= ".next";
process.env.NODE_ENV = "production";
process.env.ADMIN_PASSWORD = "QA-local-audit-2026";
process.env.ADMIN_SESSION_SECRET =
  "QA-local-session-" + randomBytes(32).toString("hex");
process.env.ADMIN_PHONE_NUMBER = "15550000001";
process.env.GEMINI_API_KEY = "";
process.env.GOOGLE_GENERATIVE_AI_API_KEY = "";
process.env.ELTOQUE_API_TOKEN = "";
process.env.S3_ACCESS_KEY = "";
process.env.S3_SECRET_ACCESS_KEY = "";
process.env.AWS_ACCESS_KEY_ID = "";
process.env.AWS_SECRET_ACCESS_KEY = "";
process.env.WHATSAPP_PROVIDER = "bridge";
const cache = new Map();
const load = (file) => loadSource(file, {}, cache);
async function cleanup() {
  try {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_ui_verification_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
  }
}
async function main() {
  await load("src/lib/mongoose.ts").default();
  if (mongoose.connection.name !== database)
    throw new Error("Base temporal incorrecta");
  const { Product } = load("src/lib/models/Product.ts");
  const models = [
    "src/lib/models/MutationReceipt.ts",
    "src/lib/models/Sale.ts",
    "src/lib/models/StockHistory.ts",
  ];
  for (const model of models) load(model);
  for (const model of Object.values(mongoose.models)) await model.init();
  await Product.create({
    id: "qa-ui-product",
    marca: "QA",
    modelo: "MODELO DE PRUEBA",
    calidad: "ORIGINAL",
    precio: 12,
    stock: 3,
  });
  await Product.create([
    {
      id: "qa-ui-hidden",
      marca: "QA",
      modelo: "OCULTO QA",
      categoria: "BATERIA",
      calidad: "ORIGINAL",
      precio: 7,
      stock: 4,
      isHidden: true,
    },
    {
      id: "qa-ui-duplicate-a",
      marca: "QA",
      modelo: "QA MODELO DUPLICADO",
      calidad: "ORIGINAL",
      precio: 10,
      stock: 1,
    },
    {
      id: "qa-ui-duplicate-b",
      marca: "QA",
      modelo: "QA MODELO DUPLICADO",
      calidad: "ORIGINAL",
      precio: 10,
      stock: 2,
    },
  ]);
  const { StockHistory } = load("src/lib/models/StockHistory.ts");
  await StockHistory.insertMany(
    Array.from({ length: 51 }, (_, i) => ({
      productId: "qa-ui-product",
      productName: "QA MODELO DE PRUEBA",
      type: i % 2 ? "salida" : "entrada",
      qty: 1,
      stockBefore: i % 2 ? 3 : 2,
      stockAfter: i % 2 ? 2 : 3,
      reason: "Movimiento sintético QA " + (i + 1),
      createdAt: new Date("2026-11-02T00:00:00.000Z"),
    })),
  );
  await load("src/lib/exchangeRate.ts").saveActiveExchangeRate(900);
  const { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts");
  const { BotContact } = load("src/lib/models/BotState.ts");
  await WhatsAppLog.create({
    messageId: "qa-ui-conversation",
    senderPhone: "15550000001",
    role: "client",
    userMessage: "Consulta sintética de un repuesto",
    botReply: "Respuesta QA registrada sin transmisión",
    status: "read",
    expiresAt: new Date(Date.now() + 90 * 86400000),
  });
  await BotContact.create({
    _id: "15550000001",
    name: "Cliente QA",
    alias: "Conversación de prueba",
    review: "review",
  });
  const next = require("next");
  const app = next({ dev: false, hostname: "127.0.0.1", port: 3102 });
  await app.prepare();
  const handle = app.getRequestHandler();
  const faults = { products: false, rate: false, history: false };
  const server = http.createServer(async (req, res) => {
    const qaUrl = new URL(req.url, "http://localhost:3102");
    if (req.method === "GET" && qaUrl.pathname === "/__audit_ready") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          ready: true,
          isolated: mongoose.connection.name === database,
        }),
      );
      return;
    }
    if (req.method === "POST" && qaUrl.pathname === "/__audit_faults") {
      for (const key of Object.keys(faults))
        faults[key] = qaUrl.searchParams.get(key) === "true";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(faults));
      return;
    }
    if (
      req.method === "GET" &&
      ((faults.products && qaUrl.pathname === "/api/products") ||
        (faults.rate && qaUrl.pathname === "/api/exchange-rate") ||
        (faults.history &&
          qaUrl.pathname === "/api/stock" &&
          qaUrl.searchParams.has("productId")))
    ) {
      res.writeHead(503, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify({ success: false, error: "Fallo sintético QA" }));
      return;
    }
    if (req.method === "POST" && req.url === "/__audit_shutdown") {
      try {
        await cleanup();
        res.writeHead(200);
        res.end("Temporary database removed");
        server.close(() => process.exit(0));
      } catch {
        res.writeHead(500);
        res.end("Cleanup failed");
      }
      return;
    }
    await handle(req, res);
  });
  server.listen(3102, "127.0.0.1", () =>
    console.log(
      "QA UI ready on http://localhost:3102; isolated temporary database. Shutdown: POST /__audit_shutdown",
    ),
  );
}
main().catch(async (error) => {
  console.error("FAIL:", error.message);
  await cleanup();
  process.exitCode = 1;
});
