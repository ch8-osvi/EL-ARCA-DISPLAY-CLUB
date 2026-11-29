const assert = require("node:assert/strict");
const { test } = require("node:test");
const { loadSource } = require("./helpers/load-source.cjs");

const { attachmentStatus, parseMessage } = loadSource(
  "src/lib/competition/intake.ts",
);
const { comparableVariant, evaluatePublication, modelAliases, priceFromText } =
  loadSource("src/lib/competition/publications.ts");
const { publicationReview } = loadSource("src/lib/competition/review.ts");

const row = (
  id,
  models,
  quality = "Original C/M",
  price = "15.83 USD",
  extra = {},
) => ({
  id,
  partId: "sample",
  source: models,
  brand: "Redmi",
  models,
  quality,
  price,
  status: "infer",
  warnings: [],
  reviewed: false,
  ...extra,
});
const publish = (rows, previous = [], options = {}) =>
  evaluatePublication({
    rows,
    previous,
    date: "2026-11-15",
    publicationId: "sample",
    complete: false,
    historical: false,
    ...options,
  });
const applied = (result) => result.changes.map(({ after }) => after);

test("Modelos en falta afecta solo a su sección y el pie de foto se reconoce", () => {
  const post =
    "⚠️ *Modelos en falta:*\nRedmi\nNote 8\nNote 10 / Note 10S\nDisponibles:\nRedmi Note 15 5G | Original C/M | 48 USD";
  assert.equal(attachmentStatus("⚠️ *Modelos en falta:*"), "sold-out");
  assert.equal(attachmentStatus(post), "infer");
  const rows = parseMessage(post);
  assert.deepEqual(
    rows.map(({ models, status, price }) => [models, status, price]),
    [
      ["Note 8", "sold-out", ""],
      ["Note 10 / Note 10S", "sold-out", ""],
      ["Redmi Note 15 5G", "available", "48 USD"],
    ],
  );
});

test("céntimos, moneda publicada y ofertas con distinta calidad o marco", () => {
  assert.deepEqual(priceFromText("15.83 USD"), {
    cents: 1583,
    currency: "USD",
  });
  assert.deepEqual(priceFromText("7 250,10 CUP"), {
    cents: 725010,
    currency: "CUP",
  });
  assert.deepEqual(priceFromText("11.86USD"), { cents: 1186, currency: "USD" });
  assert.equal(priceFromText("$15.83"), null);
  const result = publish([
    row("1", "Note 8", "Original C/M", "14.50 USD"),
    row("2", "Note 8", "Original", "11.48 USD"),
  ]);
  assert.equal(result.changes.length, 2);
  assert.equal(result.changes[0].after.frame, "with");
  assert.equal(result.changes[1].after.frame, "unknown");
  assert.notEqual(result.changes[0].key, result.changes[1].key);
});

test("líneas sueltas conservan el número de modelo aunque el precio vaya al lado", () => {
  const [first, second, third] = parseMessage(
    "Redmi Note 8 14.50 USD\nRedmi | Redmi 12 | Original | 6 400 CUP\nSamsung A15 Agotado",
  );
  assert.equal(first.models, "Redmi Note 8");
  assert.equal(first.price, "14.50 USD");
  assert.equal(second.price, "6 400 CUP");
  assert.equal(third.status, "sold-out");
});

test("compatibilidades tienen un único precio por fila y 4G/5G conserva el modelo base", () => {
  const cell = "17. X6525 = X6526 = Tecno Spark 20 = BG6M = X6525";
  assert.deepEqual(modelAliases(cell), [
    "X6525",
    "X6526",
    "Tecno Spark 20",
    "BG6M",
  ]);
  assert.deepEqual(modelAliases("Redmi Note 14 4g/5g"), [
    "Redmi Note 14 4g",
    "Redmi Note 14 5g",
  ]);
  const offer = applied(
    publish([
      row("1", cell, "Original", "11.56 USD", {
        brand: "Tecno, Infinix, Itel, ZTE",
      }),
    ]),
  )[0];
  assert.equal(offer.prices.USD, 1156);
  assert.equal(offer.aliases.length, 4);
  assert.equal(comparableVariant(offer, "X6525", "USD"), null);
});

