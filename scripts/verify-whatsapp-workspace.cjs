// Real MongoDB, disposable database, controlled handler, no transport/provider calls.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs");
require("./local-network.cjs");
const uri = new URL(process.env.MONGODB_URI),
  database = "codex_wa_" + crypto.randomBytes(6).toString("hex");
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
process.env.BOT_GROUP_MESSAGES = "false";
const mongoose = require("mongoose"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
let release,
  started,
  trace = [];
const cache = new Map(),
  mocks = {
    "./service": {
      isPhoneAuthorizedAdmin: async (p) => p === "15550000999",
      isPhoneBlacklisted: async () => false,
      processWhatsAppAiMessage: async (text, phone, options) => {
        trace.push({ phone, text });
        if (text === "HOLD") {
          started?.();
          await new Promise((r) => {
            release = r;
          });
        }
        return (await options.canPublish())
          ? "Respuesta verificada: " + text
          : "";
      },
    },
  };
const load = (f) => loadSource(f, mocks, cache);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
async function main() {
  const checks = [];
  const jobs = [];
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const { BotInbox, BotOutbound, BotConversation } = load(
      "src/lib/models/BotState.ts",
    );
    const inbox = load("src/lib/whatsapp/inbox.ts");
    const startJob = () => {
      const job = inbox.processNextMessage();
      jobs.push(job);
      void job.catch(() => {});
      return job;
    };
    for (const m of Object.values(mongoose.models)) await m.init();
    assert.equal(await inbox.hasPreparationWork(), false);
    // Different users proceed while one handler waits.
    await inbox.receiveMessage("slow", "15550000001", "HOLD");
    assert.equal(await inbox.hasPreparationWork(new Date(Date.now() + 6000)), true);
    let ready;
    const holding = new Promise((r) => {
      ready = r;
    });
    started = ready;
    const slow = startJob();
    await holding;
    await inbox.receiveMessage("fast", "15550000002", "FAST");
    assert.equal(await inbox.processNextMessage(), true);
    assert.ok(await BotOutbound.exists({ to: "15550000002" }));
    // Same phone cannot overtake its active predecessor.
    await inbox.receiveMessage("next", "15550000001", "NEXT");
    assert.equal(await inbox.processNextMessage(), false);
    assert.equal(
      trace.some((t) => t.text === "NEXT"),
      false,
    );
    release();
    await slow;
    await inbox.processNextMessage();
    checks.push("parallel chats and per-chat ordering");
    // Duplicate native message IDs do not create additional inbox or outgoing jobs.
    await inbox.receiveMessage("fast", "15550000002", "FAST");
    assert.equal(await BotInbox.countDocuments({ phone: "15550000002" }), 1);
    checks.push("native ID deduplication");
    // Human pause invalidates in-flight work and sends only its control acknowledgement.
    await inbox.receiveMessage("hold2", "15550000003", "HOLD");
    const holding2 = new Promise((r) => {
      started = r;
    });
    const slow2 = startJob();
    await holding2;
    await inbox.receiveMessage("human", "15550000003", "HUMANO");
    release();
    await slow2;
    assert.equal((await BotConversation.findById("15550000003")).paused, true);
    assert.equal(await BotOutbound.countDocuments({ to: "15550000003" }), 1);
    checks.push("human takeover fences in-flight replies");
    // An expired owner cannot publish, even after a replacement acquired the lock.
    await inbox.receiveMessage("lost", "15550000004", "HOLD");
    const holding3 = new Promise((r) => {
      started = r;
    });
    const slow3 = startJob();
    await holding3;
    await mongoose.models.BotConversationLock.updateOne(
      { _id: "15550000004" },
      { $set: { owner: "replacement", until: new Date(Date.now() + 120000) } },
    );
    release();
    await slow3;
    assert.equal(await BotOutbound.countDocuments({ to: "15550000004" }), 0);
    checks.push("stale worker cannot publish");
    await BotInbox.updateMany(
      { phone: "15550000004" },
      { $set: { status: "failed" } },
    );
    await mongoose.models.BotConversationLock.deleteOne({ _id: "15550000004" });
    // Fragment grouping retains originals, yielding exactly one outbound job.
    process.env.BOT_GROUP_MESSAGES = "true";
    const groupAt = Date.now() - 6000;
    await inbox.receiveMessage(
      "g1",
      "15550000005",
      "pantalla",
      "bridge",
      undefined,
      undefined,
      { receivedAt: groupAt },
    );
    await inbox.receiveMessage(
      "g2",
      "15550000005",
      "A12",
      "bridge",
      undefined,
      undefined,
      { receivedAt: groupAt + 500 },
    );
    await BotInbox.updateMany(
      { phone: "15550000005" },
      { $set: { nextAttemptAt: new Date(0) } },
    );
    await inbox.processNextMessage();
    assert.equal(await BotOutbound.countDocuments({ to: "15550000005" }), 1);
    assert.ok(trace.some((t) => t.text === "pantalla\nA12"));
    const { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts");
    const originals = await WhatsAppLog.find({
      senderPhone: "15550000005",
    }).lean();
    assert.deepEqual(originals.map((x) => x.userMessage).sort(), [
      "A12",
      "pantalla",
    ]);
    checks.push("fragment grouping preserves original messages");
    // Atomic reservations under a small artificial budget, no Gemini call.
    process.env.BOT_DAILY_TOKEN_LIMIT = "100";
    const { reserveTokens } = load("src/lib/ai/tokenBudget.ts");
    const settle = await reserveTokens(60);
    await assert.rejects(reserveTokens(60));
    await settle(20);
    await reserveTokens(60);
    await assert.rejects(reserveTokens(30));
    checks.push("atomic token reservations and settlement");
    process.env.BOT_DAILY_TOKEN_LIMIT = "1000";
    const reservations = await Promise.allSettled(
      Array.from({ length: 5 }, () => reserveTokens(400)),
    );
    assert.ok(reservations.filter((r) => r.status === "fulfilled").length <= 2);
    assert.ok(
      (await mongoose.models.BotTokenBudget.findById("global")).entries.reduce(
        (n, e) => n + e.tokens,
        0,
      ) <= 1000,
    );
    checks.push("concurrent reservations stay within budget");
    // Profile photos are normalized, private, bounded and expire without removing aliases.
    const { BotContact } = load("src/lib/models/BotState.ts");
    const { claimProfile, saveProfile } = load("src/lib/whatsapp/profiles.ts");
    await BotContact.updateOne(
      { _id: "15550000005" },
      { $set: { photoRequestedAt: new Date(), alias: "Perfil QA" } },
    );
    const profile = await claimProfile();
    const sharp = require("sharp");
    const picture = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "#D4AF37" },
    })
      .png()
      .toBuffer();
    await saveProfile(
      profile._id,
      profile.photoOwner,
      picture.toString("base64"),
    );
    let contact = await BotContact.findById(profile._id);
    assert.equal(
      (await sharp(Buffer.from(contact.photo, "base64")).metadata()).width,
      96,
    );
    await BotContact.updateOne(
      { _id: profile._id },
      { $set: { photoExpiresAt: new Date(0) } },
    );
    await claimProfile();
    contact = await BotContact.findById(profile._id);
    assert.equal(contact.photo, undefined);
    assert.equal(contact.alias, "Perfil QA");
    checks.push("profile normalization and expiry preserve contact data");
    // Fair admin priority never bypasses a preceding message in the same chat.
    process.env.BOT_GROUP_MESSAGES = "false";
    for (let i = 0; i < 5; i++)
      await inbox.receiveMessage("a" + i, "15550000999", "ADMIN " + i);
    await inbox.receiveMessage("c", "15550000006", "CLIENT");
    const prior = trace.length;
    for (let i = 0; i < 6; i++) await inbox.processNextMessage();
    const batch = trace.slice(prior);
    assert.ok(batch.findIndex((x) => x.text === "CLIENT") <= 3);
    checks.push("bounded administrator priority");
    const { Product } = load("src/lib/models/Product.ts");
    await Product.create({
      id: "qa-frame",
      marca: "SAMSUNG",
      modelo: "A12",
      categoria: "DISPLAY",
      calidad: "ORIGINAL",
      precio: 10,
      stock: 100,
    });
    await load("src/lib/exchangeRate.ts").saveActiveExchangeRate(880);
    const { proposeActions } = load("src/lib/ai/operations.ts");
    await assert.rejects(
      proposeActions(
        "qa-admin",
        [
          {
            type: "AJUSTAR_STOCK",
            payload: {
              queryProducto: "qa-frame",
              cantidadAgregada: -1,
              motivo: "Prueba",
            },
          },
        ],
        "Agota la pantalla A12 con marco",
      ),
      /no coincide/,
    );
    const large = await proposeActions("qa-admin", [
      {
        type: "CREAR_ORDEN",
        payload: {
          clientName: "Taller QA",
          items: Array.from({ length: 50 }, () => ({
            productQuery: "qa-frame",
            qty: 1,
          })),
          currency: "USD",
          paid: false,
        },
      },
    ]);
    assert.match(large, /Parte 1\//);
    assert.match(large, /50\)/);
    assert.match(large, /500[.,]00 USD/);
    assert.match(large, /PENDIENTE/);
    assert.doesNotMatch(large, /productQuery/);
    assert.equal((await Product.findOne({ id: "qa-frame" })).stock, 100);
    checks.push(
      "wrong-frame mutations rejected; 50-line proposal readable without executing",
    );
    const result = {
      date: new Date().toISOString(),
      scope:
        "Disposable MongoDB; controlled handler; no WhatsApp or Gemini calls",
      passed: checks,
      transportMessagesSent: 0,
    };
    fs.writeFileSync(
      process.env.QA_REPORT_PATH || "docs/qa-whatsapp-workspace-integration-2026-11-01.json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } finally {
    release?.();
    await Promise.allSettled(jobs);
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_wa_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((e) => {
  console.error("FAIL", e.message);
  process.exitCode = 1;
});
