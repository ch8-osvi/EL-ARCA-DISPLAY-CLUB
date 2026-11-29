// Writes only to a newly generated temporary database; never the business DB.
require("./local-network.cjs");
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const mongoose = require("mongoose");
const { loadSource } = require("./tests/helpers/load-source.cjs");
const original = process.env.MONGODB_URI;
if (!original) throw new Error("MONGODB_URI requerido");
const database = "codex_admin_verification_" + randomBytes(6).toString("hex");
const uri = new URL(original);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
process.env.WHATSAPP_PROVIDER = "bridge";
const cache = new Map();
const load = (file) => loadSource(file, {}, cache);

async function main() {
  try {
    const connect = load("src/lib/mongoose.ts").default;
    const stock = load("src/app/api/stock/route.ts");
    const knowledge = load("src/app/api/whatsapp/admin/knowledge/route.ts");
    const analytics = load("src/app/api/analytics/route.ts");
    const manualSend = load("src/app/api/whatsapp/admin/send/route.ts");
    const logRoutes = load("src/app/api/whatsapp/admin/stats/route.ts");
    const conversationRoutes = load(
      "src/app/api/whatsapp/admin/conversations/route.ts",
    );
    const campaignRoutes = load(
      "src/app/api/whatsapp/admin/campaigns/route.ts",
    );
    const { applyMetaReceipt } = load("src/lib/whatsapp/providerReceipt.ts");
    const { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts");
    const { Visit } = load("src/lib/models/Visit.ts");
    const { Product } = load("src/lib/models/Product.ts");
    const { StockHistory } = load("src/lib/models/StockHistory.ts");
    const { BotKnowledge } = load("src/lib/models/BotKnowledge.ts");
    const { BotOperation, BotOutbound, BotConversation, BotContact } = load(
      "src/lib/models/BotState.ts",
    );
    const { businessFields } = load("src/lib/whatsapp/customerPolicy.ts");
    await connect();
    assert.equal(mongoose.connection.name, database);
    for (const model of Object.values(mongoose.models)) await model.init();
    const token = await load("src/lib/security/session.ts").createSession();
    await load("src/lib/security/admin.ts").registerSession(token);
    function request(path, body, method = "POST") {
      return new Request("https://admin-verification.test" + path, {
        method,
        headers: {
          cookie: "el_arca_admin_session=" + token,
          origin: "https://admin-verification.test",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    }
    await Product.create({
      id: "stock-retry",
      marca: "QA",
      modelo: "RETRY",
      calidad: "ORIGINAL",
      precio: 1,
      stock: 10,
    });
    const entry = {
      action: "add",
      productId: "stock-retry",
      qty: 3,
      reason: "QA",
      requestId: "qa-stock-entry-001",
    };
    const responses = await Promise.all([
      stock.POST(request("/api/stock", entry)),
      stock.POST(request("/api/stock", entry)),
    ]);
    assert.deepEqual(
      responses.map((r) => r.status),
      [200, 200],
    );
    assert.equal((await Product.findOne({ id: entry.productId })).stock, 13);
    assert.equal(
      await StockHistory.countDocuments({ requestId: entry.requestId }),
      1,
    );
    assert.equal(
      (await stock.POST(request("/api/stock", { ...entry, qty: 9 }))).status,
      409,
    );
    assert.equal((await Product.findOne({ id: entry.productId })).stock, 13);
    console.log(
      "PASS: entrada concurrente suma una vez y rechaza ID reutilizado con otro contenido",
    );
    await StockHistory.insertMany(
      Array.from({ length: 105 }, (_, i) => ({
        productId: "qa-history-pagination",
        productName: "QA histórico",
        type: i % 2 ? "salida" : "entrada",
        qty: 1,
        stockBefore: i % 2 ? 3 : 2,
        stockAfter: i % 2 ? 2 : 3,
        createdAt: new Date("2026-11-02T00:00:00.000Z"),
      })),
    );
    let historyCursor = null;
    const historyIds = [];
    for (const size of [50, 50, 5]) {
      const response = await stock.GET(
        new Request(
          "https://admin-verification.test/api/stock?productId=qa-history-pagination" +
            (historyCursor
              ? "&before=" + encodeURIComponent(historyCursor)
              : ""),
          { headers: { cookie: "el_arca_admin_session=" + token } },
        ),
      );
      assert.equal(response.status, 200);
      const page = await response.json();
      assert.equal(page.history.length, size);
      assert.equal(page.hasMore, size === 50);
      historyIds.push(...page.history.map((x) => String(x._id)));
      historyCursor = page.cursor;
    }
    assert.equal(new Set(historyIds).size, 105);
    assert.deepEqual(historyIds, [...historyIds].sort().reverse());
    console.log(
      "PASS: 105 movimientos con la misma fecha se recorren en tres páginas sin saltos ni duplicados",
    );

    const before = Object.fromEntries(
      Object.keys(businessFields).map((key) => [key, "QA anterior"]),
    );
    const after = Object.fromEntries(
      Object.keys(businessFields).map((key) => [key, "QA nuevo"]),
    );
    await BotKnowledge.create({ _id: "business", ...before });
    const originalCreate = BotOperation.create;
    try {
      BotOperation.create = async () => {
        throw new Error("QA: fallo de auditoría simulado");
      };
      assert.equal(
        (
          await knowledge.PUT(
            request("/api/whatsapp/admin/knowledge", after, "PUT"),
          )
        ).status,
        503,
      );
    } finally {
      BotOperation.create = originalCreate;
    }
    let stored = await BotKnowledge.findById("business").lean();
    for (const key of Object.keys(before))
      assert.equal(stored[key], before[key]);
    assert.equal(
      (
        await knowledge.PUT(
          request("/api/whatsapp/admin/knowledge", after, "PUT"),
        )
      ).status,
      200,
    );
    stored = await BotKnowledge.findById("business").lean();
    for (const key of Object.keys(after)) assert.equal(stored[key], after[key]);
    assert.equal(await BotOperation.countDocuments({ actor: "web-admin" }), 1);
    console.log(
      "PASS: información comercial y auditoría se guardan juntas; fallo revierte cambios",
    );
    await Visit.insertMany([
      { visitorId: "qa-a", createdAt: new Date() },
      { visitorId: "qa-a", createdAt: new Date() },
      { visitorId: "qa-b", createdAt: new Date() },
      { visitorId: "qa-old", createdAt: new Date(Date.now() - 72 * 3600000) },
    ]);
    const statsResponse = await analytics.GET(
      new Request("https://admin-verification.test/api/analytics", {
        headers: { cookie: "el_arca_admin_session=" + token },
      }),
    );
    assert.equal(statsResponse.status, 200);
    assert.deepEqual((await statsResponse.json()).stats, {
      totalVisits: 4,
      uniqueVisitors: 3,
      todayVisits: 3,
      todayUnique: 2,
    });
    console.log(
      "PASS: estadísticas cuentan únicos en la base y separan visitas repetidas y días anteriores",
    );
    const manual = {
      to: "15550000009",
      text: "Mensaje sintético QA",
      requestId: "qa-manual-transaction-001",
      takeAttention: true,
    };
    const sent = await Promise.all([
      manualSend.POST(request("/api/whatsapp/admin/send", manual)),
      manualSend.POST(request("/api/whatsapp/admin/send", manual)),
    ]);
    assert.deepEqual(sent.map((r) => r.status).sort(), [200, 202]);
    const manualId = "manual:" + manual.requestId;
    assert.equal(await BotOutbound.countDocuments({ _id: manualId }), 1);
    assert.equal(await WhatsAppLog.countDocuments({ messageId: manualId }), 1);
    assert.equal((await BotConversation.findById(manual.to)).attentionEpoch, 1);
    await BotOutbound.updateOne(
      { _id: manualId },
      { $set: { status: "sent" } },
    );
    assert.equal(
      (
        await (
          await manualSend.POST(request("/api/whatsapp/admin/send", manual))
        ).json()
      ).status,
      "sent",
    );
    for (const patch of [
      { text: "Otro texto" },
      { to: "15550000007" },
      { takeAttention: false },
    ])
      assert.equal(
        (
          await manualSend.POST(
            request("/api/whatsapp/admin/send", { ...manual, ...patch }),
          )
        ).status,
        409,
      );
    console.log(
      "PASS: respuesta manual concurrente crea una cola y un registro; repeticiones conservan estado y contenido",
    );
    const failedManual = {
      ...manual,
      to: "15550000008",
      requestId: "qa-manual-rollback-001",
    };
    const originalLogUpdate = WhatsAppLog.updateOne;
    try {
      WhatsAppLog.updateOne = async () => {
        throw new Error("QA: fallo del registro del mensaje");
      };
      assert.equal(
        (
          await manualSend.POST(
            request("/api/whatsapp/admin/send", failedManual),
          )
        ).status,
        503,
      );
    } finally {
      WhatsAppLog.updateOne = originalLogUpdate;
    }
    assert.equal(
      await BotOutbound.exists({ _id: "manual:" + failedManual.requestId }),
      null,
    );
    assert.equal(await BotConversation.exists({ _id: failedManual.to }), null);
    console.log(
      "PASS: fallo de registro revierte la cola manual y la pausa; no se transmiten mensajes",
    );
    const profilePhone = "15550000019";
    await WhatsAppLog.create({
      messageId: "qa-profile",
      senderPhone: profilePhone,
      role: "client",
      userMessage: "QA",
      botReply: "QA",
      outboundId: "qa-profile-auto",
      status: "queued",
    });
    await BotContact.create({
      _id: profilePhone,
      alias: "Anterior QA",
      review: "open",
    });
    await BotConversation.create({
      _id: profilePhone,
      paused: false,
      attentionEpoch: 0,
    });
    await BotOutbound.create({
      _id: "qa-profile-auto",
      to: profilePhone,
      provider: "bridge",
      automatic: true,
      status: "queued",
    });
    const originalOperationCreate = BotOperation.create;
    try {
      BotOperation.create = async () => {
        throw new Error("QA: auditoría no disponible");
      };
      for (const action of ["profile", "pause"]) {
        const response = await conversationRoutes.PATCH(
          request(
            "/api/whatsapp/admin/conversations",
            {
              action,
              phone: profilePhone,
              alias: "Nuevo QA",
              review: "resolved",
            },
            "PATCH",
          ),
        );
        assert.equal(response.status, 503);
      }
    } finally {
      BotOperation.create = originalOperationCreate;
    }
    assert.equal(
      (await BotContact.findById(profilePhone)).alias,
      "Anterior QA",
    );
    assert.equal((await BotContact.findById(profilePhone)).review, "open");
    assert.equal((await BotConversation.findById(profilePhone)).paused, false);
    assert.equal(
      (await BotConversation.findById(profilePhone)).attentionEpoch,
      0,
    );
    assert.equal(
      (await BotOutbound.findById("qa-profile-auto")).status,
      "queued",
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: "qa-profile" })).status,
      "queued",
    );
    for (const action of ["profile", "pause", "resume"]) {
      const response = await conversationRoutes.PATCH(
        request(
          "/api/whatsapp/admin/conversations",
          {
            action,
            phone: profilePhone,
            alias: "Nuevo QA",
            review: "resolved",
          },
          "PATCH",
        ),
      );
      assert.equal(response.status, 200);
    }
    assert.equal((await BotContact.findById(profilePhone)).alias, "Nuevo QA");
    assert.equal((await BotContact.findById(profilePhone)).review, "resolved");
    assert.equal((await BotConversation.findById(profilePhone)).paused, false);
    assert.equal(
      (await BotConversation.findById(profilePhone)).attentionEpoch,
      2,
    );
    assert.equal(
      (await BotOutbound.findById("qa-profile-auto")).status,
      "cancelled",
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: "qa-profile" })).status,
      "cancelled",
    );
    assert.equal(
      await BotOperation.countDocuments({ "actions.phone": profilePhone }),
      3,
    );
    console.log(
      "PASS: perfiles, pausa, cancelación de cola y registros son atómicos; el fallo de auditoría revierte todas las escrituras",
    );
    await BotOutbound.create({
      _id: "qa-meta-receipt",
      provider: "meta",
      providerId: "provider-qa-meta",
      status: "sent",
    });
    await WhatsAppLog.create([
      {
        messageId: "qa-meta-log",
        outboundId: "qa-meta-receipt",
        senderPhone: "15550000111",
        role: "client",
        userMessage: "QA",
        botReply: "QA",
        status: "queued",
      },
      {
        messageId: "qa-meta-receipt",
        senderPhone: "15550000111",
        role: "admin",
        userMessage: "QA",
        botReply: "QA",
        status: "queued",
      },
    ]);
    const originalReceiptLogUpdate = WhatsAppLog.updateMany;
    try {
      WhatsAppLog.updateMany = async () => {
        throw new Error("QA: historial de recibos no disponible");
      };
      await assert.rejects(
        applyMetaReceipt("provider-qa-meta", "delivered"),
        /historial de recibos/,
      );
    } finally {
      WhatsAppLog.updateMany = originalReceiptLogUpdate;
    }
    assert.equal(
      (await BotOutbound.findById("qa-meta-receipt")).deliveryLogPending,
      true,
    );
    await applyMetaReceipt("provider-qa-meta", "failed");
    assert.equal(
      (await BotOutbound.findById("qa-meta-receipt")).status,
      "delivered",
    );
    assert.equal(
      await WhatsAppLog.countDocuments({
        senderPhone: "15550000111",
        status: "delivered",
      }),
      2,
    );
    assert.equal(
      (await BotOutbound.findById("qa-meta-receipt")).deliveryLogPending,
      false,
    );
    await applyMetaReceipt("provider-qa-meta", "read");
    await applyMetaReceipt("provider-qa-meta", "delivered");
    await applyMetaReceipt("provider-qa-meta", "failed");
    assert.equal(
      (await BotOutbound.findById("qa-meta-receipt")).status,
      "read",
    );
    assert.equal(
      await WhatsAppLog.countDocuments({
        senderPhone: "15550000111",
        status: "read",
      }),
      2,
    );
    const readAt = (
      await BotOutbound.findById("qa-meta-receipt")
    ).readAt.getTime();
    await applyMetaReceipt("provider-qa-meta", "read");
    assert.equal(
      (await BotOutbound.findById("qa-meta-receipt")).readAt.getTime(),
      readAt,
    );
    await BotOutbound.create({
      _id: "qa-whapi-history",
      provider: "whapi",
      status: "sent",
      deliveryLogPending: true,
    });
    await WhatsAppLog.create({
      messageId: "qa-whapi-history",
      senderPhone: "15550000112",
      role: "admin",
      userMessage: "QA",
      botReply: "QA",
      status: "queued",
    });
    const originalFetch = global.fetch;
    try {
      process.env.WHATSAPP_PROVIDER = "whapi";
      global.fetch = async () => {
        throw new Error("QA: transportes bloqueados durante recuperación");
      };
      await load("src/lib/whatsapp/providers.ts").dispatchProviderMessages();
    } finally {
      global.fetch = originalFetch;
      process.env.WHATSAPP_PROVIDER = "bridge";
    }
    assert.equal(
      (await BotOutbound.findById("qa-whapi-history")).deliveryLogPending,
      false,
    );
    assert.equal(
      (await WhatsAppLog.findOne({ messageId: "qa-whapi-history" })).status,
      "sent",
    );
    console.log(
      "PASS: Meta actualiza cola e historial sin regresión, conserva fecha de lectura y recupera errores de historial; Whapi repara historial sin transmitir",
    );
    await WhatsAppLog.insertMany(
      Array.from({ length: 80 }, (_, i) => ({
        messageId: "qa-index-" + i,
        senderPhone: "15550000222",
        role: "client",
        userMessage: "QA",
        botReply: "QA",
        createdAt: new Date(Date.now() - i * 1000),
      })),
    );
    for (const [name, query] of [
      [
        "historial reciente",
        WhatsAppLog.find({ deletedAt: { $exists: false } })
          .sort({ createdAt: -1, _id: -1 })
          .limit(10),
      ],
      [
        "historial por contacto",
        WhatsAppLog.find({
          senderPhone: "15550000111",
          deletedAt: { $exists: false },
        })
          .sort({ createdAt: -1, _id: -1 })
          .limit(51),
      ],
      [
        "recibo por proveedor",
        BotOutbound.find({ provider: "meta", providerId: "provider-qa-meta" }),
      ],
    ]) {
      const plan = await query.explain("executionStats");
      const winning = JSON.stringify(plan.queryPlanner.winningPlan);
      assert.ok(
        !winning.includes('"stage":"SORT"'),
        name + ": ordenación en memoria",
      );
      assert.ok(
        !winning.includes('"stage":"COLLSCAN"'),
        name + ": barrido completo",
      );
      console.log(
        "PASS: índice usado sin SORT/COLLSCAN en " +
          name +
          "; documentos examinados=" +
          plan.executionStats.totalDocsExamined,
      );
    }
    for (const [path, route] of [
      ["stats", logRoutes],
      ["conversations", conversationRoutes],
      ["campaigns", campaignRoutes],
    ]) {
      const response = await route.GET(
        new Request(
          "https://admin-verification.test/api/whatsapp/admin/" +
            path +
            "?page=1.5",
          { headers: { cookie: "el_arca_admin_session=" + token } },
        ),
      );
      assert.equal(response.status, 400);
    }
    const retained = await WhatsAppLog.create({
      messageId: "qa-retention-active",
      senderPhone: "15550000001",
      role: "client",
      userMessage: "QA",
      botReply: "QA",
      expiresAt: new Date(Date.now() + 90 * 86400000),
    });
    const archiveRequest = () =>
      new Request(
        "https://admin-verification.test/api/whatsapp/admin/stats?id=" +
          retained._id,
        {
          method: "DELETE",
          headers: {
            cookie: "el_arca_admin_session=" + token,
            origin: "https://admin-verification.test",
          },
        },
      );
    assert.equal(
      (await (await logRoutes.DELETE(archiveRequest())).json()).count,
      1,
    );
    const firstExpiry = (
      await WhatsAppLog.findById(retained._id)
    ).expiresAt.getTime();
    assert.equal(
      (await (await logRoutes.DELETE(archiveRequest())).json()).count,
      0,
    );
    assert.equal(
      (await WhatsAppLog.findById(retained._id)).expiresAt.getTime(),
      firstExpiry,
    );
    assert.equal(
      (
        await (
          await logRoutes.PATCH(
            request(
              "/api/whatsapp/admin/stats",
              { id: String(retained._id) },
              "PATCH",
            ),
          )
        ).json()
      ).count,
      1,
    );
    assert.equal(
      (await WhatsAppLog.findById(retained._id)).deletedAt,
      undefined,
    );
    const expired = await WhatsAppLog.create({
      messageId: "qa-retention-expired",
      senderPhone: "15550000001",
      role: "client",
      userMessage: "QA",
      botReply: "QA",
      deletedAt: new Date(Date.now() - 31 * 86400000),
      expiresAt: new Date(Date.now() - 1000),
    });
    assert.equal(
      (
        await (
          await logRoutes.PATCH(
            request(
              "/api/whatsapp/admin/stats",
              { id: String(expired._id) },
              "PATCH",
            ),
          )
        ).json()
      ).count,
      0,
    );
    const stillExpired = await WhatsAppLog.findById(expired._id);
    assert.ok(!stillExpired || stillExpired.deletedAt);
    console.log(
      "PASS: páginas inválidas devuelven 400; archivar dos veces no amplía plazo y recuperar no resucita registros vencidos",
    );
  } finally {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_admin_verification_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((error) => {
  console.error("FAIL:", error.message);
  process.exitCode = 1;
});
