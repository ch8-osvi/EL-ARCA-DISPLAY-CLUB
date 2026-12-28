// This legacy check exercises one-message-per-job behavior; grouping is covered separately.
process.env.BOT_GROUP_MESSAGES = "false";
// Integration checks use a NEW database. They never connect to the business database name.
const fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module");
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  ts = require("typescript");
require("dotenv").config({ path: ".env.local", quiet: true });
if (process.env.MONGODB_DNS_SERVERS)
  require("node:dns").setServers(process.env.MONGODB_DNS_SERVERS.split(","));
const original = process.env.MONGODB_URI;
if (!original) throw new Error("MONGODB_URI requerido");
const database =
  "codex_bot_verification_" + crypto.randomBytes(6).toString("hex");
const uri = new URL(original);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
const cache = new Map();
function load(file) {
  const filename = path.resolve(file);
  if (cache.has(filename)) return cache.get(filename).exports;
  const m = new Module(filename, module);
  m.filename = filename;
  m.paths = module.paths;
  cache.set(filename, m);
  const originalRequire = m.require.bind(m);
  m.require = (id) =>
    id.startsWith("@/")
      ? id.endsWith(".json")
        ? originalRequire(path.resolve("src/" + id.slice(2)))
        : load("src/" + id.slice(2) + ".ts")
      : id.startsWith(".") &&
          fs.existsSync(path.resolve(path.dirname(filename), id + ".ts"))
        ? load(path.resolve(path.dirname(filename), id + ".ts"))
        : originalRequire(id);
  m._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        esModuleInterop: true,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    filename,
  );
  return m.exports;
}
async function main() {
  const mongoose = require("mongoose");
  const connect = load("src/lib/mongoose.ts").default;
  try {
    await connect();
    assert.equal(mongoose.connection.name, database);
    const { Product } = load("src/lib/models/Product.ts");
    const { Sale } = load("src/lib/models/Sale.ts");
    const { StockHistory } = load("src/lib/models/StockHistory.ts");
    const states = load("src/lib/models/BotState.ts");
    const rates = load("src/lib/exchangeRate.ts");
    const operations = load("src/lib/ai/operations.ts");
    const tools = load("src/lib/ai/adminTools.ts");
    const { atomicResponse } = load("src/lib/security/atomic-response.ts");
    for (const model of Object.values(mongoose.models)) await model.init();
    await rates.saveActiveExchangeRate(835);
    await Product.create({
      id: "test-a",
      marca: "SAMSUNG",
      modelo: "A12",
      calidad: "INCELL C/M",
      precio: 15.5,
      stock: 1,
    });
    const proposal = await operations.proposeActions("test-actor", [
      {
        type: "CREAR_ORDEN",
        payload: {
          clientName: "Test only",
          items: [
            { productQuery: "test-a", qty: 1 },
            { productQuery: "test-a", qty: 1 },
          ],
          currency: "USD",
          paid: true,
        },
      },
    ]);
    const code = proposal.match(/CONFIRMAR ([A-F0-9]{8})/)[1];
    await assert.rejects(operations.confirmActions("test-actor", code));
    assert.equal((await Product.findOne({ id: "test-a" })).stock, 1);
    assert.equal(await Sale.countDocuments(), 0);
    assert.equal(await StockHistory.countDocuments(), 0);
    console.log("PASS: rollback real de orden con descuento parcial");
    const first = await operations.proposeActions("test-actor", [
      {
        type: "VENTA_RAPIDA",
        payload: {
          cliente: "Test only",
          modeloProducto: "test-a",
          cantidad: 1,
          moneda: "USD",
          pagado: false,
        },
      },
    ]);
    const firstCode = first.match(/CONFIRMAR ([A-F0-9]{8})/)[1];
    const results = await Promise.all([
      operations.confirmActions("test-actor", firstCode),
      operations.confirmActions("test-actor", firstCode),
    ]);
    assert.equal(results[0], results[1]);
    assert.equal((await Product.findOne({ id: "test-a" })).stock, 0);
    assert.equal(await Sale.countDocuments(), 1);
    console.log(
      "PASS: confirmación concurrente descuenta y vende exactamente una vez",
    );
    const sale = await Sale.findOne();
    const cancel = await operations.proposeActions("test-actor", [
      {
        type: "ANULAR_ORDEN",
        payload: { orderNumber: sale.orderNumber, motivo: "Prueba aislada" },
      },
    ]);
    const cancelCode = cancel.match(/CONFIRMAR ([A-F0-9]{8})/)[1];
    await Promise.all([
      operations.confirmActions("test-actor", cancelCode),
      operations.confirmActions("test-actor", cancelCode),
    ]);
    assert.equal((await Product.findOne({ id: "test-a" })).stock, 1);
    console.log("PASS: anulación concurrente devuelve el stock una vez");
    await assert.rejects(operations.confirmActions("another-actor", firstCode));
    console.log("PASS: confirmación ligada al actor");
    const zero = await operations.proposeActions("test-actor", [
      {
        type: "AGREGAR_PRODUCTO",
        payload: {
          marca: "XIAOMI",
          modelo: "REDMI 9A",
          calidad: "INCELL C/M",
          precio: 12,
          stock: 0,
        },
      },
    ]);
    await operations.confirmActions(
      "test-actor",
      zero.match(/CONFIRMAR ([A-F0-9]{8})/)[1],
    );
    assert.equal((await Product.findOne({ modelo: "REDMI 9A" })).stock, 0);
    console.log("PASS: alta conserva stock cero");
    const bulk = await operations.proposeActions("test-actor", [
      {
        type: "AGREGAR_LOTE",
        payload: {
          productos: [2, 3].map((stock) => ({
            marca: "SAMSUNG",
            modelo: "A13",
            calidad: "INCELL C/M",
            precio: 14,
            stock,
          })),
        },
      },
    ]);
    await operations.confirmActions(
      "test-actor",
      bulk.match(/CONFIRMAR ([A-F0-9]{8})/)[1],
    );
    assert.equal(await Product.countDocuments({ modelo: "A13" }), 1);
    assert.equal((await Product.findOne({ modelo: "A13" })).stock, 5);
    console.log("PASS: lote repetido consolida 2+3 en un producto");
    const response = await atomicResponse(async () => {
      await Product.updateOne({ id: "test-a" }, { $inc: { stock: 20 } });
      return Response.json({ error: "Fallo simulado" }, { status: 409 });
    });
    assert.equal(response.status, 409);
    assert.equal((await Product.findOne({ id: "test-a" })).stock, 1);
    console.log("PASS: respuestas de error también revierten escrituras");
    // Exercise the actual protected routes against ONLY this temporary database.
    process.env.ADMIN_PHONE_NUMBER = "5350000099";
    process.env.ADMIN_SESSION_SECRET ||= crypto.randomBytes(32).toString("hex");
    const { createSession } = load("src/lib/security/session.ts");
    const { registerSession } = load("src/lib/security/admin.ts");
    const token = await createSession();
    await registerSession(token);
    // Exercise real category routes against this disposable database only.
    const productRoute = load("src/app/api/products/route.ts");
    const apiRequest = (pathname, body) =>
      new Request("https://elarca.test" + pathname, {
        method: "POST",
        headers: {
          cookie: "el_arca_admin_session=" + token,
          origin: "https://elarca.test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    await Product.collection.insertOne({
      id: "legacy-cat",
      marca: "SAMSUNG",
      modelo: "A50",
      calidad: "ORIGINAL",
      precio: 9,
      stock: 3,
      isHidden: false,
    });
    await Product.create({
      id: "battery-cat",
      categoria: "BATERIA",
      marca: "SAMSUNG",
      modelo: "A50",
      calidad: "ORIGINAL",
      precio: 6,
      stock: 4,
    });
    const displayRows = await (
      await productRoute.GET(
        new Request("https://elarca.test/api/products?categoria=DISPLAY"),
      )
    ).json();
    assert.ok(
      displayRows.products.some(
        (p) => p.id === "legacy-cat" && p.categoria === "DISPLAY",
      ),
    );
    assert.ok(!displayRows.products.some((p) => p.id === "battery-cat"));
    const batteryRows = await (
      await productRoute.GET(
        new Request("https://elarca.test/api/products?categoria=BATERIA"),
      )
    ).json();
    assert.deepEqual(
      batteryRows.products.map((p) => p.id),
      ["battery-cat"],
    );
    assert.equal(
      (
        await productRoute.GET(
          new Request("https://elarca.test/api/products?categoria=UNKNOWN"),
        )
      ).status,
      400,
    );
    const addZero = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          categoria: "TAPA",
          marca: "SAMSUNG",
          modelo: "A50",
          calidad: "ORIGINAL",
          precio: 3,
          stock: 0,
        },
      }),
    );
    assert.equal(addZero.status, 200);
    assert.equal((await addZero.json()).product.stock, 0);
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", {
            action: "add",
            product: { modelo: "bad-stock", precio: 1, stock: 0.5 },
          }),
        )
      ).status,
      400,
    );
    let result = await productRoute.POST(
      apiRequest("/api/products", {
        action: "sync",
        initialList: [
          { marca: "SAMSUNG", modelo: "A50", calidad: "ORIGINAL", precio: 10 },
        ],
      }),
    );
    assert.equal(result.status, 200);
    assert.equal((await Product.findOne({ id: "legacy-cat" })).stock, 3);
    assert.equal((await Product.findOne({ id: "legacy-cat" })).precio, 10);
    assert.equal((await Product.findOne({ id: "battery-cat" })).stock, 4);
    const movementsBefore = await StockHistory.countDocuments();
    result = await productRoute.POST(
      apiRequest("/api/products", {
        action: "sync",
        initialList: [
          {
            id: "legacy-cat",
            marca: "SAMSUNG",
            modelo: "A50",
            calidad: "ORIGINAL",
            precio: 99,
            stock: 1,
          },
          { modelo: "INVALID", precio: 1, stock: -1 },
        ],
      }),
    );
    assert.equal(result.status, 400);
    assert.equal((await Product.findOne({ id: "legacy-cat" })).precio, 10);
    assert.equal(await StockHistory.countDocuments(), movementsBefore);
    result = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: "battery-cat",
        stock: 2,
      }),
    );
    assert.equal(result.status, 200);
    assert.equal(
      (await StockHistory.findOne({ productId: "battery-cat" })).stockAfter,
      2,
    );
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", {
            action: "delete-permanent",
            id: "battery-cat",
          }),
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", { action: "restore" }),
        )
      ).status,
      409,
    );
    const saleRoute = load("src/app/api/sales/route.ts");
    const saleResponse = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "create",
        clientName: "Category verification only",
        items: [
          {
            productId: "battery-cat",
            qty: 1,
            precioUSD: 6,
            categoria: "DISPLAY",
          },
        ],
        currency: "USD",
        exchangeRate: 835,
        paid: true,
      }),
    );
    assert.equal(saleResponse.status, 200);
    const savedSale = await Sale.findOne({
      clientName: "Category verification only",
    });
    assert.equal(savedSale.items[0].categoria, "BATERIA");
    assert.equal((await Product.findOne({ id: "battery-cat" })).stock, 1);
    assert.equal((await Product.findOne({ id: "legacy-cat" })).stock, 3);
    console.log(
      "PASS: categorías heredadas y nuevas, cero stock, importación no destructiva y rollback, trazabilidad, protección del historial y categoría real en ventas",
    );
    const configRoute = load("src/app/api/whatsapp/admin/config/route.ts");
    const identity = load("src/lib/whatsapp/service.ts");
    const { WhatsAppConfig, getWhatsAppConfig } = load(
      "src/lib/models/WhatsAppConfig.ts",
    );
    await WhatsAppConfig.init();
    const configRequest = (action, phone) =>
      configRoute.POST(
        new Request("https://elarca.test/api/whatsapp/admin/config", {
          method: "POST",
          headers: {
            cookie: "el_arca_admin_session=" + token,
            origin: "https://elarca.test",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ action, phone }),
        }),
      );
    await getWhatsAppConfig();
    const additions = await Promise.all([
      configRequest("add_admin", "+53 5000 0001"),
      configRequest("add_admin", "5350000002"),
    ]);
    additions.forEach((r) => assert.equal(r.status, 200));
    assert.equal(await identity.isPhoneAuthorizedAdmin("5350000001"), true);
    assert.equal(await identity.isPhoneAuthorizedAdmin("5350000002"), true);
    await configRequest("add_admin", "5350000001");
    assert.equal(
      (await getWhatsAppConfig()).adminPhones.filter((p) => p === "5350000001")
        .length,
      1,
    );
    assert.equal(
      (await configRequest("add_blacklist", "5350000001")).status,
      400,
    );
    assert.equal(
      (await configRequest("remove_admin", "5350000099")).status,
      400,
    );
    assert.equal(
      (await configRequest("remove_admin", "5350000001")).status,
      200,
    );
    assert.equal(await identity.isPhoneAuthorizedAdmin("5350000001"), false);
    assert.equal(
      (await configRequest("add_blacklist", "5350000001")).status,
      200,
    );
    assert.equal(await identity.isPhoneBlacklisted("5350000001"), true);
    assert.equal((await configRequest("add_admin", "5350000001")).status, 400);
    assert.equal(
      (await configRequest("remove_blacklist", "5350000001")).status,
      200,
    );
    assert.equal(await identity.isPhoneBlacklisted("5350000001"), false);
    assert.equal((await configRequest("add_admin", "123")).status, 400);
    assert.equal((await configRequest("pause", "5350000001")).status, 200);
    assert.equal(
      (await states.BotConversation.findById("5350000001")).paused,
      true,
    );
    assert.equal((await configRequest("resume", "5350000001")).status, 200);
    assert.equal(
      (await states.BotConversation.findById("5350000001")).paused,
      false,
    );
    console.log(
      "PASS: rutas reales de administradores y bloqueados, concurrencia, duplicados, propietario, roles y pausa/reactivación",
    );
    const inbox = load("src/lib/whatsapp/inbox.ts");
    const { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts");
    const { advanceDelivery } = load("src/lib/whatsapp/delivery.ts");
    const gemini = load("src/lib/ai/gemini.ts");
    let customerSystem = "";
    gemini.queryGemini = async (system) => {
      customerSystem = system;
      return {
        text: "Respuesta de prueba",
        tokens: 1,
        actions: [],
        model: "integration-mock",
      };
    };
    await identity.processWhatsAppAiMessage(
      "¿Qué diferencia tiene la pantalla Samsung A50?",
      "5350000010",
    );
    let context = JSON.parse(customerSystem.split("DATOS VERIFICADOS:\n")[1]);
    assert.equal(context.productos.length, 1);
    assert.equal(context.productos[0].id, "legacy-cat");
    assert.equal(context.productos[0].categoria, "DISPLAY");
    const exhaustedModelReply = await identity.processWhatsAppAiMessage(
      "¿Qué diferencia tiene la pantalla Redmi 9A?",
      "5350000010",
    );
    assert.equal(exhaustedModelReply, "Este modelo está agotado.");
    const missingModelReply = await identity.processWhatsAppAiMessage(
      "Ahora Pixel 99Z",
      "5350000010",
    );
    assert.match(missingModelReply, /coincidencia verificada/);
    assert.doesNotMatch(missingModelReply, /no tenemos|REDMI 9A/i);
    await states.BotConversation.updateOne(
      { _id: "5350000010" },
      { $set: { quotedUSD: 99, quotedProductId: "legacy-cat" } },
    );
    const categoryQuestion = await identity.processWhatsAppAiMessage(
      "Precio Samsung A50",
      "5350000010",
    );
    assert.match(categoryQuestion, /pantallas/);
    assert.match(categoryQuestion, /baterías/);
    assert.doesNotMatch(categoryQuestion, /tapas/);
    assert.equal(
      (await states.BotConversation.findById("5350000010")).quotedUSD,
      undefined,
    );
    assert.equal(
      (
        await tools.executeFusionarProductos({
          queryPrincipal: "legacy-cat",
          querySecundario: "battery-cat",
        })
      ).success,
      false,
    );
    const batteryAdd = await atomicResponse(async () =>
      Response.json(
        await tools.executeAgregarProducto({
          categoria: "BATERIA",
          marca: "SAMSUNG",
          modelo: "A20 ORIGINAL",
          calidad: "ORIGINAL",
          precio: 5,
          stock: 0,
        }),
      ),
    );
    assert.equal((await batteryAdd.json()).success, true);
    assert.ok(
      await Product.exists({
        categoria: "BATERIA",
        modelo: "A20 ORIGINAL",
        calidad: "ORIGINAL",
      }),
    );
    console.log(
      "PASS: IA consulta categoría y modelo exactos, cambio de modelo sin arrastre, aclaración sin cotización anterior y altas/fusiones seguras por categoría",
    );
    gemini.queryGemini = async () => ({
      text: "Tenemos **Redmi 9A**.",
      tokens: 10,
      actions: [],
      model: "integration-mock",
    });
    const incoming = await inbox.receiveMessage(
      "incoming-test",
      "5350000001",
      "Consulta Redmi 9A",
      "bridge",
      undefined,
      "123456789012345@lid",
    );
    let row = await WhatsAppLog.findOne({ messageId: incoming });
    assert.equal(row.status, "received");
    assert.equal(row.role, "client");
    assert.match(row.botReply, /Pendiente/);
    assert.equal(await inbox.processNextMessage(), true);
    const outgoing = await states.BotOutbound.findById("reply:" + incoming);
    assert.equal(outgoing.chatJid, "123456789012345@lid");
    assert.equal(outgoing.text, "Este modelo está agotado.");
    assert.doesNotMatch(outgoing.text, /Tenemos \*Redmi/);
    await inbox.receiveMessage(
      "incoming-test",
      "5350000001",
      "Consulta Redmi 9A",
      "bridge",
      undefined,
      "123456789012345@lid",
    );
    assert.equal(await WhatsAppLog.countDocuments({ messageId: incoming }), 1);
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: incoming })).status,
      "queued",
    );
    await states.BotOutbound.updateOne(
      { _id: outgoing._id },
      { $set: { leaseUntil: new Date(Date.now() + 90000), status: "sending" } },
    );
    await advanceDelivery(outgoing._id, "submitted", "provider-test");
    assert.ok((await states.BotOutbound.findById(outgoing._id)).leaseUntil);
    await advanceDelivery(outgoing._id, "delivered", "provider-test");
    await advanceDelivery(outgoing._id, "submitted", "provider-test");
    await advanceDelivery(outgoing._id, "sent", "provider-test");
    assert.equal(
      (await states.BotOutbound.findById(outgoing._id)).status,
      "delivered",
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: incoming })).status,
      "delivered",
    );
    await advanceDelivery(outgoing._id, "read", "provider-test");
    await advanceDelivery(outgoing._id, "failed", "provider-test");
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: incoming })).status,
      "read",
    );
    await states.BotOutbound.updateOne(
      { _id: outgoing._id },
      { $set: { status: "sending" } },
    );
    await WhatsAppLog.updateOne(
      { messageId: incoming },
      { $set: { status: "queued" } },
    );
    await Promise.all([
      advanceDelivery(outgoing._id, "sent", "provider-test"),
      advanceDelivery(outgoing._id, "delivered", "provider-test"),
      advanceDelivery(outgoing._id, "read", "provider-test"),
    ]);
    assert.equal(
      (await states.BotOutbound.findById(outgoing._id)).status,
      "read",
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: incoming })).status,
      "read",
    );
    assert.equal(
      await identity.isPhoneAuthorizedAdmin("123456789012345"),
      false,
    );
    console.log(
      "PASS: entrada visible antes de IA, registro único, respuesta al LID sin permisos extra, formato WhatsApp y recibos que nunca retroceden",
    );
    // Permanent removal must retain commercial evidence and never recreate stock.
    await Product.create({
      id: "delete-battery",
      categoria: "BATERIA",
      marca: "SAMSUNG",
      modelo: "A99 PRUEBA",
      calidad: "ORIGINAL",
      precio: 9,
      stock: 4,
    });
    await StockHistory.create({
      productId: "delete-battery",
      productName: "BATERIA SAMSUNG A99 PRUEBA",
      type: "entrada",
      qty: 4,
      stockBefore: 0,
      stockAfter: 4,
      reason: "Fixture aislada",
    });
    const deletionSaleResponse = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "create",
        clientName: "Deletion verification only",
        items: [{ productId: "delete-battery", qty: 2, precioUSD: 9 }],
        currency: "USD",
        exchangeRate: 835,
        paid: true,
      }),
    );
    assert.equal(deletionSaleResponse.status, 200);
    const deletionSale = (await deletionSaleResponse.json()).sale;
    const historyBeforeDelete = await StockHistory.countDocuments({
      productId: "delete-battery",
    });
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", {
            action: "delete-permanent",
            id: "delete-battery",
            confirmPermanent: "true",
          }),
        )
      ).status,
      409,
    );
    assert.equal((await Product.findOne({ id: "delete-battery" })).stock, 2);
    const deleted = await productRoute.POST(
      apiRequest("/api/products", {
        action: "delete-permanent",
        id: "delete-battery",
        confirmPermanent: true,
      }),
    );
    assert.equal(deleted.status, 200);
    assert.equal((await deleted.json()).retainedHistory, true);
    assert.equal(await Product.exists({ id: "delete-battery" }), null);
    assert.equal(
      await StockHistory.countDocuments({ productId: "delete-battery" }),
      historyBeforeDelete + 1,
    );
    const closingMovement = await StockHistory.findOne({
      productId: "delete-battery",
      reason: /Eliminación definitiva/,
    });
    assert.equal(closingMovement.stockBefore, 2);
    assert.equal(closingMovement.stockAfter, 0);
    assert.equal(
      (await Sale.findById(deletionSale._id)).items[0].categoria,
      "BATERIA",
    );
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", {
            action: "delete-permanent",
            id: "delete-battery",
            confirmPermanent: true,
          }),
        )
      ).status,
      404,
    );
    const salesBeforeInvalidSale = await Sale.countDocuments();
    assert.equal(
      (
        await saleRoute.POST(
          apiRequest("/api/sales", {
            action: "create",
            items: [{ productId: "delete-battery", qty: 1, precioUSD: 9 }],
            currency: "USD",
            exchangeRate: 835,
            paid: true,
          }),
        )
      ).status,
      404,
    );
    assert.equal(await Sale.countDocuments(), salesBeforeInvalidSale);
    const retiredRefund = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "refund",
        saleId: deletionSale._id,
        reason: "Devolución de prueba tras borrar SKU",
        returns: [
          { productId: "delete-battery", qty: 1, destination: "stock" },
        ],
      }),
    );
    assert.equal(retiredRefund.status, 200);
    const retiredRefundData = await retiredRefund.json();
    assert.equal(retiredRefundData.refundLogs[0].destination, "retirado");
    assert.equal(retiredRefundData.totalRefundUSD, 9);
    assert.match(retiredRefundData.message, /fuera del inventario/);
    assert.equal(await Product.exists({ id: "delete-battery" }), null);
    assert.equal(
      (
        await StockHistory.findOne({
          productId: "delete-battery",
          type: "retirado",
        })
      ).stockAfter,
      0,
    );
    assert.equal(
      (
        await saleRoute.POST(
          apiRequest("/api/sales", {
            action: "refund",
            saleId: deletionSale._id,
            reason: "Cantidad duplicada",
            returns: [
              { productId: "delete-battery", qty: 2, destination: "stock" },
            ],
          }),
        )
      ).status,
      400,
    );
    assert.equal((await Sale.findById(deletionSale._id)).totalRefundedUSD, 9);
    const retiredCancellation = await operations.proposeActions("test-actor", [
      {
        type: "ANULAR_ORDEN",
        payload: {
          orderNumber: deletionSale.orderNumber,
          motivo: "Prueba de producto eliminado",
        },
      },
    ]);
    const retiredCode = retiredCancellation.match(/CONFIRMAR ([A-F0-9]{8})/)[1];
    assert.match(
      await operations.confirmActions("test-actor", retiredCode),
      /Fuera de inventario/,
    );
    await operations.confirmActions("test-actor", retiredCode);
    assert.equal((await Sale.findById(deletionSale._id)).status, "CANCELLED");
    assert.equal(
      (await Sale.findById(deletionSale._id)).items[0].returnedQty,
      2,
    );
    assert.equal(
      await StockHistory.countDocuments({
        productId: "delete-battery",
        type: "retirado",
      }),
      2,
    );
    assert.equal(await Product.exists({ id: "delete-battery" }), null);
    assert.equal((await Product.findOne({ id: "legacy-cat" })).stock, 3);
    console.log(
      "PASS: borrado confirmado con ventas e historial conservados, stock cerrado, devolución y anulación sin recrear productos ni duplicar unidades",
    );

    await Product.create({
      id: "delete-merma",
      categoria: "TAPA",
      marca: "SAMSUNG",
      modelo: "A99 PRUEBA",
      calidad: "ORIGINAL",
      precio: 3,
      stock: 1,
    });
    const wasteSaleResponse = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "create",
        clientName: "Deleted waste fixture",
        items: [{ productId: "delete-merma", qty: 1, precioUSD: 3 }],
        currency: "USD",
        exchangeRate: 835,
        paid: true,
      }),
    );
    assert.equal(wasteSaleResponse.status, 200);
    const wasteSale = (await wasteSaleResponse.json()).sale;
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", {
            action: "delete-permanent",
            id: "delete-merma",
            confirmPermanent: true,
          }),
        )
      ).status,
      200,
    );
    const wasteRefund = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "refund",
        saleId: wasteSale._id,
        reason: "Merma de SKU eliminado",
        returns: [{ productId: "delete-merma", qty: 1, destination: "merma" }],
      }),
    );
    assert.equal(wasteRefund.status, 200);
    assert.equal((await wasteRefund.json()).refundLogs[0].destination, "merma");
    assert.equal(
      await StockHistory.countDocuments({
        productId: "delete-merma",
        type: "merma",
      }),
      1,
    );
    assert.equal(await Product.exists({ id: "delete-merma" }), null);

    await Product.create({
      id: "delete-rollback",
      categoria: "ACCESORIO",
      marca: "VARIOS",
      modelo: "ROLLBACK",
      calidad: "ORIGINAL",
      precio: 2,
      stock: 1,
    });
    const originalCreateHistory = StockHistory.create;
    StockHistory.create = async () => {
      throw new Error("Fallo de auditoría simulado en base temporal");
    };
    try {
      assert.equal(
        (
          await productRoute.POST(
            apiRequest("/api/products", {
              action: "delete-permanent",
              id: "delete-rollback",
              confirmPermanent: true,
            }),
          )
        ).status,
        500,
      );
    } finally {
      StockHistory.create = originalCreateHistory;
    }
    assert.equal((await Product.findOne({ id: "delete-rollback" })).stock, 1);
    console.log(
      "PASS: devolución a merma de SKU eliminado y rollback del borrado si no puede registrarse su movimiento",
    );
    // Overnight audit regressions: this is still ONLY the randomly named disposable database.
    await Product.create({
      id: "audit-stock",
      marca: "SAMSUNG",
      modelo: "AUDIT A50",
      calidad: "ORIGINAL",
      precio: 2.1,
      stock: 20,
    });
    const createAudit = {
      action: "create",
      clientName: "Audit idempotency",
      items: [{ productId: "audit-stock", qty: 2, precioUSD: 2.1 }],
      currency: "USD",
      paid: true,
      exchangeRate: 835,
      requestId: "audit-sale-0001",
    };
    const firstAudit = await saleRoute.POST(
      apiRequest("/api/sales", createAudit),
    );
    assert.equal(firstAudit.status, 200);
    const auditSale = (await firstAudit.json()).sale;
    const repeatedAudit = await saleRoute.POST(
      apiRequest("/api/sales", {
        requestId: createAudit.requestId,
        ...createAudit,
      }),
    );
    assert.equal(repeatedAudit.status, 200);
    assert.equal((await repeatedAudit.json()).replayed, true);
    assert.equal((await Product.findOne({ id: "audit-stock" })).stock, 18);
    assert.equal(
      await Sale.countDocuments({ requestId: createAudit.requestId }),
      1,
    );
    assert.equal(
      (
        await saleRoute.POST(
          apiRequest("/api/sales", {
            ...createAudit,
            items: [{ productId: "audit-stock", qty: 3, precioUSD: 2.1 }],
          }),
        )
      ).status,
      409,
    );
    for (const invalid of [
      { ...createAudit, requestId: undefined, paid: "false" },
      {
        ...createAudit,
        requestId: undefined,
        items: [{ productId: { $ne: null }, qty: 1, precioUSD: 2.1 }],
      },
      {
        ...createAudit,
        requestId: undefined,
        items: [createAudit.items[0], createAudit.items[0]],
      },
      { ...createAudit, requestId: undefined, items: [null] },
    ])
      assert.equal(
        (await saleRoute.POST(apiRequest("/api/sales", invalid))).status,
        400,
      );
    const refundAudit = {
      action: "refund",
      saleId: auditSale._id,
      returns: [{ productId: "audit-stock", qty: 1, destination: "stock" }],
      reason: "Isolated audit",
      requestId: "audit-refund-0001",
    };
    assert.equal(
      (
        await saleRoute.POST(
          apiRequest("/api/sales", {
            ...refundAudit,
            requestId: undefined,
            returns: [
              { productId: "audit-stock", qty: 1, destination: "stcok" },
            ],
          }),
        )
      ).status,
      400,
    );
    assert.equal(
      (await saleRoute.POST(apiRequest("/api/sales", refundAudit))).status,
      200,
    );
    const repeatedRefund = await saleRoute.POST(
      apiRequest("/api/sales", refundAudit),
    );
    assert.equal(repeatedRefund.status, 200);
    assert.equal((await repeatedRefund.json()).replayed, true);
    assert.equal((await Product.findOne({ id: "audit-stock" })).stock, 19);
    assert.equal((await Sale.findById(auditSale._id)).refunds.length, 1);
    assert.equal(
      (
        await saleRoute.POST(
          apiRequest("/api/sales", {
            ...refundAudit,
            reason: "Changed request",
          }),
        )
      ).status,
      409,
    );
    assert.equal(
      (
        await productRoute.POST(
          apiRequest("/api/products", { action: "delete", id: { $ne: null } }),
        )
      ).status,
      400,
    );
    const stockRoute = load("src/app/api/stock/route.ts");
    await Product.create({
      id: "audit-stock-retry",
      marca: "QA",
      modelo: "STOCK RETRY",
      calidad: "ORIGINAL",
      precio: 1,
      stock: 10,
    });
    const stockEntry = {
      action: "add",
      productId: "audit-stock-retry",
      qty: 3,
      reason: "QA retry",
      requestId: "stock-entry-concurrent-qa",
    };
    const stockResponses = await Promise.all([
      stockRoute.POST(apiRequest("/api/stock", stockEntry)),
      stockRoute.POST(apiRequest("/api/stock", stockEntry)),
    ]);
    assert.deepEqual(
      stockResponses.map((r) => r.status),
      [200, 200],
    );
    assert.equal(
      (await Product.findOne({ id: "audit-stock-retry" })).stock,
      13,
    );
    assert.equal(
      await StockHistory.countDocuments({ requestId: stockEntry.requestId }),
      1,
    );
    assert.equal(
      (
        await stockRoute.POST(
          apiRequest("/api/stock", { ...stockEntry, qty: 4 }),
        )
      ).status,
      409,
    );
    assert.equal(
      (await Product.findOne({ id: "audit-stock-retry" })).stock,
      13,
    );
    console.log(
      "PASS: entrada de stock concurrente registra una sola vez y rechaza reutilizar el ID con otra cantidad",
    );
    assert.equal(
      (
        await stockRoute.POST(
          apiRequest("/api/stock", {
            action: "add",
            productId: "audit-stock",
            qty: true,
          }),
        )
      ).status,
      400,
    );
    console.log(
      "PASS: reintentos de venta/devolución no duplican stock ni dinero; rechaza IDs operativos, booleans falsos y destinos inválidos",
    );
    const aiRepeated = await operations.proposeActions("audit-actor", [
      {
        type: "CREAR_ORDEN",
        payload: {
          clientName: "Audit duplicate consolidation",
          items: [
            { productQuery: "audit-stock", qty: 1, precioOverride: 0.1 },
            { productQuery: "audit-stock", qty: 2, precioOverride: 0.1 },
          ],
          currency: "USD",
          paid: true,
        },
      },
    ]);
    await operations.confirmActions(
      "audit-actor",
      aiRepeated.match(/CONFIRMAR ([A-F0-9]{8})/)[1],
    );
    const aiSale = await Sale.findOne({
      clientName: "Audit duplicate consolidation",
    });
    assert.equal(aiSale.items.length, 1);
    assert.equal(aiSale.items[0].qty, 3);
    assert.equal(aiSale.totalUSD, 0.3);
    console.log(
      "PASS: orden IA agrupa SKU repetido y redondea centavos sin líneas de devolución ambiguas",
    );

    const rankProducts = [
      "net",
      "returned",
      "cancelled",
      "zero",
      ...Array.from({ length: 18 }, (_, i) => "hidden-" + i),
    ];
    await Product.insertMany(
      rankProducts.map((id) => ({
        id: "audit-rank-" + id,
        marca: "QA",
        modelo: id.toUpperCase(),
        calidad: "ORIGINAL",
        precio: 1,
        stock: id === "zero" ? 0 : 1,
        isHidden: id.startsWith("hidden"),
      })),
    );
    const historyRow = (code, id, qty, returnedQty, status = "COMPLETED") => ({
      orderNumber: "AUDIT-" + code,
      clientName: "Audit ranking",
      items: [
        {
          productId: id,
          marca: "QA",
          modelo: code,
          calidad: "ORIGINAL",
          qty,
          returnedQty,
          precioUSD: 1,
          subtotalUSD: qty,
        },
      ],
      currency: "USD",
      paid: true,
      exchangeRate: 835,
      subtotalUSD: qty,
      totalUSD: qty,
      totalCUP: qty * 835,
      totalRefundedUSD: returnedQty,
      totalRefundedCUP: returnedQty * 835,
      status,
    });
    await Sale.insertMany(
      rankProducts.map((id) =>
        historyRow(
          id,
          "audit-rank-" + id,
          id === "net" ? 40 : 100,
          id === "returned" ? 99 : 0,
          id === "cancelled"
            ? "CANCELLED"
            : id === "returned"
              ? "PARTIALLY_REFUNDED"
              : "COMPLETED",
        ),
      ),
    );
    // Fixture writes must be visible without waiting for the process cache TTL.
    // Cache reuse/expiry has its own unit tests; this checks the real aggregation.
    const rankingCache = load("src/lib/catalogRanking.ts");
    rankingCache.recentCatalogRanking = rankingCache.createCatalogRankingCache();
    const ranking = await (
      await productRoute.GET(new Request("https://elarca.test/api/products"))
    ).json();
    assert.equal(
      ranking.products.find((p) => p.id === "audit-rank-net").salesCount,
      40,
    );
    assert.equal(
      ranking.products.find((p) => p.id === "audit-rank-returned").salesCount,
      1,
    );
    assert.equal(
      ranking.products.find((p) => p.id === "audit-rank-cancelled").isTopSeller,
      false,
    );
    assert.ok(!ranking.products.some((p) => /hidden|zero/.test(p.id)));
    console.log(
      "PASS: ranking público usa ventas netas, ignora anuladas y no pierde posiciones por ocultos/agotados",
    );

    const authGet = () =>
      new Request("https://elarca.test/api/sales", {
        headers: { cookie: "el_arca_admin_session=" + token },
      });
    const moneyPayload = {
      ...createAudit,
      clientName: "Audit rounded charge",
      requestId: "audit-money-0001",
      items: [{ productId: "audit-stock", qty: 3, precioUSD: 1 / 3 }],
    };
    const moneyResponse = await saleRoute.POST(
      apiRequest("/api/sales", moneyPayload),
    );
    assert.equal(moneyResponse.status, 200);
    const moneySale = (await moneyResponse.json()).sale;
    assert.equal(moneySale.totalUSD, 1);
    assert.equal(moneySale.totalCUP, 800);
    for (let i = 0; i < 3; i++) {
      const r = await saleRoute.POST(
        apiRequest("/api/sales", {
          action: "refund",
          saleId: moneySale._id,
          returns: [{ productId: "audit-stock", qty: 1 }],
          reason: "Rounding test only",
          requestId: "audit-money-refund-" + i,
        }),
      );
      assert.equal(r.status, 200);
    }
    const moneyReturned = await Sale.findById(moneySale._id);
    assert.equal(moneyReturned.totalRefundedUSD, moneyReturned.totalUSD);
    assert.equal(moneyReturned.totalRefundedCUP, moneyReturned.totalCUP);
    const concurrentPayload = {
      ...createAudit,
      requestId: "audit-concurrent-001",
      items: [{ productId: "audit-stock", qty: 1, precioUSD: 2.1 }],
    };
    const beforeConcurrent = (await Product.findOne({ id: "audit-stock" }))
      .stock;
    const concurrent = await Promise.all([
      saleRoute.POST(apiRequest("/api/sales", concurrentPayload)),
      saleRoute.POST(apiRequest("/api/sales", concurrentPayload)),
    ]);
    assert.deepEqual(
      concurrent.map((r) => r.status),
      [200, 200],
    );
    assert.equal(
      (await Product.findOne({ id: "audit-stock" })).stock,
      beforeConcurrent - 1,
    );
    assert.equal(
      await Sale.countDocuments({ requestId: concurrentPayload.requestId }),
      1,
    );
    console.log(
      "PASS: total CUP guardado coincide con POS; devolución fraccionada recupera exactamente USD/CUP; doble POST concurrente vende una vez",
    );
    const baselineSummary = (await (await saleRoute.GET(authGet())).json())
      .daily;
    const summaryRows = Array.from({ length: 205 }, (_, i) =>
      historyRow("SUMMARY-" + i, "audit-summary", 1, 0),
    );
    summaryRows.push({
      ...historyRow("PENDING", "audit-summary", 10, 4, "PARTIALLY_REFUNDED"),
      paid: false,
    });
    await Sale.insertMany(summaryRows);
    const summary = await (await saleRoute.GET(authGet())).json();
    assert.equal(summary.sales.length, 200);
    assert.equal(summary.totalCount, await Sale.countDocuments({}));
    assert.equal(summary.historyLimited, true);
    assert.equal(summary.daily.count, baselineSummary.count + 206);
    assert.equal(
      summary.daily.todayGrossUSD,
      Number((baselineSummary.todayGrossUSD + 205).toFixed(2)),
    );
    assert.equal(
      summary.daily.todayRefundsUSD,
      baselineSummary.todayRefundsUSD,
    );
    assert.equal(
      summary.daily.todayPendingUSD,
      Number((baselineSummary.todayPendingUSD + 6).toFixed(2)),
    );
    console.log(
      "PASS: resumen diario incluye más de 200 órdenes; devolución pendiente reduce deuda sin fingir salida de caja",
    );

    const analytics = load("src/app/api/analytics/route.ts");
    assert.equal(
      (
        await analytics.POST(
          apiRequest("/api/analytics", {
            visitorId: "x".repeat(129),
            page: "/",
          }),
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await analytics.POST(
          new Request("https://elarca.test/api/analytics", {
            method: "POST",
            headers: {
              origin: "https://foreign.test",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ visitorId: "audit", page: "/" }),
          }),
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await analytics.POST(
          apiRequest("/api/analytics", {
            visitorId: "audit-visitor",
            page: "/",
            referrer: "",
          }),
        )
      ).status,
      200,
    );
    console.log(
      "PASS: analítica limita entradas y rechaza origen externo sin cerrar el catálogo",
    );
    // Four flat categories: compatibility, inventory identity, AI search and historical snapshots.
    const flatLegacy = {
      id: "flat-old-tapa",
      categoria: "TAPA",
      marca: "QA",
      modelo: "A32",
      calidad: "ORIGINAL",
      precio: 5,
      stock: 3,
      isHidden: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await Product.collection.insertOne(flatLegacy);
    const flatRows = await (
      await productRoute.GET(
        new Request("https://elarca.test/api/products?categoria=REPUESTO"),
      )
    ).json();
    const oldRow = flatRows.products.find((p) => p.id === "flat-old-tapa");
    assert.equal(oldRow.categoria, "REPUESTO");
    assert.equal(oldRow.modelo, "TAPA TRASERA A32");
    assert.equal(
      (await Product.collection.findOne({ id: "flat-old-tapa" })).categoria,
      "TAPA",
    );
    const flatDuplicate = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          categoria: "REPUESTO",
          marca: "QA",
          modelo: "TAPA TRASERA A32",
          calidad: "ORIGINAL",
          precio: 5,
          stock: 1,
        },
      }),
    );
    assert.equal(flatDuplicate.status, 200);
    const flatDuplicateBody = await flatDuplicate.json();
    assert.equal(flatDuplicateBody.product.id, "flat-old-tapa");
    assert.equal(flatDuplicateBody.product.stock, 4);
    const flatFlex = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          categoria: "REPUESTO",
          marca: "QA",
          modelo: "FLEX DE CARGA A32",
          calidad: "ORIGINAL",
          precio: 6,
          stock: 2,
        },
      }),
    );
    assert.equal(flatFlex.status, 200);
    const flatFlexBody = await flatFlex.json();
    assert.notEqual(flatFlexBody.product.id, "flat-old-tapa");
    const flatCharge = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          categoria: "Regiones",
          marca: "QA",
          modelo: "A32",
          calidad: "ORIGINAL",
          precio: 7,
          stock: 2,
        },
      }),
    );
    assert.equal(flatCharge.status, 200);
    const flatChargeBody = await flatCharge.json();
    assert.equal(flatChargeBody.product.categoria, "REPUESTO");
    assert.equal(flatChargeBody.product.modelo, "CENTRO DE CARGA A32");
    const flatTool = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          categoria: "Herramientas",
          marca: "QA",
          modelo: "PINZA DE PRECISION",
          calidad: "ORIGINAL",
          precio: 4,
          stock: 2,
        },
      }),
    );
    assert.equal(flatTool.status, 200);
    assert.equal((await flatTool.json()).product.categoria, "ACCESORIO");
    const smart = load("src/lib/whatsapp/tools.ts");
    assert.equal(
      (await smart.findProductSmart("región QA A32")).id,
      flatChargeBody.product.id,
    );
    assert.equal(
      (await smart.findProductSmart("flex de carga QA A32")).id,
      flatFlexBody.product.id,
    );
    assert.equal(
      (await smart.findProductSmart("tapa QA A32")).id,
      "flat-old-tapa",
    );
    const flatImport = await productRoute.POST(
      apiRequest("/api/products", {
        action: "sync",
        initialList: [
          {
            id: "flat-old-tapa",
            categoria: "TAPA",
            marca: "QA",
            modelo: "A32",
            calidad: "ORIGINAL",
            precio: 8,
            stock: 4,
          },
        ],
      }),
    );
    assert.equal(flatImport.status, 200);
    assert.equal(
      (await Product.findOne({ id: "flat-old-tapa" })).modelo,
      "TAPA TRASERA A32",
    );
    const oldSale = await Sale.create({
      ...historyRow("LEGACY-TAPA", "flat-old-tapa", 1, 0),
      items: [
        {
          productId: "flat-old-tapa",
          categoria: "TAPA",
          marca: "QA",
          modelo: "A32",
          calidad: "ORIGINAL",
          qty: 1,
          returnedQty: 0,
          precioUSD: 5,
          subtotalUSD: 5,
        },
      ],
      subtotalUSD: 5,
      totalUSD: 5,
      totalCUP: 4175,
    });
    const oldRefund = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "refund",
        saleId: String(oldSale._id),
        returns: [{ productId: "flat-old-tapa", qty: 1 }],
        reason: "Legacy category verification",
      }),
    );
    assert.equal(oldRefund.status, 200);
    assert.equal((await Sale.findById(oldSale._id)).items[0].categoria, "TAPA");
    assert.equal((await Product.findOne({ id: "flat-old-tapa" })).stock, 5);
    console.log(
      "PASS: cuatro categorías planas, tapas heredadas conservadas, Excel compatible y región/flex/tapa se distinguen por nombre sin subcategorías",
    );
    const auditCategoryProposal = await operations.proposeActions(
      "audit-category",
      [
        {
          type: "AGREGAR_PRODUCTO",
          payload: {
            categoria: "BATERIA",
            marca: "QA CATEGORY",
            modelo: "A12",
            calidad: "ORIGINAL",
            precio: 6,
            stock: 0,
          },
        },
        {
          type: "AGREGAR_LOTE",
          payload: {
            productos: [
              {
                categoria: "REPUESTO",
                marca: "QA CATEGORY",
                modelo: "FLEX DE CARGA A12",
                calidad: "ORIGINAL",
                precio: 4,
                stock: 1,
              },
            ],
          },
        },
      ],
    );
    await operations.confirmActions(
      "audit-category",
      auditCategoryProposal.match(/CONFIRMAR ([A-F0-9]{8})/)[1],
    );
    assert.equal(
      (await Product.findOne({ marca: "QA CATEGORY", modelo: "A12" }))
        .categoria,
      "BATERIA",
    );
    assert.equal(
      (await Product.findOne({ marca: "QA CATEGORY", modelo: "A12" })).stock,
      0,
    );
    assert.equal(
      (
        await Product.findOne({
          marca: "QA CATEGORY",
          modelo: "FLEX DE CARGA A12",
        })
      ).categoria,
      "REPUESTO",
    );
    console.log(
      "PASS: confirmación real de altas IA conserva BATERIA/REPUESTO y stock cero",
    );
    // Web audit: canonical qualities, stale edits and historical references.
    await Product.collection.insertOne({
      id: "audit-import",
      categoria: "DISPLAY",
      marca: "QA AUDIT",
      modelo: "NOTE 10 PRO",
      calidad: "INCELL S/M",
      precio: 14,
      stock: 2,
      isHidden: false,
    });
    const importAudit = await productRoute.POST(
      apiRequest("/api/products", {
        action: "sync",
        initialList: [
          {
            marca: "QA AUDIT",
            modelo: "NOTE 10 PRO",
            calidad: "INCELL",
            precio: 14,
          },
        ],
      }),
    );
    assert.equal(importAudit.status, 200);
    assert.equal(
      await Product.countDocuments({
        marca: "QA AUDIT",
        modelo: "NOTE 10 PRO",
      }),
      1,
    );
    assert.equal((await Product.findOne({ id: "audit-import" })).stock, 2);
    assert.equal(
      (await Product.findOne({ id: "audit-import" })).calidad,
      "INCELL",
    );
    // Existing imported compatibility lists exceed the former 200-character limit.
    const longModel = require("../src/data/products_seed.json").find(
      (p) => p.modelo.length > 200,
    ).modelo;
    await Product.create({
      id: "audit-long-model",
      marca: "QA LONG",
      modelo: longModel,
      categoria: "DISPLAY",
      calidad: "ORIGINAL",
      precio: 12,
      stock: 3,
    });
    for (const changes of [
      { modelo: longModel, precio: 15, stock: 4 },
      { precio: 16 },
      { stock: 5 },
      { modelo: longModel + " / QA EXTRA" },
    ]) {
      const before = await Product.findOne({ id: "audit-long-model" });
      const saved = await productRoute.POST(
        apiRequest("/api/products", {
          action: "update",
          id: before.id,
          expectedUpdatedAt: before.updatedAt.toISOString(),
          ...changes,
        }),
      );
      const data = await saved.json();
      assert.equal(saved.status, 200, JSON.stringify(data));
      assert.equal(data.product.modelo, changes.modelo ?? before.modelo);
    }
    const longSaved = await Product.findOne({ id: "audit-long-model" });
    assert.equal(longSaved.stock, 5);
    assert.equal(longSaved.precio, 16);
    assert.equal(longSaved.modelo, longModel + " / QA EXTRA");
    for (const modelo of ["", " ", "X".repeat(2001), { $ne: null }]) {
      const invalid = await productRoute.POST(
        apiRequest("/api/products", {
          action: "update",
          id: longSaved.id,
          modelo,
        }),
      );
      assert.equal(invalid.status, 400);
    }
    console.log(
      "PASS: precio/stock y modelo con más de 200 caracteres se guardan sin truncar; entradas inválidas siguen bloqueadas",
    );
    const editAudit = await Product.findOne({ id: "audit-import" });
    const oldVersion = editAudit.updatedAt.toISOString();
    await Product.updateOne({ id: "audit-import" }, { $inc: { stock: 1 } });
    const staleEdit = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: "audit-import",
        stock: 2,
        precio: 14,
        expectedUpdatedAt: oldVersion,
      }),
    );
    assert.equal(staleEdit.status, 409);
    assert.equal((await Product.findOne({ id: "audit-import" })).stock, 3);
    const invalidEdit = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: "audit-import",
        modelo: { $ne: null },
      }),
    );
    assert.equal(invalidEdit.status, 400);
    console.log(
      "PASS: Excel normaliza sin duplicar referencias, conserva stock y rechaza ediciones antiguas o campos inválidos",
    );

    await Product.create([
      {
        id: "audit-merge-primary",
        marca: "QA HIST",
        modelo: "NOTE 10 PRO",
        calidad: "INCELL",
        precio: 14,
        stock: 3,
      },
      {
        id: "audit-merge-secondary",
        marca: "QA HIST",
        modelo: "NOTE 10 PRO",
        calidad: "INCELL",
        precio: 14,
        stock: 3,
      },
    ]);
    const historySale = await Sale.create({
      orderNumber: "AUDIT-HISTORY",
      clientName: "Only temporary test",
      currency: "USD",
      exchangeRate: 835,
      paid: false,
      items: [
        {
          productId: "audit-merge-primary",
          marca: "QA HIST",
          modelo: "NOTE 10 PRO",
          calidad: "INCELL",
          qty: 1,
          precioUSD: 14,
          subtotalUSD: 14,
        },
        {
          productId: "audit-merge-secondary",
          marca: "QA HIST",
          modelo: "NOTE 10 PRO",
          calidad: "INCELL",
          qty: 1,
          precioUSD: 14,
          subtotalUSD: 14,
        },
      ],
      subtotalUSD: 28,
      totalUSD: 28,
      totalCUP: 23400,
    });
    const mergeAuditRoute = load("src/app/api/products/merge/route.ts");
    const historyMerge = await mergeAuditRoute.POST(
      apiRequest("/api/products/merge", {
        primaryId: "audit-merge-primary",
        secondaryId: "audit-merge-secondary",
      }),
    );
    assert.equal(historyMerge.status, 409);
    assert.deepEqual(
      (await Sale.findById(historySale._id)).items.map((row) => row.productId),
      ["audit-merge-primary", "audit-merge-secondary"],
    );
    assert.equal(await Product.countDocuments({ marca: "QA HIST" }), 2);
    for (let attempt = 0; attempt < 2; attempt++) {
      const paidAudit = await saleRoute.POST(
        apiRequest("/api/sales", {
          action: "toggle-paid",
          saleId: String(historySale._id),
          paid: true,
        }),
      );
      assert.equal(paidAudit.status, 200);
      assert.equal((await paidAudit.json()).sale.paid, true);
    }
    const invalidMerge = await mergeAuditRoute.POST(
      apiRequest("/api/products/merge", {
        primaryId: "audit-merge-primary",
        secondaryId: "audit-merge-secondary",
        finalPrecio: "14",
      }),
    );
    assert.equal(invalidMerge.status, 400);
    const ignoredAuditRoute = load("src/app/api/duplicados/ignored/route.ts");
    const invalidIgnored = await ignoredAuditRoute.POST(
      apiRequest("/api/duplicados/ignored", {
        pairId: { $ne: null },
        productAId: "a",
        productBId: "b",
      }),
    );
    assert.equal(invalidIgnored.status, 400);
    console.log(
      "PASS: fusiones no reescriben ventas; repetir el pago mantiene el estado y entradas inválidas no modifican datos",
    );
    // Digital receipts use this disposable queue only; no provider or real bot is called.
    const receiptRoute = load("src/app/api/sales/receipt/route.ts");
    await Product.create({
      id: "receipt-product",
      marca: "QA RECEIPT",
      modelo: "NOTE 8 PRO",
      calidad: "ORIGINAL",
      precio: 13.25,
      stock: 10,
    });
    const createdReceiptSale = await saleRoute.POST(
      apiRequest("/api/sales", {
        action: "create",
        requestId: "receipt-sale-test-0001",
        clientName: "QA Receipt",
        clientPhone: "51234567",
        currency: "CUP",
        exchangeRate: 835,
        paid: false,
        notes: "CONFIDENCIAL NO ENVIAR",
        items: [{ productId: "receipt-product", qty: 2, precioUSD: 13.25 }],
      }),
    );
    const receiptSaleBody = await createdReceiptSale.json();
    assert.equal(
      createdReceiptSale.status,
      200,
      JSON.stringify(receiptSaleBody),
    );
    const receiptSaleId = String(receiptSaleBody.sale._id);
    assert.equal(receiptSaleBody.sale.clientPhone, "5351234567");
    const receiptGet = () =>
      new Request(
        `https://elarca.test/api/sales/receipt?saleId=${receiptSaleId}`,
        { headers: { cookie: "el_arca_admin_session=" + token } },
      );
    const draftReceipt = await receiptRoute.GET(receiptGet());
    assert.equal(draftReceipt.status, 200);
    assert.equal((await draftReceipt.json()).delivery, null);
    const receiptCount = () =>
      states.BotOutbound.countDocuments({ _id: /^sale-receipt:/ });
    assert.equal(await receiptCount(), 0, "preview never queues a message");
    await Product.updateOne(
      { id: "receipt-product" },
      { $set: { precio: 999 } },
    );
    const receiptRequest = () =>
      apiRequest("/api/sales/receipt", {
        saleId: receiptSaleId,
        phone: "+53 5123 4567",
        text: "FORGED TOTAL 0",
        totalCUP: 0,
      });
    const sends = await Promise.all([
      receiptRoute.POST(receiptRequest()),
      receiptRoute.POST(receiptRequest()),
    ]);
    const receipts = await Promise.all(
      sends.map(async (r) => {
        const data = await r.json();
        assert.equal(r.status, 202, JSON.stringify(data));
        return data;
      }),
    );
    assert.equal(receipts[0].delivery.id, receipts[1].delivery.id);
    const outboundId = receipts[0].delivery.id;
    assert.equal(
      await receiptCount(),
      1,
      "concurrent requests enqueue only one receipt",
    );
    assert.equal((await Product.findOne({ id: "receipt-product" })).stock, 8);
    assert.equal(
      await Sale.countDocuments({ requestId: "receipt-sale-test-0001" }),
      1,
    );
    const receiptMessage = await states.BotOutbound.findById(outboundId);
    assert.equal(receiptMessage.provider, "bridge");
    assert.match(receiptMessage.text, /13.25 USD/);
    assert.match(receiptMessage.text, /22,100.00 CUP/);
    assert.doesNotMatch(receiptMessage.text, /CONFIDENCIAL|FORGED|999.00/);
    assert.equal(receipts[0].delivery.status, "queued");
    const delivery = load("src/lib/whatsapp/delivery.ts");
    await states.BotOutbound.updateOne(
      { _id: outboundId },
      { $set: { status: "failed", providerId: "" } },
    );
    const retryReceipt = await receiptRoute.POST(
      apiRequest("/api/sales/receipt", {
        saleId: receiptSaleId,
        phone: "5351234567",
        retry: true,
      }),
    );
    assert.equal(retryReceipt.status, 202);
    assert.equal((await retryReceipt.json()).delivery.status, "queued");
    assert.equal(await receiptCount(), 1);
    await states.BotOutbound.updateOne(
      { _id: outboundId },
      { $set: { status: "failed", providerId: "ambiguous-native-id" } },
    );
    const ambiguousReceipt = await receiptRoute.POST(
      apiRequest("/api/sales/receipt", {
        saleId: receiptSaleId,
        phone: "5351234567",
        retry: true,
      }),
    );
    assert.equal(
      ambiguousReceipt.status,
      409,
      "uncertain native delivery is never blindly repeated",
    );
    for (const status of ["sent", "delivered", "read"]) {
      await delivery.advanceDelivery(outboundId, status, "native-receipt-test");
      const readReceipt = await receiptRoute.GET(receiptGet());
      assert.equal((await readReceipt.json()).delivery.status, status);
    }
    // The durable audit record prevents duplicate sends after the transport queue expires.
    await states.BotOutbound.deleteOne({ _id: outboundId });
    const replayReceipt = await receiptRoute.POST(receiptRequest());
    assert.equal(replayReceipt.status, 202);
    assert.equal((await replayReceipt.json()).delivery.status, "read");
    assert.equal(await receiptCount(), 0);
    for (const phone of ["pepe 51234567", { to: "5351234567" }, "123"]) {
      const invalid = await receiptRoute.POST(
        apiRequest("/api/sales/receipt", { saleId: receiptSaleId, phone }),
      );
      assert.equal(invalid.status, 400);
    }
    const deniedReceipt = await receiptRoute.GET(
      new Request(
        `https://elarca.test/api/sales/receipt?saleId=${receiptSaleId}`,
      ),
    );
    assert.equal(deniedReceipt.status, 401);
    const foreignReceipt = apiRequest("/api/sales/receipt", {
      saleId: receiptSaleId,
      phone: "5351234567",
    });
    foreignReceipt.headers.set("origin", "https://foreign.invalid");
    assert.equal((await receiptRoute.POST(foreignReceipt)).status, 403);
    console.log(
      "PASS: venta con WhatsApp, vista previa sin envío, cola deduplicada concurrente, importes históricos privados, reintentos seguros, estados reales y protección de sesión/origen",
    );
    // Search and pagination include orders older than the former 200-record cap.
    const oldHistory = await Sale.create({
      orderNumber: "HIST-UNIQUE-2020",
      clientName: "Busqueda historica exclusiva",
      clientPhone: "5350000000",
      createdAt: new Date("2020-01-02T15:00:00Z"),
      currency: "CUP",
      exchangeRate: 835,
      totalUSD: 12,
      totalCUP: 10000,
      subtotalUSD: 12,
      paid: true,
      items: [
        {
          productId: "old-history",
          marca: "QA OLD",
          modelo: "A12",
          calidad: "ORIGINAL",
          qty: 1,
          precioUSD: 12,
          subtotalUSD: 12,
        },
      ],
    });
    const historyGet = (query) =>
      new Request("https://elarca.test/api/sales?view=history&" + query, {
        headers: { cookie: "el_arca_admin_session=" + token },
      });
    const pageOne = await saleRoute.GET(historyGet("page=1&size=25"));
    const pageOneData = await pageOne.json();
    assert.equal(pageOne.status, 200, JSON.stringify(pageOneData));
    assert.equal(pageOneData.sales.length, 25);
    assert.equal(pageOneData.filteredCount, await Sale.countDocuments({}));
    const pageTwoData = await (
      await saleRoute.GET(historyGet("page=2&size=25"))
    ).json();
    assert.equal(
      new Set([...pageOneData.sales, ...pageTwoData.sales].map((s) => s._id))
        .size,
      50,
    );
    const oldSearch = await saleRoute.GET(historyGet("q=HIST-UNIQUE-2020"));
    const oldSearchData = await oldSearch.json();
    assert.equal(oldSearch.status, 200, JSON.stringify(oldSearchData));
    assert.equal(oldSearchData.sales.length, 1);
    assert.equal(oldSearchData.sales[0]._id, String(oldHistory._id));
    assert.equal(oldSearchData.filteredSummary.totalCUP, 10000);
    assert.equal(oldSearchData.filteredSummary.totalUSD, 0);
    assert.equal((await saleRoute.GET(historyGet("page=-1"))).status, 400);
    console.log(
      "PASS: historial completo paginado, búsqueda de órdenes anteriores a las últimas 200, resumen monetario por moneda y validación de filtros",
    );

    const cash = load("src/lib/cashClose.ts");
    const beforeCash = await cash.cashCloseSnapshot();
    const credit = await Sale.create({
      orderNumber: "CASH-OLD-CREDIT",
      clientName: "QA cash",
      createdAt: new Date(Date.now() - 10 * 86400000),
      currency: "USD",
      exchangeRate: 835,
      totalUSD: 20,
      totalCUP: 16700,
      subtotalUSD: 20,
      paid: false,
      items: [
        {
          productId: "cash-old",
          marca: "QA CASH",
          modelo: "A12",
          calidad: "ORIGINAL",
          qty: 4,
          precioUSD: 5,
          subtotalUSD: 20,
        },
      ],
    });
    const originalCreditDate = credit.createdAt.getTime();
    credit.paid = true;
    await credit.save();
    const afterPaidCash = await cash.cashCloseSnapshot();
    assert.equal(
      Number(
        (afterPaidCash.USD.collected - beforeCash.USD.collected).toFixed(2),
      ),
      20,
    );
    credit.totalRefundedUSD = 5;
    credit.totalRefundedCUP = 4175;
    credit.items[0].returnedQty = 1;
    credit.status = "PARTIALLY_REFUNDED";
    await credit.save();
    const afterRefundCash = await cash.cashCloseSnapshot();
    assert.equal(
      Number((afterRefundCash.USD.net - beforeCash.USD.net).toFixed(2)),
      15,
    );
    assert.equal(credit.createdAt.getTime(), originalCreditDate);
    assert.equal(credit.cashEvents.length, 2);
    assert.equal(credit.cashEvents[0].kind, "payment");
    assert.equal(credit.cashEvents[1].kind, "refund");
    const closeApi = load("src/app/api/sales/close/route.ts");
    const closePreview = await closeApi.GET(
      new Request("https://elarca.test/api/sales/close", {
        headers: { cookie: "el_arca_admin_session=" + token },
      }),
    );
    assert.equal(closePreview.status, 200);
    assert.match((await closePreview.json()).text, /CIERRE DE CAJA/);
    assert.equal(
      (await closeApi.GET(new Request("https://elarca.test/api/sales/close")))
        .status,
      401,
    );
    const closeService = load("src/lib/whatsapp/service.ts");
    const manualClose = await closeService.processWhatsAppAiMessage(
      "Cerrar caja hoy",
      "",
      {
        webAdmin: true,
        conversationId: "cash-close-audit",
        requestId: "cash-close-manual-audit",
      },
    );
    assert.match(manualClose, /CIERRE DE CAJA/);
    const clientClose = await closeService.processWhatsAppAiMessage(
      "Cerrar caja hoy",
      "5350000088",
      { requestId: "cash-close-client-audit" },
    );
    assert.match(clientClose, /solo para administradores/);
    assert.doesNotMatch(clientClose, /USD cobrado/);
    console.log(
      "PASS: cobros de créditos antiguos fechados hoy, devoluciones sin reescribir fechas, cierre privado solicitado por el administrador sin programación automática",
    );
    await Product.create([
      {
        id: "client-xr",
        marca: "IPHONE",
        modelo: "IPHONE XR",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 20,
        stock: 7,
        isHidden: false,
      },
      {
        id: "client-xr-battery",
        marca: "IPHONE",
        modelo: "IPHONE XR",
        categoria: "BATERIA",
        calidad: "ORIGINAL",
        precio: 15,
        stock: 1,
        isHidden: false,
      },
      {
        id: "client-iphone11",
        marca: "IPHONE",
        modelo: "IPHONE 11",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 22,
        stock: 3,
        isHidden: false,
      },
      {
        id: "client-hidden-xr",
        marca: "IPHONE",
        modelo: "IPHONE XR",
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: 30,
        stock: 3,
        isHidden: true,
      },
    ]);
    gemini.queryGemini = async (system) => {
      customerSystem = system;
      return {
        text: "Respuesta de prueba",
        tokens: 1,
        actions: [],
        model: "integration-mock",
      };
    };
    await identity.processWhatsAppAiMessage(
      "Qué diferencia tiene la pantalla de iPhone XR",
      "5350000016",
    );
    context = JSON.parse(customerSystem.split("DATOS VERIFICADOS:\n")[1]);
    assert.deepEqual(
      context.productos.map((p) => p.id),
      ["client-xr"],
    );
    assert.equal(context.productos[0].disponibilidad, "Disponible");
    assert.equal(context.productos[0].stock, undefined);
    const { ElToqueApiState } = mongoose.models;
    const { dayKey } = load("src/lib/eltoqueValidation.ts");
    const today = new Date();
    const nextAttemptAt = new Date(+today + 3600000);
    await ElToqueApiState.create([
      { _id: "usd-cup", version: "v2", rate: 825, fetchedAt: today, periodTo: today, providerDate: dayKey(today), nextAttemptAt },
      { _id: "usd-history", nextAttemptAt, history: [{date: dayKey(today, 7), rate: 800}, {date: dayKey(today), rate: 825}] },
    ]);
    const adminFacts = [];
    for (const [actor, options] of [
      ["web-admin", { webAdmin: true, conversationId: "qa-paridad" }],
      ["5350000099", {}],
    ]) {
      assert.match(await identity.processWhatsAppAiMessage("¿Cuánto ha subido el dólar esta semana?", actor, options), /25\.00 CUP/);
      assert.match(await identity.processWhatsAppAiMessage("¿Qué diferencia hay entre nuestra tasa y elTOQUE?", actor, options), /elTOQUE 825/);
      assert.match(await identity.processWhatsAppAiMessage("¿Cómo cambiarían los precios del catálogo si ajustamos la tasa?", actor, options), /Simulación sin aplicar cambios/);
      await identity.processWhatsAppAiMessage("Consulta pantalla iPhone XR", actor, options);
      await identity.processWhatsAppAiMessage("¿Y qué batería hay para ese mismo teléfono?", actor, options);
      const facts = JSON.parse(customerSystem.split("DATOS VERIFICADOS:\n")[1]).productos;
      assert.ok(facts.length > 0 && facts.every(p => p.categoria === "BATERIA"));
      adminFacts.push(facts.map(p => [p.id, p.precioUSD, p.stock]).sort());
    }
    assert.deepEqual(adminFacts[0], adminFacts[1]);
    const batteryReply = await identity.processWhatsAppAiMessage(
      "Batería",
      "5350000016",
    );
    assert.match(batteryReply, /15 USD/);
    assert.doesNotMatch(batteryReply, /20 USD|22 USD/);
    const batteryPrice = await identity.processWhatsAppAiMessage(
      "Y los precios",
      "5350000016",
    );
    assert.match(batteryPrice, /15 USD/);
    assert.doesNotMatch(batteryPrice, /20 USD|22 USD/);
    await identity.processWhatsAppAiMessage("Pantallas iPhone", "5350000016");
    await identity.processWhatsAppAiMessage("Y los precios", "5350000016");
    context = JSON.parse(customerSystem.split("DATOS VERIFICADOS:\n")[1]);
    assert.deepEqual(context.productos.map((p) => p.id).sort(), [
      "client-iphone11",
      "client-xr",
    ]);
    console.log(
      "PASS: cliente XR exacto, catálogo oculto protegido, cambio de pieza y precios de la última marca sin arrastre",
    );
    const { ProductImage } = load("src/lib/models/ProductImage.ts");
    const { importCatalog } = load("src/lib/catalogImport.ts");
    const photoId = "00112233-4455-4677-8899-aabbccddeeff";
    await ProductImage.create({ _id: photoId, width: 1200, height: 600 });
    const photoProduct = await productRoute.POST(
      apiRequest("/api/products", {
        action: "add",
        product: {
          marca: "PRUEBA",
          modelo: "FOTO INTEGRACION",
          categoria: "ACCESORIO",
          calidad: "ORIGINAL",
          precio: 4,
          stock: 0,
          imageId: photoId,
        },
      }),
    );
    assert.equal(photoProduct.status, 200);
    const photoSku = (await photoProduct.json()).product;
    assert.equal(photoSku.imageId, photoId);
    const initialMovements = await StockHistory.countDocuments({
      productId: photoSku.id,
    });
    const photoEdit = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: photoSku.id,
        precio: 5,
      }),
    );
    assert.equal(photoEdit.status, 200);
    assert.equal((await photoEdit.json()).product.imageId, photoId);
    assert.equal((await Product.findOne({ id: photoSku.id })).stock, 0);
    const forgedPhoto = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: photoSku.id,
        imageId: "https://evil.test/image.svg",
      }),
    );
    assert.equal(forgedPhoto.status, 400);
    const missingPhoto = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: photoSku.id,
        imageId: "11112233-4455-4677-8899-aabbccddeeff",
      }),
    );
    assert.equal(missingPhoto.status, 400);
    assert.equal((await Product.findOne({ id: photoSku.id })).imageId, photoId);
    await importCatalog([
      {
        id: photoSku.id,
        marca: "PRUEBA",
        modelo: "FOTO INTEGRACION",
        categoria: "ACCESORIO",
        calidad: "ORIGINAL",
        precio: 6,
        stock: 0,
      },
    ]);
    assert.equal((await Product.findOne({ id: photoSku.id })).imageId, photoId);
    const photoRemove = await productRoute.POST(
      apiRequest("/api/products", {
        action: "update",
        id: photoSku.id,
        imageId: null,
      }),
    );
    assert.equal(photoRemove.status, 200);
    const afterPhotoRemove = await Product.findOne({ id: photoSku.id });
    assert.equal(afterPhotoRemove.imageId, null);
    assert.equal(afterPhotoRemove.precio, 6);
    assert.equal(afterPhotoRemove.stock, 0);
    assert.equal(
      await StockHistory.countDocuments({ productId: photoSku.id }),
      initialMovements,
    );
    console.log(
      "PASS: fotos se guardan, se conservan al editar precio/Excel, rechazan referencias falsas y se quitan sin alterar stock ni movimientos",
    );
    await Product.create([
      {
        id: "verified-note9",
        marca: "XIAOMI",
        modelo: "REDMI NOTE 9 / 10X",
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: 13,
        stock: 0,
        isHidden: false,
      },
      {
        id: "verified-note9-pro",
        marca: "XIAOMI",
        modelo: "REDMI NOTE 9 PRO / NOTE 9S",
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: 99,
        stock: 7,
        isHidden: false,
      },
      {
        id: "verified-note11-mixed",
        marca: "XIAOMI",
        modelo: "NOTE 10 PRO 4G / NOTE 11 PRO",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 99,
        stock: 5,
        isHidden: false,
      },
      {
        id: "verified-note11-4g",
        marca: "XIAOMI",
        modelo: "REDMI NOTE 11 4G",
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: 12,
        stock: 1,
        isHidden: false,
      },
    ]);
    gemini.queryGemini = async () => {
      throw new Error(
        "Proveedor desactivado en prueba de respuestas verificadas",
      );
    };
    const baseNote = await identity.processWhatsAppAiMessage(
      "Hay pantalla Redmi Note 9",
      "5350000017",
    );
    assert.equal(baseNote, "Este modelo está agotado.");
    const retryNote = await identity.processWhatsAppAiMessage(
      "???",
      "5350000017",
    );
    assert.equal(retryNote, "Este modelo está agotado.");
    const conversational = await identity.processWhatsAppAiMessage(
      "Busco pantalla para mi RedmiNote11 4G", "5350000023",
    );
    assert.match(conversational, /12 USD/);
    assert.match(await identity.processWhatsAppAiMessage(
      "De esas, ¿cuál es la más económica?", "5350000023",
    ), /menor precio[\s\S]*12 USD/);
    const proNote = await identity.processWhatsAppAiMessage(
      "Pantalla Redmi Note 9 Pro",
      "5350000017",
    );
    assert.match(proNote, /Disponible/);
    assert.match(proNote, /99 USD/);
    const networkNote = await identity.processWhatsAppAiMessage(
      "Pantalla Redmi Note 11 4G",
      "5350000017",
    );
    assert.match(networkNote, /12 USD/);
    assert.doesNotMatch(networkNote, /99 USD/);
    await Product.create([
      {
        id: "audit-note10-5g",
        marca: "XIAOMI",
        modelo: "REDMI NOTE 10 PRO 5G / POCO X3 GT",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 20,
        stock: 0,
      },
      ...[
        {
          id: "audit-carga",
          modelo: "REGION DE CARGA QA VISIBLE",
          stock: 2,
          isHidden: false,
        },
        {
          id: "audit-carga-oculta",
          modelo: "REGION DE CARGA QA OCULTA",
          stock: 2,
          isHidden: true,
        },
        {
          id: "audit-carga-agotada",
          modelo: "REGION DE CARGA QA AGOTADA",
          stock: 0,
          isHidden: false,
        },
        {
          id: "audit-carga-flex",
          modelo: "FLEX DE CARGA QA EXCLUIDO",
          stock: 2,
          isHidden: false,
        },
      ].map((row) => ({
        marca: "QA",
        categoria: "REPUESTO",
        calidad: "ORIGINAL",
        precio: 5,
        ...row,
      })),
    ]);
    const noteCustomer = "5350000048";
    assert.equal(
      await identity.processWhatsAppAiMessage(
        "Pantalla de Xiaomi Redmi Note 10 Pro",
        noteCustomer,
      ),
      "¿Tu teléfono es la versión 4G o 5G?",
    );
    assert.match(
      await identity.processWhatsAppAiMessage("4G", noteCustomer),
      /NOTE 10 PRO 4G[\s\S]*99 USD/,
    );
    assert.equal(
      await identity.processWhatsAppAiMessage("5G", noteCustomer),
      "Este modelo está agotado.",
    );
    const chargingCustomer = "5350000049";
    for (const message of [
      "Dime todas las regiones de cargas que hay disponibles",
      "Todas",
    ]) {
      const reply = await identity.processWhatsAppAiMessage(
        message,
        chargingCustomer,
      );
      assert.match(
        reply,
        /Centros de carga disponibles[\s\S]*REGION DE CARGA QA VISIBLE/,
      );
      assert.doesNotMatch(reply, /QA OCULTA|QA AGOTADA|QA EXCLUIDO/);
    }
    assert.match(
      await identity.processWhatsAppAiMessage(
        "Batería d iPhone 11?",
        "5350000050",
      ),
      /No encontré una batería que coincida.*HUMANO/,
    );
    console.log(
      "PASS: recorrido de chats auditados en MongoDB, aclaración 4G/5G, centros disponibles y batería sin coincidencia",
    );
    await Product.create([
      {
        id: "quote-12-incell",
        marca: "IPHONE",
        modelo: "IPHONE 12 PRO MAX",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 27,
        stock: 0,
        isHidden: false,
      },
      {
        id: "quote-12-oled",
        marca: "IPHONE",
        modelo: "IPHONE 12 PRO MAX",
        categoria: "DISPLAY",
        calidad: "OLED SOFT 120HZ DIAG",
        precio: 50,
        stock: 1,
        isHidden: false,
      },
      {
        id: "quote-15-incell",
        marca: "IPHONE",
        modelo: "IPHONE 15 PRO",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: 22,
        stock: 1,
        isHidden: false,
      },
      {
        id: "quote-14-oled",
        marca: "IPHONE",
        modelo: "IPHONE 14 PRO MAX",
        categoria: "DISPLAY",
        calidad: "OLED SOFT 120HZ DIAG",
        precio: 85,
        stock: 1,
        isHidden: false,
      },
    ]);
    const multiQuote = await identity.processWhatsAppAiMessage(
      "Pantalla de iPhone 12 pro Max\nPantalla de iPhone 15 pro\nPantalla de iPhone 14 Pro Max",
      "5350000018",
    );
    assert.match(multiQuote, /50 USD/);
    assert.match(multiQuote, /22 USD/);
    assert.match(multiQuote, /85 USD/);
    assert.doesNotMatch(
      multiQuote,
      /27 USD|agotado|referencia|12 PRO MAX · INCELL/i,
    );
    const unavailableQuality = await identity.processWhatsAppAiMessage(
      "Pantalla iPhone 12 Pro Max INCELL",
      "5350000018",
    );
    assert.equal(unavailableQuality, "Este modelo está agotado.");
    await identity.processWhatsAppAiMessage(
      "Pantalla iPhone 15 Pro",
      "5350000018",
    );
    await Product.updateOne({ id: "quote-15-incell" }, { $set: { stock: 0 } });
    const unavailableConversion = await identity.processWhatsAppAiMessage(
      "En CUP",
      "5350000018",
    );
    assert.equal(unavailableConversion, "Este modelo está agotado.");
    const unavailablePhoto = await identity.processWhatsAppAiMessage(
      "Foto pantalla iPhone 15 Pro",
      "5350000018",
    );
    assert.equal(unavailablePhoto, "Este modelo está agotado.");
    console.log(
      "PASS: cotización múltiple omite variantes agotadas; agotados sin precios ni fotos, incluso al convertir una cotización anterior",
    );
    console.log(
      "PASS: precios y disponibilidad sin proveedor IA, reintento contextual y variantes Note 9/Pro/Note 11 4G sin mezclar compatibilidades",
    );
    const handoffPhone = "5350000051";
    const handoffKey = `bridge:${handoffPhone}:qa-handoff`;
    const originalHandoffLogUpdate = WhatsAppLog.updateOne;
    try {
      WhatsAppLog.updateOne = async function (filter, update, ...args) {
        if (update?.$set?.actionExecuted === "ATENCION_HUMANA")
          throw new Error("QA: registro de derivación no disponible");
        return originalHandoffLogUpdate.call(this, filter, update, ...args);
      };
      await assert.rejects(
        inbox.receiveMessage(
          "qa-handoff",
          handoffPhone,
          "¿Puedo hablar con una persona?",
        ),
        /registro de derivación/,
      );
    } finally {
      WhatsAppLog.updateOne = originalHandoffLogUpdate;
    }
    assert.equal(
      await states.BotConversation.findById(handoffPhone).lean(),
      null,
    );
    assert.equal(
      await states.BotOutbound.countDocuments({ to: handoffPhone }),
      0,
    );
    assert.equal(
      (await states.BotInbox.findById(handoffKey)).status,
      "receiving",
    );
    await inbox.receiveMessage(
      "qa-handoff",
      handoffPhone,
      "¿Puedo hablar con una persona?",
    );
    await inbox.receiveMessage(
      "qa-handoff",
      handoffPhone,
      "¿Puedo hablar con una persona?",
    );
    const handoff = await states.BotConversation.findById(handoffPhone).lean();
    assert.equal(handoff.paused, true);
    assert.equal(handoff.attentionEpoch, 1);
    assert.match(
      (await WhatsAppLog.findOne({ messageId: handoffKey })).botReply,
      /solicitud de atención humana quedó registrada/,
    );
    assert.equal(
      await states.BotOutbound.countDocuments({ to: handoffPhone }),
      1,
    );
    const followupKey = await inbox.receiveMessage(
      "qa-handoff-repeat",
      handoffPhone,
      "HUMANO",
    );
    assert.equal(
      (await states.BotConversation.findById(handoffPhone)).attentionEpoch,
      1,
    );
    assert.match(
      (await WhatsAppLog.findOne({ messageId: followupKey })).botReply,
      /ya está pausada/,
    );
    console.log(
      "PASS: derivación solicitada por cliente revierte acuse y pausa ante fallo, recupera el reintento y reconoce una pausa existente",
    );
    const blockedHandoffPhone = "5350000052";
    assert.equal(
      (await configRequest("add_blacklist", blockedHandoffPhone)).status,
      200,
    );
    const blockedKey = await inbox.receiveMessage(
      "qa-blocked-handoff",
      blockedHandoffPhone,
      "HUMANO",
    );
    assert.equal(
      await states.BotConversation.findById(blockedHandoffPhone).lean(),
      null,
    );
    assert.equal(
      await states.BotOutbound.countDocuments({ to: blockedHandoffPhone }),
      0,
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: blockedKey })).actionExecuted,
      "",
    );
    console.log(
      "PASS: HUMANO desde un contacto bloqueado no pausa ni genera acuse",
    );
    console.log(
      "Integración completa en base aislada; no se cambiaron permisos del negocio.",
    );
  } finally {
    // Only this explicitly named, freshly generated database may be removed.
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_bot_verification_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exitCode = 1;
});
