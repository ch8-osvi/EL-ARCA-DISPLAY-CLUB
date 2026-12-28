const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const Module = require("node:module");
const ts = require("typescript");
function load(file, mocks = {}) {
  const filename = path.resolve(__dirname, "../..", file),
    m = new Module(filename, module);
  m.filename = filename;
  m.paths = module.paths;
  const original = m.require.bind(m);
  const sourcedRequire = (id) => {
    const workspaceRoot = path.resolve(__dirname, "../..");
    const source = id.startsWith(".")
      ? path.resolve(path.dirname(filename), id + ".ts")
      : id === "@/lib/categories"
        ? path.join(workspaceRoot, "src/lib/categories.ts")
        : null;
    return source && fs.existsSync(source)
      ? load(path.relative(workspaceRoot, source))
      : original(id);
  };
  m.require = (id) =>
    Object.hasOwn(mocks, id) ? mocks[id] : sourcedRequire(id);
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
const audio = load("src/lib/whatsapp/audio.ts");
const format = load("src/lib/whatsapp/format.ts");
const transport = load("src/lib/whatsapp/transport.ts");
test("formato WhatsApp: un asterisco para negrita, mantiene código y no cambia precios o contenido", () => {
  for (const [input, output] of [
    ["Tenemos **Redmi 9A** a **$12 USD**.", "Tenemos *Redmi 9A* a *$12 USD*."],
    ["***Redmi*** y *Samsung*", "*Redmi* y *Samsung*"],
    ["`**literal**` y **negrita**", "`**literal**` y *negrita*"],
    ["```\n**código**\n```\n**Modelo**", "```\n**código**\n```\n*Modelo*"],
  ]) {
    assert.equal(format.formatWhatsAppText(input), output);
    assert.equal(format.formatWhatsAppText(output), output);
  }
});
test("ruta de respuesta: conserva LID verificado y no acepta grupos ni otro teléfono", () => {
  assert.equal(
    transport.verifiedChatJid("5350000001", "123456789012345@lid"),
    "123456789012345@lid",
  );
  assert.equal(
    transport.verifiedChatJid("5350000001", "5350000001:2@s.whatsapp.net"),
    "5350000001@s.whatsapp.net",
  );
  assert.throws(() =>
    transport.verifiedChatJid("5350000001", "5350000002@s.whatsapp.net"),
  );
  assert.throws(() => transport.verifiedChatJid("5350000001", "12345@g.us"));
});
test("envío: usa chat original, ID nativo persistido, claves disponibles antes de enviar y dispositivos actualizados", async () => {
  const { sendQueuedText } = require("../../whatsapp-bridge/send-text");
  const records = new Map(),
    attempts = [],
    saved = [];
  const cache = {
    getRecord: async (id) => records.get(id),
    put: async (id, message, metadata) =>
      records.set(id, { message, metadata }),
  };
  let fail = true;
  const sock = {
    user: { id: "5350000099:1@s.whatsapp.net" },
    relayMessage: async (jid, content, options) => {
      assert.ok(records.has(options.messageId));
      assert.ok(saved.some((s) => s.providerId === options.messageId));
      attempts.push({ jid, content, options });
      if (fail) {
        fail = false;
        throw Error("Caída simulada");
      }
    },
  };
  const state = { version: 2, sent: 0 };
  const input = {
    sock,
    message: {
      id: "test-queue",
      to: "5350000001",
      chatJid: "123456789012345@lid",
      text: "*Modelo* ".repeat(700),
    },
    state,
    cache,
    saveState: async (s) => saved.push({ ...s }),
  };
  await assert.rejects(sendQueuedText(input), /Caída simulada/);
  await sendQueuedText(input);
  assert.equal(attempts.length, 2);
  assert.match(state.providerId, /^3EB0/);
  assert.equal(attempts[0].options.messageId, attempts[1].options.messageId);
  assert.equal(attempts[1].jid, input.message.chatJid);
  assert.equal(attempts[1].options.useUserDevicesCache, false);
  assert.deepEqual(attempts[0].content, attempts[1].content);
  assert.equal(state.sent, 1);
});
test("notas de voz: valida formato, base64, duración y tamaño antes de llamar a IA", () => {
  assert.equal(audio.validateAudio(undefined), undefined);
  assert.equal(
    audio.validateAudio({
      data: "T0dH",
      mimeType: "audio/ogg; codecs=opus",
      seconds: 10,
    }).mimeType,
    "audio/ogg",
  );
  for (const value of [
    { data: "!!!!", mimeType: "audio/ogg" },
    { data: "T0dH", mimeType: "image/png" },
    { data: "T0dH", mimeType: "audio/ogg", seconds: 181 },
    { data: "T0dH", mimeType: "audio/ogg", seconds: "10" },
    {
      data: Buffer.alloc(audio.MAX_AUDIO_BYTES + 1).toString("base64"),
      mimeType: "audio/ogg",
    },
  ])
    assert.throws(() => audio.validateAudio(value));
});
test("WhatsApp: eventos de protocolo y reacciones no generan consultas ni respuestas", () => {
  const { extractText } = require("../../whatsapp-bridge/security");
  assert.equal(extractText({ message: { protocolMessage: {} } }), "");
  assert.equal(
    extractText({ message: { reactionMessage: { text: "👍" } } }),
    "",
  );
  assert.equal(
    extractText({
      message: { ephemeralMessage: { message: { conversation: "Hola" } } },
    }),
    "Hola",
  );
  assert.match(extractText({ message: { audioMessage: {} } }), /no textual/);
});
test("reenvío cifrado: mensaje recuperable tras reiniciar y borrado al caducar", async () => {
  const { messageStore } = require("../../whatsapp-bridge/message-store");
  const folder = await fsp.mkdtemp(path.join(os.tmpdir(), "arca-retry-"));
  try {
    await messageStore(folder).put("message-1", {
      conversation: "Respuesta original",
    });
    assert.deepEqual(await messageStore(folder).get({ id: "message-1" }), {
      conversation: "Respuesta original",
    });
    assert.equal(await messageStore(folder).get({ id: "missing" }), undefined);
    await messageStore(folder, -1).put("expired", { conversation: "Viejo" });
    assert.equal(await messageStore(folder).get({ id: "expired" }), undefined);
    await messageStore(folder).prune();
    assert.equal((await fsp.readdir(folder)).length, 1);
  } finally {
    await fsp.rm(folder, { recursive: true, force: true });
  }
});
test("QR: formulario no se recarga ni expone clave; datos se escapan y QR es privado", () => {
  const { scanPage } = require("../../whatsapp-bridge/scan-page");
  const html = scanPage({ error: "<script>alert(1)</script>" });
  assert.doesNotMatch(html, /http-equiv="refresh"|<script>/);
  assert.match(html, /autocomplete="current-password"/);
  assert.match(
    scanPage({ authorized: true, connected: true, phone: "<img>" }),
    /&lt;img&gt;/,
  );
});

function serviceFixture({
  paused = false,
  blocked = false,
  transcript = "¿Tienes pantalla Samsung A12?",
  admin = false,
  history = [],
  categories = ["DISPLAY"],
  catalogQuery,
  aiError,
} = {}) {
  const calls = [],
    logs = [],
    proposals = [];
  const service = load("src/lib/whatsapp/service.ts", {
    "@/lib/ai/rateAnalysis": { rateAnalysis: async () => null },
    "../models/BotKnowledge": {
      BotKnowledge: { findById: () => ({ lean: async () => ({}) }) },
    },
    "@/lib/mongoose": { __esModule: true, default: async () => {} },
    "@/lib/models/Product": {
      Product: {
        aggregate:
          catalogQuery ||
          (async () =>
            categories.map((categoria) => ({
              categoria,
              id: "a12",
              marca: "SAMSUNG",
              modelo: "A12",
              calidad: "INCELL",
              precio: 15,
              stock: 3,
            }))),
        findOne: () => ({ lean: async () => null }),
      },
    },
    "@/lib/models/Sale": { Sale: {} },
    "@/lib/models/WhatsAppLog": {
      WhatsAppLog: {
        create: async (entry) => logs.push(entry),
        updateOne: async (_query, update) => logs.push(update.$set),
        aggregate: async () => [],
      },
    },
    "@/lib/models/WhatsAppConfig": {
      getWhatsAppConfig: async () => ({
        adminPhones: admin ? ["5350000001"] : [],
        blacklistedPhones: blocked ? ["5350000001"] : [],
      }),
    },
    "@/lib/models/BotState": {
      BotConversation: {
        findById: () => ({ lean: async () => ({ paused, turns: history }) }),
        updateOne: async () => {},
      },
      BotPending: {},
    },
    "@/lib/exchangeRate": {
      getActiveExchangeRate: async () => ({ rate: 835 }),
    },
    "@/lib/dateUtils": { getHavanaDateKey: () => "2026-10-24" },
    "@/lib/searchUtils": { roundCupPrice: (price, rate) => price * rate },
    "@/lib/security/limits": { allowRequest: async () => true },
    "@/lib/ai/operations": {
      proposeActions: async (...args) => {
        proposals.push(args);
        return "Propuesta";
      },
      confirmActions: async () => {
        throw Error("No confirmar audio");
      },
    },
    "@/lib/ai/gemini": {
      queryGemini: async (system, contents, tools) => {
        calls.push({ system, contents, tools });
        if (aiError) throw aiError;
        return calls.length === 1
          ? { text: transcript, tokens: 10, actions: [] }
          : {
              text: "Disponible a $15 USD.",
              tokens: 20,
              actions: [],
              model: "test",
            };
      },
    },
    "@/lib/ai/batchParser": {},
    "@/lib/duplicateDetector": {},
    "./identity": {
      normalizePhoneNumber: (s) => s,
      validPhone: () => true,
      resolveCanonicalPhone: (s) => s,
    },
    "./outbox": {},
    "./audio": audio,
    "./format": format,
    "./transport": transport,
  });
  return { service, calls, logs, proposals };
}
const voice = { data: "T0dH", mimeType: "audio/ogg", seconds: 1 };
test("cliente: Note 10 Pro pregunta solo la red cuando las fichas 4G y 5G difieren", async () => {
  const question = "Pantalla de Xiaomi Redmi Note 10 Pro";
  const f = serviceFixture({
    history: [{ sender: "user", text: question }],
    catalogQuery: async () =>
      ["4G", "5G"].map((network) => ({
        id: network,
        modelo: `REDMI NOTE 10 PRO ${network}`,
        marca: "XIAOMI",
        categoria: "DISPLAY",
        calidad: "INCELL",
        precio: network === "4G" ? 14 : 20,
        stock: network === "4G" ? 3 : 0,
      })),
  });
  assert.equal(
    await f.service.processWhatsAppAiMessage(question, "5350000001"),
    "¿Tu teléfono es la versión 4G o 5G?",
  );
  assert.match(
    await f.service.processWhatsAppAiMessage("4G", "5350000001"),
    /NOTE 10 PRO 4G[\s\S]*14 USD/,
  );
  assert.equal(
    await f.service.processWhatsAppAiMessage("5G", "5350000001"),
    "Este modelo está agotado.",
  );
  assert.equal(f.calls.length, 0);
});

test("cliente: batería iPhone 11 sin coincidencia conserva los datos ya dados", async () => {
  const f = serviceFixture({ catalogQuery: async () => [] });
  const reply = await f.service.processWhatsAppAiMessage(
    "Batería d iPhone 11?",
    "5350000001",
  );
  assert.match(reply, /No encontré una batería que coincida.*HUMANO/);
  assert.doesNotMatch(reply, /confirma|versión|\d+ USD/i);
  assert.equal(f.calls.length, 0);
});

test("cliente: una consulta corta de disponibilidad retiene el modelo anterior pese a una errata", async () => {
  const f = serviceFixture({
    history: [{ sender: "user", text: "Pantalla 13 pro Max ?" }],
    catalogQuery: async () => [
      {
        id: "qa-iphone13",
        modelo: "IPHONE 13 PRO MAX",
        marca: "IPHONE",
        categoria: "DISPLAY",
        calidad: "OLED",
        stock: 0,
        precio: 50,
      },
    ],
  });
  for (const message of ["¿Tienes?", "Rienes"])
    assert.equal(
      await f.service.processWhatsAppAiMessage(message, "5350000001"),
      "Este modelo está agotado.",
    );
  assert.equal(f.calls.length, 0);
});
test("cliente: lista centros de carga disponibles y conserva la petición al responder Todas", async () => {
  const question = "Dime todas las regiones de cargas que hay disponibles";
  const previous = {
    sender: "user",
    text: "Pantalla de Xiaomi Redmi Note 10 Pro 5G",
  };
  const catalogQuery = async (pipeline) => {
    const filter = pipeline[0].$match;
    assert.equal(filter.isHidden, false);
    assert.deepEqual(filter.stock, { $gt: 0 });
    assert.deepEqual(filter.categoria, { $in: ["REPUESTO", "TAPA"] });
    assert.ok(filter.$and[0].modelo.test("REGION DE CARGA A05S"));
    assert.ok(filter.$and[1].modelo.$not.test("FLEX DE CARGA"));
    return [{ modelo: "REGION DE CARGA A05S", categoria: "REPUESTO" }];
  };
  for (const message of [question, "Todas"]) {
    const f = serviceFixture({
      history:
        message === question
          ? [previous]
          : [previous, { sender: "user", text: question }],
      catalogQuery,
    });
    const reply = await f.service.processWhatsAppAiMessage(
      message,
      "5350000001",
    );
    assert.match(reply, /Centros de carga disponibles/);
    assert.match(reply, /REGION DE CARGA A05S/);
    assert.equal(f.calls.length, 0);
  }
});
test("puente: solo errores Signal conocidos son recuperables, no errores generales de sesión o disco", () => {
  const { recoverableSignalError } = require("../../whatsapp-bridge/errors");
  const signal = new Error("Bad MAC");
  signal.stack =
    "Error: Bad MAC\n at verify (C:\\app\\node_modules\\libsignal\\src\\crypto.js:87:1)";
  assert.equal(recoverableSignalError(signal), true);
  for (const message of [
    "session is undefined",
    "websocket timed out",
    "Corrupt sessions object",
    "prekey storage EACCES",
    "Bad MAC",
  ])
    assert.equal(recoverableSignalError(new Error(message)), false);
});
test("audio → Gemini → catálogo: consulta usa transcripción, registra tokens y no guarda audio en historial", async () => {
  const f = serviceFixture();
  const reply = await f.service.processWhatsAppAiMessage(
    "[Nota de voz]",
    "5350000001",
    { audio: voice },
  );
  assert.match(reply, /15 USD/);
  assert.equal(f.calls.length, 1);
  assert.equal(
    f.calls[0].contents[0].parts[0].inlineData.mimeType,
    "audio/ogg",
  );
  assert.equal(f.calls[0].tools, false);
  assert.equal(f.logs[0].tokens, 10);
  assert.equal(f.logs[0].actionExecuted, "CATALOGO_VERIFICADO");
  assert.match(f.logs[0].userMessage, /Samsung A12/);
  assert.doesNotMatch(JSON.stringify(f.logs), /T0dH/);
});
test("audio de cliente bloqueado o pausado no llama Gemini", async () => {
  for (const options of [
    { blocked: true },
    { paused: true },
    { paused: true, admin: true },
  ]) {
    const f = serviceFixture(options);
    assert.equal(
      await f.service.processWhatsAppAiMessage("[Nota de voz]", "5350000001", {
        audio: voice,
      }),
      "",
    );
    assert.equal(f.calls.length, 0);
  }
});
test("confirmar por audio exige código escrito; audio ininteligible pide aclaración", async () => {
  const f = serviceFixture({ admin: true, transcript: "CONFIRMAR ABCD1234" });
  assert.match(
    await f.service.processWhatsAppAiMessage("[Nota de voz]", "5350000001", {
      audio: voice,
    }),
    /por escrito/,
  );
  assert.equal(f.calls.length, 1);
  assert.equal(f.proposals.length, 0);
  const unclear = serviceFixture({ transcript: "AUDIO_INCOMPRENSIBLE" });
  assert.match(
    await unclear.service.processWhatsAppAiMessage(
      "[Nota de voz]",
      "5350000001",
      { audio: voice },
    ),
    /No pude entender/,
  );
  assert.equal(unclear.calls.length, 1);
});

test("cliente: saludo y agradecimiento no consumen IA ni repiten dirección", async () => {
  const f = serviceFixture();
  assert.match(
    await f.service.processWhatsAppAiMessage("Hola", "5350000001"),
    /repuesto/,
  );
  assert.equal(
    await f.service.processWhatsAppAiMessage("Gracias", "5350000001"),
    "¡Con gusto!",
  );
  assert.equal(
    await f.service.processWhatsAppAiMessage("Okey", "5350000001"),
    "De acuerdo.",
  );
  assert.equal(f.calls.length, 0);
});
test("cliente: saludo agrupado con modelo consulta el catálogo en vez de pedir el modelo otra vez", async () => {
  const f = serviceFixture();
  const reply = await f.service.processWhatsAppAiMessage(
    "Hola\npantalla\nA12",
    "5350000001",
  );
  assert.match(reply, /A12/);
  assert.match(reply, /15 USD/);
  assert.equal(f.calls.length, 0);
});
test("cliente: modelo multicategoría pide una aclaración fundada sin inventar tapas", async () => {
  const f = serviceFixture({ categories: ["DISPLAY", "BATERIA"] });
  const result = await f.service.processWhatsAppAiMessage(
    "Precio del Samsung A12",
    "5350000001",
  );
  assert.match(result, /pantallas, baterías/);
  assert.doesNotMatch(result, /tapas|dirección/);
  assert.equal(f.calls.length, 0);
});
test("cliente: prompt limita repeticiones y mantiene herramientas de escritura desactivadas", async () => {
  const f = serviceFixture({
    history: [
      { sender: "user", text: "Pantalla Samsung A12" },
      { sender: "model", text: "Respuesta anterior" },
    ],
  });
  await f.service.processWhatsAppAiMessage(
    "¿Qué diferencia tiene esa pantalla?",
    "5350000001",
  );
  assert.equal(f.calls[0].tools, false);
  assert.match(f.calls[0].system, /No menciones dirección/);
  assert.match(f.calls[0].system, /sin repetir saludos/);
  assert.match(f.calls[0].system, /No ofrezcas reservar/);
  assert.match(f.calls[0].system, /precio histórico/);
  assert.doesNotMatch(f.logs[0].botReply, /Asistente automático/);
});

test("cliente: fallo de proveedor ofrece ayuda sin exponer el error interno; admin conserva diagnóstico", async () => {
  const error = new Error("Detalle interno de proveedor");
  const client = serviceFixture({ aiError: error });
  const reply = await client.service.processWhatsAppAiMessage(
    "Qué diferencia tiene la pantalla A12",
    "5350000001",
  );
  assert.match(reply, /HUMANO/);
  assert.doesNotMatch(reply, /Detalle interno/);
  assert.equal(client.logs[0].actionExecuted, "ERROR_IA");
  const admin = serviceFixture({ admin: true, aiError: error });
  assert.equal(
    await admin.service.processWhatsAppAiMessage("Pantalla A12", "5350000001"),
    error.message,
  );
});

test("cliente: el servidor controla la firma aunque el modelo la repita", async () => {
  const f = serviceFixture({
    transcript:
      "Disponible.\n\n_Asistente automático de El Arca Display Club_\n\n_Asistente automático de El Arca Display Club_",
  });
  const reply = await f.service.processWhatsAppAiMessage(
    "Qué diferencia tiene la pantalla A12",
    "5350000001",
  );
  assert.equal((reply.match(/Asistente automático/g) || []).length, 1);
  const previous = serviceFixture({
    transcript: "Disponible.\n\n_Asistente automático de El Arca Display Club_",
    history: [{ sender: "user", text: "Pantalla A12" }],
  });
  assert.doesNotMatch(
    await previous.service.processWhatsAppAiMessage(
      "Qué diferencia tiene esa pantalla",
      "5350000001",
    ),
    /Asistente automático/,
  );
});

test("cliente: precio y disponibilidad verificados funcionan sin proveedor; ??? conserva modelo", async () => {
  const f = serviceFixture({
    aiError: new Error("Provider unavailable"),
    history: [
      { sender: "user", text: "Tienes pantalla Samsung A12" },
      {
        sender: "model",
        text: "No pude completar la consulta en este momento",
      },
    ],
  });
  const reply = await f.service.processWhatsAppAiMessage("???", "5350000001");
  assert.match(reply, /SAMSUNG A12/);
  assert.match(reply, /Disponible/);
  assert.match(reply, /15 USD/);
  assert.doesNotMatch(reply, /Agotado|HUMANO|No contamos/);
  assert.equal(f.calls.length, 0);
});
test("cliente: sin coincidencias pide confirmar y no afirma inexistencia; dimelo inicial no consume IA", async () => {
  const f = serviceFixture({ categories: [] });
  const reply = await f.service.processWhatsAppAiMessage(
    "Pantalla Redmi Note 9",
    "5350000001",
  );
  assert.match(reply, /coincidencia verificada/);
  assert.doesNotMatch(reply, /no tenemos|no contamos/i);
  assert.equal(f.calls.length, 0);
  assert.match(
    await f.service.processWhatsAppAiMessage("Dímelo.", "5350000001"),
    /qué pieza/,
  );
});

test("cliente: fotos del XR y del Redmi solicitan cuál mostrar primero, sin enviar imágenes", async () => {
  const f = serviceFixture();
  let image;
  const reply = await f.service.processWhatsAppAiMessage(
    "Mándame una foto del iPhone XR y del Redmi Note 8",
    "5350000001",
    {
      onImage: (value) => {
        image = value;
      },
    },
  );
  assert.match(reply, /primero/);
  assert.equal(image, undefined);
  assert.equal(f.calls.length, 0);
});