test("avisos ambiguos requieren elección y conservan el último precio conocido", () => {
  const previous = applied(
    publish([row("1", "Note 8"), row("2", "Note 8", "Original", "11.48 USD")]),
  );
  const missing = row("3", "Note 8", "", "", { status: "sold-out" });
  assert.equal(publish([missing], previous).changes.length, 0);
  assert.equal(publish([missing], previous).targets["3"].length, 2);
  const result = publish(
    [{ ...missing, targetKey: previous[1].key }],
    previous,
  );
  assert.equal(result.changes[0].event, "sold-out");
  assert.equal(result.changes[0].after.prices.USD, 1148);
  const restock = publish(
    [row("4", "Note 8", "Original", "12 USD")],
    applied(result),
  );
  assert.equal(restock.changes[0].event, "restocked");
  assert.deepEqual(restock.changes[0].prices, [
    { currency: "USD", direction: "up", after: 1200, before: 1148 },
  ]);
});

test("duplicados, cobertura parcial, ausencias completas y antecedentes", () => {
  const previous = applied(
    publish([row("1", "Note 15 4G"), row("2", "Note 15 5G")]),
  );
  const duplicate = publish(
    [row("3", "Note 15 4G"), row("4", "Note 15 4G", "Original C/M", "14 USD")],
    previous,
    { complete: true },
  );
  assert.equal(duplicate.changes.length, 0);
  assert.deepEqual(Object.keys(duplicate.issues), ["3", "4"]);
  const currency = publish(
    [
      row("3", "Note 15 4G"),
      row("4", "Note 15 4G", "Original C/M", "6000 CUP"),
    ],
    previous,
  );
  assert.equal(currency.changes.length, 1);
  assert.deepEqual(currency.changes[0].after.prices, {
    USD: 1583,
    CUP: 600000,
  });
  const complete = publish(
    [row("3", "Note 15 4G", "Original C/M", "14 USD")],
    previous,
    { complete: true },
  );
  assert.deepEqual(
    complete.changes.map(({ event }) => event),
    ["observed", "unlisted"],
  );
  assert.equal(complete.changes[0].prices[0].direction, "down");
  assert.equal(
    publish([row("5", "Note 15 5G")], applied(complete)).changes[0].event,
    "relisted",
  );
  const historical = publish([row("6", "Note 15 4G")], previous, {
    complete: true,
    historical: true,
  });
  assert.equal(historical.changes.length, 1);
  assert.equal(historical.changes[0].before, null);
});

test("una parte marcada como revisada sigue mostrando sus filas pendientes", () => {
  const rows = [
    row("1", "Note 8", "Original", "14 USD", {
      warnings: ["Verifica el modelo"],
    }),
  ];
  const publication = {
    rows,
    complete: false,
    parts: [{ id: "sample", title: "Captura", checked: true, state: "ready" }],
  };
  const review = publicationReview(publication, publish(rows));
  assert.equal(review.blocked, true);
  assert.equal(review.pendingRows.length, 1);
  assert.match(review.reasons.join(" "), /1 fila necesita revisión/);
  const fixed = [{ ...rows[0], reviewed: true }];
  assert.equal(
    publicationReview({ ...publication, rows: fixed }, publish(fixed)).blocked,
    false,
  );
});

const draftId = "00000000-0000-4000-8000-000000000001";
const partId = "00000000-0000-4000-8000-000000000002";
const rowId = "00000000-0000-4000-8000-000000000003";
function reviewService(rows, optical = async () => []) {
  const draft = {
    _id: draftId,
    competitorId: "competitor",
    date: "2026-11-21",
    complete: false,
    stage: "draft",
    version: 4,
    parts: [
      {
        id: partId,
        title: "Captura",
        kind: "image",
        checked: true,
        state: "ready",
        context: "available",
      },
    ],
    rows: rows.map((r) => ({ ...r, partId })),
  };
  const writes = [];
  const { mutate } = loadSource("src/lib/competition/service.ts", {
    "./store": {
      Publications: {
        findById: () => ({ lean: async () => draft }),
        updateOne: async (filter, update) => {
          writes.push(update);
          return { modifiedCount: 1 };
        },
      },
      Competitors: {
        findById: () => ({
          lean: async () => ({ currency: "USD", aliases: [], version: 0 }),
        }),
      },
      Offers: { find: () => ({ select: () => ({ lean: async () => [] }) }) },
      Captures: {
        findOne: async () => ({
          image: Buffer.from("sample"),
          mime: "image/png",
        }),
      },
    },
    "./image": { readCapture: optical },
  });
  return {
    writes,
    draft,
    send: (input) => mutate({ draftId, partId, version: 4, ...input }),
  };
}

