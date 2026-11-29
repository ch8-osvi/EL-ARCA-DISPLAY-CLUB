// Real transactions in a newly named database. OCR and AI never leave this process.
require("./local-network.cjs");
const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const sharp = require("sharp");
const { loadSource } = require("./tests/helpers/load-source.cjs");
const database = "arca_comp_" + randomBytes(6).toString("hex");
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
let opticalFailure = true;
const cache = new Map();
const mocks = {
  "@/lib/security/admin": { requireAdmin: async () => null },
  "@/lib/security/limits": { allowRequest: async () => true },
  "./image": {
    maxImageBytes: 4_000_000,
    prepareCapture: async (bytes) => sharp(bytes).png().toBuffer(),
    readCapture: async () => {
      if (opticalFailure) throw Error("synthetic OCR failure");
      return [
        {
          brand: "SAMSUNG",
          models: "A5",
          quality: "ORIGINAL S/M",
          price: "14 USD",
          status: "available",
          source: "A5 14 USD",
          warnings: [],
        },
      ];
    },
  },
  "./vision": {
    readUnstructuredCapture: async () => {
      throw Error("External AI disabled");
    },
  },
};
const load = (file) => loadSource(file, mocks, cache);
async function main() {
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const { Product } = load("src/lib/models/Product.ts");
    const { StockHistory } = load("src/lib/models/StockHistory.ts");
    const { Competitors, Publications, Offers, Changes, Captures } = load(
      "src/lib/competition/store.ts",
    );
    const service = load("src/lib/competition/service.ts");
    const route = load("src/app/api/admin/seguimiento/route.ts");
    for (const model of Object.values(mongoose.models)) await model.init();
    await Product.create({
      id: "own-qa-stock",
      marca: "SAMSUNG",
      modelo: "A12",
      calidad: "ORIGINAL",
      precio: 25,
      stock: 9,
    });
    const ownBefore = JSON.stringify(await Product.find().lean());
    async function post(body, status = 200) {
      const response = await route.POST(
        new Request("https://qa.local/api/admin/seguimiento", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      );
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      return data;
    }
    const { competitorId } = await post({
      action: "createCompetitor",
      name: "Competidor QA",
      currency: "USD",
    });
    await post(
      { action: "createCompetitor", name: "COMPETIDOR QA", currency: "USD" },
      409,
    );
    await post(
      {
        action: "createDraft",
        competitorId,
        draftId: randomUUID(),
        date: "2026-02-30",
      },
      400,
    );
    async function draft(date, complete, text) {
      const draftId = randomUUID();
      const input = {
        action: "createDraft",
        competitorId,
        draftId,
        date,
        complete,
      };
      await post(input);
      await post(input);
      assert.equal(await Publications.countDocuments({ _id: draftId }), 1);
      await post({ action: "addText", draftId, version: 0, text });
      const first = await service.detail(draftId);
      await post({
        action: "addText",
        draftId,
        version: first.publication.version,
        text,
      });
      assert.equal(
        (await service.detail(draftId)).publication.rows.length,
        first.publication.rows.length,
      );
      return draftId;
    }
    async function amend(draftId, action, input = {}, status = 200) {
      const { publication } = await service.detail(draftId);
      return post(
        { draftId, action, version: publication.version, ...input },
        status,
      );
    }
    async function review(draftId) {
      const { publication } = await service.detail(draftId);
      for (const row of publication.rows)
        await amend(draftId, "saveRow", {
          ...row,
          rowId: row.id,
          partId: row.partId,
          remember: true,
        });
      for (const part of publication.parts)
        await amend(draftId, "reviewPart", { partId: part.id, checked: true });
    }
    async function confirm(draftId) {
      const { publication, competitor } = await service.detail(draftId);
      return post({
        action: "confirm",
        draftId,
        version: publication.version,
        competitorVersion: competitor.version,
      });
    }
    const first = await draft(
      "2026-11-20",
      true,
      "SAMSUNG\nA12 ORIGINAL S/M 12 USD\nG20 ORIGINAL S/M 13 USD",
    );
    const detail = await service.detail(first);
    assert.equal(detail.publication.rows.length, 2);
    await post(
      {
        action: "confirm",
        draftId: first,
        version: detail.publication.version,
        competitorVersion: detail.competitor.version,
      },
      422,
    );
    await post(
      {
        action: "metadata",
        draftId: first,
        version: 0,
        date: "2026-11-20",
        complete: true,
      },
      409,
    );
    await review(first);
    await confirm(first);
    const firstChanges = await Changes.countDocuments();
    await post({
      action: "confirm",
      draftId: first,
      version: 0,
      competitorVersion: 0,
    });
    assert.equal(await Changes.countDocuments(), firstChanges);
    assert.equal(await Offers.countDocuments({ status: "available" }), 2);
    console.log(
      "PASS: competitor validation, draft/text deduplication, review gate, stale edits and repeated confirmation",
    );

    const partial = await draft(
      "2026-11-21",
      false,
      "SAMSUNG\nA12 ORIGINAL S/M 11 USD",
    );
    await review(partial);
    await confirm(partial);
    assert.equal(await Offers.countDocuments({ status: "available" }), 2);
    const complete = await draft(
      "2026-11-22",
      true,
      "SAMSUNG\nA12 ORIGINAL S/M 10 USD",
    );
    await review(complete);
    await confirm(complete);
    assert.equal(await Offers.countDocuments({ status: "unlisted" }), 1);
    const live = JSON.stringify(await Offers.find().sort({ _id: 1 }).lean());
    const historic = await draft(
      "2026-11-19",
      true,
      "SAMSUNG\nA12 ORIGINAL S/M 20 USD",
    );
    await review(historic);
    assert.equal((await confirm(historic)).historical, true);
    assert.equal(
      JSON.stringify(await Offers.find().sort({ _id: 1 }).lean()),
      live,
    );
    console.log(
      "PASS: partial publication preserves absences, complete publication records them, historical publication preserves current offers",
    );

    const captureDraft = randomUUID(),
      partId = randomUUID();
    await post({
      action: "createDraft",
      competitorId,
      draftId: captureDraft,
      date: "2026-11-22",
      complete: false,
    });
    const image = await sharp({
      create: { width: 30, height: 30, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    await service.uploadCapture(captureDraft, partId, "Captura QA.png", image);
    await service.uploadCapture(
      captureDraft,
      randomUUID(),
      "Captura repetida.png",
      image,
    );
    assert.equal(
      await Captures.countDocuments({ publicationId: captureDraft }),
      1,
    );
    await amend(captureDraft, "processPart", { partId });
    assert.equal(
      (await service.detail(captureDraft)).publication.parts[0].state,
      "failed",
    );
    opticalFailure = false;
    await amend(captureDraft, "processPart", { partId });
    const optical = await service.detail(captureDraft);
    assert.equal(optical.publication.rows[0].models, "A5");
    opticalFailure = true;
    await amend(captureDraft, "rereadPart", { partId }, 422);
    assert.deepEqual(
      (await service.detail(captureDraft)).publication.rows,
      optical.publication.rows,
    );
    await review(captureDraft);
    await amend(captureDraft, "rereadPart", { partId }, 422);
    const changesBefore = await Changes.countDocuments();
    const realInsert = Changes.insertMany;
    try {
      Changes.insertMany = async () => {
        throw Error("synthetic audit failure");
      };
      const current = await service.detail(captureDraft);
      await post(
        {
          action: "confirm",
          draftId: captureDraft,
          version: current.publication.version,
          competitorVersion: current.competitor.version,
        },
        503,
      );
    } finally {
      Changes.insertMany = realInsert;
    }
    assert.equal(
      (await service.detail(captureDraft)).publication.stage,
      "draft",
    );
    assert.equal(await Changes.countDocuments(), changesBefore);
    assert.equal(
      JSON.stringify(await Offers.find().sort({ _id: 1 }).lean()),
      live,
    );
    await confirm(captureDraft);
    const abandoned = await draft(
      "2026-11-22",
      false,
      "SAMSUNG\nA5 ORIGINAL S/M 99 USD",
    );
    const abandonedPart = (await service.detail(abandoned)).publication.parts[0]
      .id;
    await amend(abandoned, "removePart", { partId: abandonedPart });
    assert.equal((await service.detail(abandoned)).publication.rows.length, 0);
    await amend(abandoned, "discard");
    await assert.rejects(
      service.detail(abandoned),
      (error) => error.status === 404,
    );
    assert.equal(JSON.stringify(await Product.find().lean()), ownBefore);
    assert.equal(await StockHistory.countDocuments(), 0);
    assert.ok(
      (
        await service.browse(
          new URLSearchParams({ view: "history", competitorId }),
        )
      ).count > 0,
    );
    console.log(
      "PASS: capture deduplication, OCR failure/retry, preserved corrections, atomic rollback, discard and history; own inventory untouched",
    );
  } finally {
    try {
      if (
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name === database &&
        /^arca_comp_[a-f0-9]{12}$/.test(database)
      ) {
        await mongoose.connection.dropDatabase();
        console.log("PASS: isolated competition database removed");
      }
    } finally {
      await mongoose.disconnect();
    }
  }
}
main().catch((error) => {
  console.error("FAIL:", error.stack);
  process.exitCode = 1;
});
