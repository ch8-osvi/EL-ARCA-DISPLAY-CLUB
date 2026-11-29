const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  Module = require("node:module");
const { loadSource } = require("./helpers/load-source.cjs");
const imp = loadSource("src/lib/whatsapp/campaignImport.ts");
const photos = loadSource("src/lib/whatsapp/productPhotos.ts");
const { customerSearchText } = loadSource("src/lib/whatsapp/customer.ts");
test("campañas: CSV con comillas, país, ceros y duplicados sin truncamiento", () => {
  const r = imp.importCampaignContacts(
    'telefono,nombre\r\n"+53 5123 4567","Taller, Juan"\r\n005351234567,Duplicado\r\n51234568,"Ana ""A"""',
  );
  assert.deepEqual(r.contacts, [
    { phone: "5351234567", name: "Taller, Juan" },
    { phone: "5351234568", name: 'Ana "A"' },
  ]);
  assert.equal(r.duplicates.length, 1);
  for (const v of [
    "=5351234567",
    "@5351234567",
    "5.35123E+9",
    "+53+51234567",
    "-5351234567",
    "(5351234567",
    "1234567",
  ])
    assert.equal(imp.campaignPhone(v), "", v);
  const big = Array.from(
    { length: 101 },
    (_, i) => "1555000" + String(i).padStart(4, "0"),
  ).join("\n");
  assert.equal(imp.importCampaignContacts(big).contacts.length, 101);
  assert.equal(imp.importCampaignContacts(big).overLimit, true);
  assert.throws(() => imp.importCampaignContacts("1".repeat(1048577)), /1 MB/);
  assert.throws(
    () => imp.importCampaignContacts("12345678\n".repeat(1001)),
    /1000/,
  );
  assert.throws(() => imp.importCampaignContacts('"sin cerrar'), /comillas/i);
});
test("campañas: baja explícita independiente de consultas o ajustes de inventario", () => {
  for (const t of ["BAJA", "stop", "NO MÁS NOVEDADES!"])
    assert.equal(imp.isCampaignOptOut(t), true);
  for (const t of [
    "baja el precio",
    "tienes batería",
    "no más novedades para ese modelo",
  ])
    assert.equal(imp.isCampaignOptOut(t), false);
});
test("fotos: solicitud explícita, una referencia exacta, agotado y seguimiento", () => {
  const p = {
    id: "c21y",
    marca: "REALME",
    modelo: "C21Y",
    calidad: "ORIGINAL",
    categoria: "DISPLAY",
    precio: 12,
    stock: 0,
    imageId: "11111111-1111-4111-8111-111111111111",
  };
  assert.equal(photos.wantsProductPhoto("No me mandes fotos"), false);
  for (const text of [
    "sin foto, solo precio C21Y",
    "no quiero una foto",
    "no hace falta la fotografía",
  ])
    assert.equal(photos.wantsProductPhoto(text), false);
  assert.equal(photos.wantsProductPhoto("precio C21Y"), false);
  assert.equal(photos.requestedProductImage([p], "Foto C21Y", 870), undefined);
  assert.equal(photos.photoCaption(p, 870), undefined);
  p.stock = 1;
  const result = photos.requestedProductImage([p], "Foto C21Y", 870);
  assert.equal(result.productId, "c21y");
  assert.match(result.caption, /\*Disponible\*/);
  assert.match(result.caption, /\*12 USD\*/);
  assert.equal(
    photos.requestedProductImage([p, { ...p, id: "c21" }], "foto"),
    undefined,
  );
  assert.equal(
    photos.requestedProductImage([{ ...p, imageId: undefined }], "foto"),
    undefined,
  );
  for (const q of [
    "la foto",
    "y la foto",
    "me puedes mandar una foto por favor",
  ])
    assert.match(
      customerSearchText(photos.productPhotoSearch(q), [
        { sender: "user", text: "pantalla Realme C21Y original" },
      ]),
      /C21Y/i,
    );
});
test("multimedia: contenido cifrable persistido antes del relay y reutilizado al reiniciar, sin segunda carga", async () => {
  const f = path.resolve(__dirname, "../../whatsapp-bridge/send-text.js"),
    m = new Module(f, module);
  m.paths = Module._nodeModulePaths(path.dirname(f));
  const original = m.require.bind(m);
  let generated = 0,
    loads = 0,
    fail = true;
  const rows = new Map(),
    sent = [];
  m.require = (id) =>
    id === "@whiskeysockets/baileys"
      ? {
          generateMessageIDV2: () => "STABLE",
          generateWAMessage: async (jid, content) => {
            generated++;
            assert.ok(content.image);
            return {
              message: {
                imageMessage: {
                  caption: content.caption,
                  mediaKey: Buffer.from("key"),
                },
              },
            };
          },
        }
      : original(id);
  m._compile(fs.readFileSync(f, "utf8"), f);
  const state = { version: 2 },
    cache = {
      getRecord: async (id) => rows.get(id),
      put: async (id, message, metadata) => rows.set(id, { message, metadata }),
    };
  const args = {
    sock: {
      user: { id: "owner" },
      relayMessage: async (jid, content, options) => {
        assert.ok(rows.get(options.messageId));
        sent.push({ content, options });
        if (fail) {
          fail = false;
          throw Error("network");
        }
      },
    },
    message: { id: "job", to: "15550000001", kind: "image", text: "Pie" },
    state,
    cache,
    saveState: async () => {},
    loadImage: async () => {
      loads++;
      return Buffer.from("jpeg");
    },
    authorize: async () => true,
  };
  await assert.rejects(
    m.exports.sendQueuedText(args),
    (e) => e.deliveryAttempted === true,
  );
  await m.exports.sendQueuedText({
    ...args,
    state: JSON.parse(JSON.stringify(state)),
  });
  assert.equal(loads, 1);
  assert.equal(generated, 1);
  assert.deepEqual(sent[0], sent[1]);
  const before = sent.length;
  await m.exports.sendQueuedText({ ...args, authorize: async () => false });
  assert.equal(sent.length, before);
});
test("campañas e imágenes privadas: APIs niegan sesión o firma antes de acceder a datos", async () => {
  const mocks = {
    "@/lib/security/admin": {
      requireAdmin: async () =>
        Response.json({ error: "auth" }, { status: 401 }),
    },
    "@/lib/security/bridge": { verifyBridge: () => false },
  };
  for (const f of [
    "src/app/api/whatsapp/admin/campaigns/route.ts",
    "src/app/api/whatsapp/admin/campaigns/image/route.ts",
    "src/app/api/whatsapp/bridge/media/route.ts",
  ]) {
    const route = loadSource(f, mocks);
    for (const method of ["GET", "POST"])
      if (route[method])
        assert.equal(
          (
            await route[method](
              new Request("https://test.local/api", { method }),
            )
          ).status,
          401,
        );
  }
});