test("marcar la parte como revisada no permite saltarse una lectura dudosa", async () => {
  const service = reviewService([
    row(rowId, "Note 8", "Original", "14 USD", {
      warnings: ["Verifica el modelo"],
    }),
  ]);
  await assert.rejects(
    service.send({ action: "reviewPart", checked: true }),
    /1 fila pendiente/,
  );
  assert.equal(service.writes.length, 0);
});

test("aceptar marca ausente es explícito y no acepta otras dudas", async () => {
  const service = reviewService([
    row(rowId, "Note 8", "Original", "14 USD", { brand: "" }),
  ]);
  await assert.rejects(
    service.send({ action: "reviewPart", checked: true }),
    /fila pendiente/,
  );
  await service.send({
    action: "reviewPart",
    checked: true,
    acceptUnknownBrand: true,
  });
  assert.equal(service.writes[0].$set.rows[0].reviewed, true);
  const doubtful = reviewService([
    row(rowId, "Note 8", "Original", "14 USD", {
      brand: "",
      warnings: ["Comprueba el precio"],
    }),
  ]);
  await assert.rejects(
    doubtful.send({
      action: "reviewPart",
      checked: true,
      acceptUnknownBrand: true,
    }),
    /fila pendiente/,
  );
  assert.equal(doubtful.writes.length, 0);
});

test("guardar una corrección conserva la comprobación de renglones existentes", async () => {
  const service = reviewService([row(rowId, "Note B")]);
  await service.send({
    action: "saveRow",
    rowId,
    brand: "Redmi",
    models: "Note 8",
    quality: "Original",
    price: "14 USD",
    status: "available",
  });
  const saved = service.writes[0].$set;
  assert.equal(saved.rows[0].models, "Note 8");
  assert.equal(saved.rows[0].reviewed, true);
  assert.equal(saved.parts[0].checked, true);
});

test("releer conserva las correcciones manuales y una lectura fallida conserva el borrador", async () => {
  const corrected = reviewService([
    row(rowId, "Note 8", "Original", "14 USD", { reviewed: true }),
  ]);
  await assert.rejects(
    corrected.send({ action: "rereadPart" }),
    /correcciones guardadas/,
  );
  assert.equal(corrected.writes.length, 0);
  const failed = reviewService([row(rowId, "Note B")], async () => {
    throw new Error("OCR failed");
  });
  await assert.rejects(
    failed.send({ action: "rereadPart" }),
    /filas anteriores siguen guardadas/,
  );
  assert.equal(failed.writes.length, 0);
  const stale = reviewService([row(rowId, "Note B")]);
  await assert.rejects(
    stale.send({ action: "rereadPart", version: 3 }),
    /borrador.*cambió/,
  );
});

test("releer sustituye únicamente las filas originales de la captura y exige otra revisión", async () => {
  const service = reviewService([row(rowId, "Note B")], async () => [
    {
      brand: "Redmi",
      models: "Note 8",
      quality: "Original",
      price: "14 USD",
      status: "available",
      source: "Note 8 | Original | 14 USD",
      warnings: [],
    },
  ]);
  await service.send({ action: "rereadPart" });
  const saved = service.writes[0].$set;
  assert.equal(saved.rows.length, 1);
  assert.equal(saved.rows[0].models, "Note 8");
  assert.equal(saved.rows[0].reviewed, false);
  assert.equal(saved.parts[0].checked, false);
});
