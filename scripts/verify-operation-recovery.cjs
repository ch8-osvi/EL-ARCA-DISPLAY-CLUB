// Real transactions, only in this freshly generated database. No bridge or provider is invoked.
require("./local-network.cjs");
const { randomBytes } = require("node:crypto");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { loadSource } = require("./tests/helpers/load-source.cjs");
if (!process.env.MONGODB_URI) throw Error("MONGODB_URI requerido");
const database = "arca_recovery_" + randomBytes(6).toString("hex");
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
process.env.WHATSAPP_PROVIDER = "bridge";
process.env.ADMIN_SESSION_SECRET = randomBytes(32).toString("hex");
const cache = new Map(),
  load = (file) => loadSource(file, {}, cache);
async function run() {
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const products = load("src/app/api/products/route.ts");
    const sales = load("src/app/api/sales/route.ts");
    const operations = load("src/app/api/operations/route.ts");
    const { Product } = load("src/lib/models/Product.ts");
    const { StockHistory } = load("src/lib/models/StockHistory.ts");
    const { MutationReceipt } = load("src/lib/models/MutationReceipt.ts");
    const { BotOutbound } = load("src/lib/models/BotState.ts");
    const { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts");
    const { advanceDelivery } = load("src/lib/whatsapp/delivery.ts");
    const { saveActiveExchangeRate } = load("src/lib/exchangeRate.ts");
    const { createSession } = load("src/lib/security/session.ts");
    const { registerSession } = load("src/lib/security/admin.ts");
    for (const model of Object.values(mongoose.models)) await model.init();
    await saveActiveExchangeRate(900);
    const token = await createSession();
    await registerSession(token);
    const request = (route, body, method = "POST") =>
      new Request("https://qa.test" + route, {
        method,
        headers: {
          cookie: "el_arca_admin_session=" + token,
          origin: "https://qa.test",
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const input = {
      action: "add",
      requestId: "qa-concurrent-add-001",
      product: {
        marca: "QA",
        modelo: "RECOVERY",
        calidad: "ORIGINAL",
        categoria: "DISPLAY",
        precio: 10,
        stock: 3,
      },
    };
    const results = await Promise.all([
      products.POST(request("/api/products", input)),
      products.POST(request("/api/products", input)),
    ]);
    assert.deepEqual(
      results.map((r) => r.status),
      [200, 200],
    );
    const product = await Product.findOne({ modelo: "RECOVERY" });
    assert.equal(product.stock, 3);
    assert.equal(
      await StockHistory.countDocuments({ productId: product.id }),
      1,
    );
    assert.equal(await MutationReceipt.countDocuments(), 1);
    assert.equal(
      (
        await products.POST(
          request("/api/products", {
            ...input,
            product: { ...input.product, stock: 8 },
          }),
        )
      ).status,
      409,
    );
    console.log(
      "PASS: concurrent product creation commits one receipt, one movement and three units; changed retry rejected",
    );
    const failed = {
      ...input,
      requestId: "qa-receipt-rollback-002",
      product: { ...input.product, modelo: "ROLLBACK" },
    };
    const originalCreate = MutationReceipt.create;
    try {
      MutationReceipt.create = async () => {
        throw Error("synthetic receipt failure");
      };
      const response = await products.POST(request("/api/products", failed));
      assert.equal(response.status, 500);
      assert.equal((await response.json()).success, false);
    } finally {
      MutationReceipt.create = originalCreate;
    }
    assert.equal(await Product.countDocuments({ modelo: "ROLLBACK" }), 0);
    assert.equal(
      await StockHistory.countDocuments({ productName: /ROLLBACK/ }),
      0,
    );
    assert.equal(
      (await products.POST(request("/api/products", failed))).status,
      200,
    );
    assert.equal(await Product.countDocuments({ modelo: "ROLLBACK" }), 1);
    console.log(
      "PASS: failed receipt rolls back product and movement; original request safely recovers",
    );
    const lookup = async (kind, id) =>
      (
        await operations.GET(
          request(
            "/api/operations?" + new URLSearchParams({ kind, requestId: id }),
            null,
            "GET",
          ),
        )
      ).json();
    assert.equal(
      (await lookup("product-add", input.requestId)).product.stock,
      3,
    );
    assert.equal(
      (await lookup("product-add", "qa-not-committed-999")).found,
      false,
    );
    const saleInput = {
      action: "create",
      requestId: "qa-sale-recover-003",
      currency: "USD",
      exchangeRate: 900,
      paid: true,
      items: [{ productId: product.id, qty: 1, precioUSD: 10 }],
    };
    const saleResponses = await Promise.all([
      sales.POST(request("/api/sales", saleInput)),
      sales.POST(request("/api/sales", saleInput)),
    ]);
    assert.deepEqual(
      saleResponses.map((r) => r.status),
      [200, 200],
    );
    const savedSale = (await saleResponses[0].json()).sale;
    assert.equal(
      (await lookup("sale", saleInput.requestId)).sale._id,
      savedSale._id,
    );
    assert.equal((await Product.findOne({ id: product.id })).stock, 2);
    const refund = {
      action: "refund",
      requestId: "qa-refund-recover-004",
      saleId: savedSale._id,
      reason: "QA isolated refund",
      returns: [{ productId: product.id, qty: 1, destination: "stock" }],
    };
    const refunds = await Promise.all([
      sales.POST(request("/api/sales", refund)),
      sales.POST(request("/api/sales", refund)),
    ]);
    assert.deepEqual(
      refunds.map((r) => r.status),
      [200, 200],
    );
    assert.equal((await Product.findOne({ id: product.id })).stock, 3);
    assert.equal(
      (await lookup("refund", refund.requestId)).sale.refunds.length,
      1,
    );
    console.log(
      "PASS: sale and refund each recover their original result and move stock exactly once",
    );
    await BotOutbound.create({
      _id: "qa-bridge-receipt",
      to: "15550000001",
      text: "Synthetic; never transmitted",
      provider: "bridge",
      status: "sent",
      providerId: "qa-provider",
      expiresAt: new Date(Date.now() + 86400000),
    });
    await WhatsAppLog.create({
      role: "client",
      messageId: "qa-bridge-receipt",
      outboundId: "qa-bridge-receipt",
      senderPhone: "15550000001",
      userMessage: "QA",
      botReply: "QA",
      status: "sent",
    });
    const originalLog = WhatsAppLog.updateMany;
    try {
      WhatsAppLog.updateMany = async () => {
        throw Error("synthetic log failure");
      };
      await assert.rejects(
        advanceDelivery("qa-bridge-receipt", "read", "qa-provider"),
      );
    } finally {
      WhatsAppLog.updateMany = originalLog;
    }
    const first = await BotOutbound.findById("qa-bridge-receipt").lean();
    assert.equal(first.deliveryLogPending, true);
    for (const status of ["read", "sent", "delivered", "failed"])
      await advanceDelivery("qa-bridge-receipt", status);
    const last = await BotOutbound.findById("qa-bridge-receipt").lean();
    assert.equal(last.status, "read");
    assert.equal(last.readAt.getTime(), first.readAt.getTime());
    assert.equal(last.providerId, "qa-provider");
    assert.equal(last.deliveryLogPending, false);
    assert.equal(
      (await WhatsAppLog.findOne({ outboundId: "qa-bridge-receipt" })).status,
      "read",
    );
    console.log(
      "PASS: duplicate and late bridge receipts preserve first read time and repair logs without any transmission",
    );
    const bulk = load("src/app/api/products/bulk-add/route.ts");
    const repair = load("src/app/api/products/repair/route.ts");
    const ignored = load("src/app/api/duplicados/ignored/route.ts");
    const { IgnoredDuplicate } = load("src/lib/models/IgnoredDuplicate.ts");
    await IgnoredDuplicate.init();
    const item = {
      marca: "QA",
      modelo: "LOTE QA",
      calidad: "ORIGINAL",
      precio: 5,
      stock: 2,
    };
    const quantityBefore = await Product.countDocuments();
    assert.equal(
      (
        await bulk.POST(
          request("/api/products/bulk-add", {
            productos: [item, { ...item, stock: 1.5 }],
          }),
        )
      ).status,
      400,
    );
    assert.equal(await Product.countDocuments(), quantityBefore);
    const bulkResponse = await bulk.POST(
      request("/api/products/bulk-add", { productos: [item] }),
    );
    assert.equal(
      bulkResponse.status,
      200,
      JSON.stringify(await bulkResponse.clone().json()),
    );
    assert.equal((await Product.findOne({ modelo: "LOTE QA" })).stock, 2);
    await Product.create({
      id: "qa-normalize",
      marca: "QA",
      modelo: "G20 (ORIGINAL)",
      calidad: "ORIGINAL",
      precio: 7,
      stock: 4,
    });
    const totalUnits = async () =>
      (await Product.find().lean()).reduce((n, p) => n + p.stock, 0);
    const unitsBefore = await totalUnits();
    for (let attempt = 0; attempt < 2; attempt++)
      assert.equal(
        (await repair.POST(request("/api/products/repair", {}))).status,
        200,
      );
    assert.equal((await Product.findOne({ id: "qa-normalize" })).modelo, "G20");
    assert.equal(await totalUnits(), unitsBefore);
    const pair = {
      productAId: product.id,
      productBId: "qa-normalize",
      pairId: [product.id, "qa-normalize"].sort().join(":::"),
    };
    for (let attempt = 0; attempt < 2; attempt++)
      assert.equal(
        (await ignored.POST(request("/api/duplicados/ignored", pair))).status,
        200,
      );
    assert.equal(
      await IgnoredDuplicate.countDocuments({ pairId: pair.pairId }),
      1,
    );
    assert.ok(
      (
        await (
          await ignored.GET(request("/api/duplicados/ignored", null, "GET"))
        ).json()
      ).ignoredIds.includes(pair.pairId),
    );
    assert.equal(
      (
        await ignored.POST(
          request("/api/duplicados/ignored", {
            ...pair,
            pairId: { $ne: null },
          }),
        )
      ).status,
      400,
    );
    for (let attempt = 0; attempt < 2; attempt++)
      assert.equal(
        (
          await ignored.DELETE(
            request(
              "/api/duplicados/ignored?pairId=" +
                encodeURIComponent(pair.pairId),
              null,
              "DELETE",
            ),
          )
        ).status,
        200,
      );
    assert.equal(
      await IgnoredDuplicate.countDocuments({ pairId: pair.pairId }),
      0,
    );
    const originalIgnore = IgnoredDuplicate.findOneAndUpdate;
    try {
      IgnoredDuplicate.findOneAndUpdate = async () => {
        throw Error("synthetic ignored-pair outage");
      };
      assert.equal(
        (await ignored.POST(request("/api/duplicados/ignored", pair))).status,
        500,
      );
      assert.equal(
        await IgnoredDuplicate.countDocuments({ pairId: pair.pairId }),
        0,
      );
    } finally {
      IgnoredDuplicate.findOneAndUpdate = originalIgnore;
    }
    console.log(
      "PASS: bulk route rejects a partial invalid batch, repair repeats without changing units, ignored pairs deduplicate and recover with no write on failure",
    );
  } finally {
    try {
      if (
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name === database &&
        /^arca_recovery_[a-f0-9]{12}$/.test(database)
      ) {
        await mongoose.connection.dropDatabase();
        console.log("PASS: isolated recovery database removed");
      }
    } finally {
      await mongoose.disconnect();
    }
  }
}
run().catch((error) => {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
});