test("multimedia: desactivación bloquea también contenido preparado antes del relay", async () => {
  const previous = process.env.WHATSAPP_MEDIA_ENABLED;
  process.env.WHATSAPP_MEDIA_ENABLED = "false";
  let update;
  try {
    const route = loadSource("src/app/api/whatsapp/bridge/route.ts", {
      "@/lib/mongoose": async () => {},
      "@/lib/security/bridge": { verifyBridge: () => true },
      "@/lib/models/WhatsAppConfig": { getWhatsAppConfig: async () => ({}) },
      "@/lib/models/BotState": {
        BotOutbound: {
          findById: () => ({
            lean: async () => ({
              _id: "image-job",
              kind: "image",
              origin: "service",
              status: "sending",
              expiresAt: new Date(Date.now() + 60000),
              leaseUntil: new Date(Date.now() + 60000),
            }),
          }),
          updateOne: async (q, u) => {
            update = u;
          },
        },
      },
    });
    const response = await route.POST(
      new Request("https://qa.local/api/whatsapp/bridge", {
        method: "POST",
        body: JSON.stringify({ action: "authorize_send", id: "image-job" }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).allow, false);
    assert.equal(update.$set.status, "queued");
    assert.equal(update.$inc.attempts, -1);
  } finally {
    if (previous === undefined) delete process.env.WHATSAPP_MEDIA_ENABLED;
    else process.env.WHATSAPP_MEDIA_ENABLED = previous;
  }
});

test("multimedia: retirar la imagen de la referencia bloquea también su caché preparada", async () => {
  let cancelled = false;
  const route = loadSource("src/app/api/whatsapp/bridge/route.ts", {
    "@/lib/mongoose": async () => {},
    "@/lib/security/bridge": { verifyBridge: () => true },
    "@/lib/models/WhatsAppConfig": { getWhatsAppConfig: async () => ({}) },
    "@/lib/models/Product": {
      Product: {
        exists: async (filter) => {
          assert.equal(filter.imageId, "withdrawn-image");
          return null;
        },
      },
    },
    "@/lib/models/WhatsAppLog": { WhatsAppLog: { updateMany: async () => {} } },
    "@/lib/models/BotState": {
      BotOutbound: {
        findById: () => ({
          lean: async () => ({
            _id: "image-job",
            kind: "image",
            origin: "service",
            productId: "exact-product",
            imageId: "withdrawn-image",
            status: "sending",
            expiresAt: new Date(Date.now() + 60000),
            leaseUntil: new Date(Date.now() + 60000),
          }),
        }),
        updateOne: async (q, u) => {
          cancelled = u.$set.status === "cancelled";
        },
      },
    },
  });
  const r = await route.POST(
    new Request("https://qa.local/api/whatsapp/bridge", {
      method: "POST",
      body: JSON.stringify({ action: "authorize_send", id: "image-job" }),
    }),
  );
  assert.equal(r.status, 200);
  assert.equal((await r.json()).allow, false);
  assert.equal(cancelled, true);
});
