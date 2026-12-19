// Isolated real MongoDB transactions. No WhatsApp transport, external AI or S3 calls.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs"),
  { Readable } = require("node:stream");
require("./local-network.cjs");
const database = "codex_media_" + crypto.randomBytes(5).toString("hex"),
  uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
process.env.ADMIN_PHONE_NUMBER = "15550000001";
process.env.WHATSAPP_PROVIDER = "bridge";
const mongoose = require("mongoose"),
  sharp = require("sharp"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
let bytes,
  denied = false;
const cache = new Map(),
  mocks = {
    "@/lib/security/admin": {
      requireAdmin: async () =>
        denied ? Response.json({ error: "auth" }, { status: 401 }) : null,
    },
    "../productImageStorage": {
      readProductImage: async () => ({
        Body: Readable.from([bytes]),
        ContentLength: bytes.length,
      }),
    },
    "@/lib/security/bridge": { verifyBridge: () => true },
    "@/lib/whatsapp/providers": { dispatchProviderMessages: async () => {} },
    "@/lib/ai/gemini": {
      queryGemini: async () => {
        throw new Error("Disabled in QA");
      },
    },
  };
const load = (f) => loadSource(f, mocks, cache),
  checks = [];
async function main() {
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const {
      WhatsAppCampaign: Campaign,
      CampaignRecipient: Recipient,
      CampaignConsent: Consent,
    } = load("src/lib/models/WhatsAppCampaign.ts");
    const { BotInbox, BotOutbound, BotConversation } = load(
      "src/lib/models/BotState.ts",
    );
    const { WhatsAppConfig } = load("src/lib/models/WhatsAppConfig.ts");
    const { ProductImage } = load("src/lib/models/ProductImage.ts");
    const { Product } = load("src/lib/models/Product.ts");
    const route = load("src/app/api/whatsapp/admin/campaigns/route.ts"),
      campaigns = load("src/lib/whatsapp/campaigns.ts"),
      bridge = load("src/app/api/whatsapp/bridge/route.ts"),
      media = load("src/lib/whatsapp/media.ts");
    const { advanceDelivery } = load("src/lib/whatsapp/delivery.ts");
    for (const m of Object.values(mongoose.models)) await m.init();
    await WhatsAppConfig.create({
      botPhone: "15550009999",
      botStatus: "online",
      bridgeProtocol: 3,
      lastPingAt: new Date(),
      adminPhones: [],
      blacklistedPhones: [],
    });
    const req = (body) =>
      new Request("https://qa.local/api/whatsapp/admin/campaigns", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const work = async () => {
      const response = await bridge.POST(req({
        action: "work", protocol: 3, connected: true, phone: "15550009999",
        capabilities: ["preparation-hint"],
      }));
      assert.equal(response.status, 200);
      return response.json();
    };
    assert.equal((await work()).preparationPending, false);
    async function post(b, status = 200) {
      await WhatsAppConfig.updateMany({}, { $set: { lastPingAt: new Date() } });
      const r = await route.POST(req(b));
      const data = await r.json();
      assert.equal(r.status, status, JSON.stringify(data));
      return data;
    }
    const id = (await post({ action: "create" })).id;
    const data = {
      action: "save",
      id,
      revision: 0,
      name: "QA",
      text: "Mensaje de prueba",
      contactsText:
        "telefono,nombre\n+15550000002,Ana\n+15550000003,Juan\n+15550000004,Luis\n+15550009999,Bot\n+15550000005,Humano\n+15550000006,Baja",
      consentConfirmed: true,
      consentSource: "Autorización sintética QA",
    };
    await BotConversation.create({ _id: "15550000005", paused: true });
    await campaigns.campaignOptOut("15550000006");
    await post(data);
    assert.equal(
      await Recipient.countDocuments({ campaignId: id, status: "pending" }),
      3,
    );
    assert.equal(
      await Recipient.countDocuments({ campaignId: id, status: "excluded" }),
      3,
    );
    assert.equal((await Consent.findById("15550000006")).optedOut, true);
    await post({ ...data, revision: 0 }, 409);
    checks.push(
      "save revision, consent and exclusions; reimport cannot remove opt-out",
    );
    await Promise.all([
      post({ action: "start", id, revision: 1, confirm: true }),
      post({ action: "start", id, revision: 1, confirm: true }),
    ]);
    assert.equal(await Campaign.countDocuments({ active: true }), 1);
    const other = (await post({ action: "clone", id })).id;
    await post({ action: "start", id: other, revision: 0, confirm: true }, 409);
    checks.push("concurrent start and singleton campaign");
    const inboxId = "service-priority";
    await BotInbox.create({
      _id: inboxId,
      phone: "15550000009",
      text: "Consulta",
      provider: "bridge",
      status: "queued",
      expiresAt: new Date(Date.now() + 60000),
    });
    assert.equal(await campaigns.claimCampaignMessage(), null);
    assert.equal((await work()).preparationPending, true);
    await BotInbox.deleteOne({ _id: inboxId });
    let first = await campaigns.claimCampaignMessage();
    assert.ok(first);
    assert.equal(first.origin, "campaign");
    assert.equal(await campaigns.claimCampaignMessage(), null);
    await BotInbox.create({
      _id: inboxId,
      phone: "15550000009",
      text: "Consulta",
      provider: "bridge",
      status: "queued",
      expiresAt: new Date(Date.now() + 60000),
    });
    assert.equal(await campaigns.allowCampaignSend(first), false);
    await BotInbox.deleteOne({ _id: inboxId });
    await Campaign.updateOne({ _id: id }, { $set: { nextAt: new Date(0) } });
    first = await campaigns.claimCampaignMessage();
    assert.ok(first);
    await post({ action: "pause", id });
    assert.equal(await campaigns.allowCampaignSend(first), false);
    assert.equal(await campaigns.claimCampaignMessage(), null);
    await post({ action: "resume", id, revision: 1 });
    assert.equal(await campaigns.claimCampaignMessage(), null);
    await Campaign.updateOne({ _id: id }, { $set: { nextAt: new Date(0) } });
    first = await campaigns.claimCampaignMessage();
    const deliveryStart = Date.now();
    await advanceDelivery(first._id, "sent", "NATIVE-ONE");
    assert.equal(await campaigns.claimCampaignMessage(), null);
    assert.ok(
      (await Campaign.findById(id)).nextAt.getTime() >= deliveryStart + 10000,
    );
    checks.push(
      "customer priority, pause before relay and ten-second interval from acceptance",
    );
    await Campaign.updateOne({ _id: id }, { $set: { nextAt: new Date(0) } });
    const second = await campaigns.claimCampaignMessage();
    assert.ok(second);
    await campaigns.campaignOptOut(second.to);
    assert.equal(await campaigns.allowCampaignSend(second), false);
    assert.equal(
      (await Recipient.findOne({ outboundId: second._id })).status,
      "excluded",
    );
    checks.push("opt-out after claim cancels unsent delivery");
    await Campaign.updateOne({ _id: id }, { $set: { nextAt: new Date(0) } });
    const third = await campaigns.claimCampaignMessage();
    assert.ok(third);
    await BotOutbound.updateOne(
      { _id: third._id },
      { $set: { leaseUntil: new Date(0) } },
    );
    assert.equal(await campaigns.claimCampaignMessage(), null);
    assert.equal((await Campaign.findById(id)).status, "paused");
    assert.equal((await BotOutbound.findById(third._id)).status, "uncertain");
    await post({ action: "resume", id, revision: 1 }, 409);
    await post({ action: "skip_failed", id, phone: third.to, confirm: true });
    await post({ action: "resume", id, revision: 1 });
    await Campaign.updateOne({ _id: id }, { $set: { nextAt: new Date(0) } });
    assert.equal(await campaigns.claimCampaignMessage(), null);
    assert.equal((await Campaign.findById(id)).status, "completed");
    checks.push(
      "restart with uncertain result stops; reviewed skip never resends",
    );
    const ownerA = await post({ action: "test", id: other, revision: 0 }),
      ownerB = await post({ action: "test", id: other, revision: 0 });
    assert.equal(ownerA.id, ownerB.id);
    assert.equal(await BotOutbound.countDocuments({ _id: ownerA.id }), 1);
    assert.equal((await BotOutbound.findById(ownerA.id)).to, "15550000001");
    process.env.ADMIN_PHONE_NUMBER = "15550009999";
    await post({ action: "test", id: other, revision: 0 }, 409);
    process.env.ADMIN_PHONE_NUMBER = "15550000001";
    checks.push("owner-only stable test ID; bot itself rejected");
    await BotOutbound.updateMany(
      { status: "queued" },
      { $set: { status: "sent" } },
    );
    await post({ action: "start", id: other, revision: 0, confirm: true });
    const cancelled = await campaigns.claimCampaignMessage();
    assert.ok(cancelled);
    await post({ action: "cancel", id: other });
    assert.equal(await campaigns.allowCampaignSend(cancelled), false);
    assert.equal(
      (await BotOutbound.findById(cancelled._id)).status,
      "cancelled",
    );
    checks.push("cancellation fences claimed unsent job");
    const imageId = crypto.randomUUID();
    await ProductImage.create({ _id: imageId, width: 1800, height: 1400 });
    await Product.create({
      id: "qa-c21y",
      marca: "REALME",
      modelo: "C21Y",
      calidad: "ORIGINAL",
      precio: 12,
      stock: 3,
      isHidden: false,
      imageId,
      categoria: "DISPLAY",
    });
    bytes = await sharp({
      create: { width: 1800, height: 1400, channels: 3, background: "#D4AF37" },
    })
      .webp()
      .toBuffer();
    const jpg = await media.outboundImage({
      origin: "service",
      productId: "qa-c21y",
      imageId,
    });
    const meta = await sharp(jpg).metadata();
    assert.equal(meta.format, "jpeg");
    assert.ok(meta.width <= 1200 && meta.height <= 1200);
    assert.ok(jpg.length <= 3 * 1024 * 1024);
    await Product.updateOne({ id: "qa-c21y" }, { $set: { isHidden: true } });
    await assert.rejects(
      media.outboundImage({ origin: "service", productId: "qa-c21y", imageId }),
      (e) => e.status === 403,
    );
    await Product.updateOne({ id: "qa-c21y" }, { $set: { isHidden: false } });
    await load("src/lib/exchangeRate.ts").saveActiveExchangeRate(870);
    const service = load("src/lib/whatsapp/service.ts");
    await Product.create({
      id: "qa-c21",
      marca: "REALME",
      modelo: "C21",
      calidad: "ORIGINAL",
      precio: 13,
      stock: 3,
      isHidden: false,
      categoria: "DISPLAY",
    });
    let photo;
    const sink = {
      onImage: (image) => {
        photo = image;
      },
    };
    for (const query of ["Foto pantalla Realme C21Y", "y la foto", "la foto"]) {
      photo = undefined;
      const reply = await service.processWhatsAppAiMessage(
        query,
        "15550000021",
        sink,
      );
      assert.equal(photo?.productId, "qa-c21y", reply);
      assert.doesNotMatch(reply, /Agotado/i);
      assert.match(reply, /12 USD/);
      assert.doesNotMatch(reply, /13 USD|adjunto/i);
    }
    await Product.updateOne({ id: "qa-c21y" }, { $set: { stock: 0 } });
    photo = undefined;
    const exhausted = await service.processWhatsAppAiMessage(
      "Foto pantalla Realme C21Y", "15550000021", sink,
    );
    assert.equal(photo, undefined);
    assert.match(exhausted, /agotado/i);
    assert.doesNotMatch(exhausted, /12 USD/);
    await Product.updateOne({ id: "qa-c21y" }, { $set: { stock: 3 } });
    photo = undefined;
    const noPhoto = await service.processWhatsAppAiMessage(
      "Foto pantalla Realme C21",
      "15550000022",
      sink,
    );
    assert.equal(photo, undefined);
    assert.match(noPhoto, /13 USD/);
    assert.doesNotMatch(noPhoto, /no (?:tengo|tenemos)|adjunt|sin imagen/i);
    photo = undefined;
    const ambiguity = await service.processWhatsAppAiMessage(
      "foto pantalla Realme",
      "15550000023",
      sink,
    );
    assert.equal(photo, undefined);
    assert.match(ambiguity, /varias referencias|cu[aá]l/i);
    await ProductImage.deleteOne({ _id: imageId });
    photo = undefined;
    await service.processWhatsAppAiMessage(
      "Foto pantalla Realme C21Y",
      "15550000024",
      sink,
    );
    assert.equal(photo, undefined);
    await ProductImage.create({ _id: imageId, width: 1800, height: 1400 });
    checks.push(
      "photo resolution C21/C21Y, repeated context, exhausted, ambiguity and removed/no image without substitution",
    );
    bytes = Buffer.from("corrupt");
    await assert.rejects(
      media.outboundImage({ origin: "service", productId: "qa-c21y", imageId }),
      (e) => e.status === 422,
    );
    bytes = Buffer.alloc(3 * 1024 * 1024 + 1);
    await assert.rejects(
      media.outboundImage({ origin: "service", productId: "qa-c21y", imageId }),
      (e) => e.status === 422,
    );
    checks.push(
      "private image conversion; hidden, corrupt and oversized assets rejected",
    );
    const { enqueueMessage } = load("src/lib/whatsapp/outbox.ts");
    await enqueueMessage(
      "15550000008",
      "Referencia",
      "photo-job",
      "bridge",
      undefined,
      { kind: "image", origin: "service", imageId, productId: "qa-c21y" },
    );
    const old = await BotOutbound.findById("photo-job");
    await enqueueMessage(
      "15550000008",
      "Otra",
      "photo-job",
      "bridge",
      undefined,
      { kind: "image", origin: "service", imageId, productId: "qa-c21y" },
    );
    assert.equal(
      (await BotOutbound.findById("photo-job")).mediaToken,
      old.mediaToken,
    );
    const pull = async (protocol) => {
      const r = await bridge.POST(
        new Request("https://qa.local/api/whatsapp/bridge", {
          method: "POST",
          body: JSON.stringify({ action: "pull", protocol, connected: true }),
        }),
      );
      assert.equal(r.status, 200);
      return r.json();
    };
    const legacy = await pull(2);
    assert.ok(!legacy.messages.some((m) => m.id === "photo-job"));
    const modern = await pull(3);
    assert.ok(
      modern.messages.some((m) => m.id === "photo-job" && m.kind === "image"),
    );
    assert.equal(await media.fallbackPhoto("photo-job"), true);
    assert.equal((await BotOutbound.findById("photo-job")).kind, "text");
    assert.equal((await BotOutbound.findById("photo-job"))._id, "photo-job");
    checks.push(
      "old bridge receives text only; photo fallback preserves job and token deduplication",
    );
    denied = true;
    assert.equal(
      (await route.GET(new Request("https://qa.local/api"))).status,
      401,
    );
    const result = {
      date: new Date().toISOString(),
      scope:
        "Disposable MongoDB, mocked S3 and transport; no customer messages",
      passed: checks,
      transportMessagesSent: 0,
    };
    fs.writeFileSync(
      process.env.QA_REPORT_PATH || "docs/qa-whatsapp-campaigns-integration-2026-11-01.json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } finally {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_media_[a-f0-9]{10}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((e) => {
  console.error("FAIL", e.stack);
  process.exitCode = 1;
});
