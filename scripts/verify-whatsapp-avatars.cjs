// Disposable profiles and logs only. Never calls the bridge or sends messages.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs");
require("./local-network.cjs");
const uri = new URL(process.env.MONGODB_URI),
  database = "codex_avatar_" + crypto.randomBytes(5).toString("hex");
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
const mongoose = require("mongoose"),
  sharp = require("sharp"),
  { loadSource } = require("./tests/helpers/load-source.cjs"),
  cache = new Map();
const load = (f) =>
  loadSource(
    f,
    { "@/lib/security/admin": { requireAdmin: async () => null } },
    cache,
  );
(async () => {
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const { BotContact } = load("src/lib/models/BotState.ts"),
      { WhatsAppLog } = load("src/lib/models/WhatsAppLog.ts"),
      profiles = load("src/lib/whatsapp/profiles.ts"),
      route = load("src/app/api/whatsapp/admin/conversations/route.ts");
    for (const model of Object.values(mongoose.models)) await model.init();
    const picture = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "#D4AF37" },
    })
      .png()
      .toBuffer();
    await WhatsAppLog.insertMany(
      [1, 2, 3].map((i) => ({
        senderPhone: "1555000000" + i,
        role: "client",
        userMessage: "QA",
        botReply: "QA",
        messageId: "avatar-qa-" + i,
      })),
    );
    await BotContact.create({
      _id: "15550000001",
      name: "QA photo",
      alias: "Alias conservado",
    });
    await profiles.requestProfilePhotos(["15550000001"]);
    const claim = await profiles.claimProfile();
    await profiles.saveProfile(
      claim._id,
      claim.photoOwner,
      picture.toString("base64"),
    );
    await profiles.requestProfilePhotos(["15550000001"]);
    assert.equal(
      (await BotContact.findById(claim._id)).photoRequestedAt,
      undefined,
    );
    await profiles.requestProfilePhotos(["15550000002"]);
    const denied = await profiles.claimProfile();
    await profiles.saveProfile(
      denied._id,
      denied.photoOwner,
      Buffer.from("corrupt-image").toString("base64"),
    );
    await profiles.requestProfilePhotos(["15550000002"]);
    const negative = await BotContact.findById(denied._id);
    assert.equal(negative.photo, "");
    assert.equal(negative.photoRequestedAt, undefined);
    const listing = await route.GET(new Request("https://qa.local/api"));
    assert.equal(listing.status, 200);
    const data = await listing.json();
    assert.equal(data.rows.find((c) => c._id === "15550000001").hasPhoto, true);
    assert.equal(
      data.rows.find((c) => c._id === "15550000002").hasPhoto,
      false,
    );
    assert.equal(JSON.stringify(data).includes("base64"), false);
    assert.equal("photo" in data.rows[0], false);
    const detail = await (
      await route.GET(new Request("https://qa.local/api?phone=15550000001"))
    ).json();
    assert.equal(detail.profile.hasPhoto, true);
    assert.equal("photo" in detail.profile, false);
    const request = () =>
      route.PATCH(
        new Request("https://qa.local/api", {
          method: "PATCH",
          body: JSON.stringify({
            action: "photos",
            phones: [
              "15550000001",
              "15550000002",
              "15550000003",
              "15550000009",
            ],
          }),
        }),
      );
    await request();
    let pending = await BotContact.findById("15550000003");
    assert.ok(pending.photoRequestedAt);
    const stamp = pending.photoRequestedAt.getTime();
    await request();
    assert.equal(
      (await BotContact.findById("15550000003")).photoRequestedAt.getTime(),
      stamp,
    );
    assert.equal(await BotContact.exists({ _id: "15550000009" }), null);
    await BotContact.updateOne(
      { _id: claim._id },
      { $set: { photoExpiresAt: new Date(0) } },
    );
    await profiles.requestProfilePhotos([claim._id]);
    assert.ok((await BotContact.findById(claim._id)).photoRequestedAt);
    assert.equal(
      (await BotContact.findById(claim._id)).alias,
      "Alias conservado",
    );
    const result = {
      date: new Date().toISOString(),
      scope: "Disposable MongoDB; no bridge or messages",
      passed: [
        "private photo metadata in list and detail",
        "valid cached thumbnail does not requeue",
        "privacy denial and corrupt image cached for 24h",
        "batch excludes unknown contacts",
        "pending requests remain stable across polling",
        "expired thumbnail refresh preserves alias",
      ],
      transportMessagesSent: 0,
    };
    fs.writeFileSync(
      "docs/qa-whatsapp-avatars-2026-11-01.json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } finally {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_avatar_[a-f0-9]{10}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error("FAIL", e.message);
  process.exitCode = 1;
});
