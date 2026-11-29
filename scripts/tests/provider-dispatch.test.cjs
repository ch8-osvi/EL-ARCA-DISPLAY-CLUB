const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("proveedor: un error del historial no convierte un envío aceptado en fallido", async () => {
  const keys = [
    "WHATSAPP_PROVIDER",
    "WHATSAPP_TOKEN",
    "WHATSAPP_PHONE_NUMBER_ID",
    "META_GRAPH_VERSION",
  ];
  const previous = keys.map((key) => process.env[key]);
  const originalFetch = global.fetch;
  let saves = 0,
    sends = 0,
    logged;
  const message = {
    _id: "qa-provider",
    to: "15550000001",
    text: "Prueba sintética",
    status: "sending",
    save: async () => {
      saves++;
    },
  };
  const { dispatchProviderMessages } = loadSource(
    "src/lib/whatsapp/providers.ts",
    {
      "@/lib/models/BotState": {
        BotOutbound: {
          findOne: () => ({
            sort: () => ({ select: () => ({ lean: async () => null }) }),
          }),
          findOneAndUpdate: async () => message,
        },
        BotInbox: { exists: async () => true },
      },
      "./deliveryLog": {
        syncProviderDeliveryLog: async (id, status) => {
          logged = { id, status };
          throw new Error("QA: historial temporalmente no disponible");
        },
      },
    },
  );
  try {
    process.env.WHATSAPP_PROVIDER = "meta";
    process.env.WHATSAPP_TOKEN = "qa-synthetic";
    process.env.WHATSAPP_PHONE_NUMBER_ID = "qa-synthetic";
    process.env.META_GRAPH_VERSION = "qa-synthetic";
    global.fetch = async () => {
      sends++;
      return Response.json({ messages: [{ id: "provider-qa" }] });
    };
    await assert.rejects(dispatchProviderMessages(), /historial temporalmente/);
    assert.equal(message.status, "sent");
    assert.equal(message.deliveryLogPending, true);
    assert.equal(message.providerId, "provider-qa");
    assert.ok(message.sentAt instanceof Date);
    assert.equal(saves, 1);
    assert.equal(sends, 1);
    assert.deepEqual(logged, { id: "qa-provider", status: "sent" });
  } finally {
    global.fetch = originalFetch;
    keys.forEach((key, i) => {
      if (previous[i] === undefined) delete process.env[key];
      else process.env[key] = previous[i];
    });
  }
});

test("proveedor: recupera el historial pendiente sin reenviar al cliente", async () => {
  const previous = process.env.WHATSAPP_PROVIDER;
  const originalFetch = global.fetch;
  let repaired = false,
    clears = 0;
  const { dispatchProviderMessages } = loadSource(
    "src/lib/whatsapp/providers.ts",
    {
      "@/lib/models/BotState": {
        BotOutbound: {
          findOne: () => ({
            sort: () => ({
              select: () => ({
                lean: async () => ({ _id: "qa-already-sent", status: "sent" }),
              }),
            }),
          }),
          findOneAndUpdate: async () => null,
          updateOne: async (filter, update) => {
            assert.deepEqual(filter, {
              _id: "qa-already-sent",
              status: "sent",
            });
            assert.equal(update.$set.deliveryLogPending, false);
            clears++;
          },
        },
        BotInbox: {},
      },
      "./deliveryLog": {
        syncProviderDeliveryLog: async (id, status) => {
          assert.equal(id, "qa-already-sent");
          assert.equal(status, "sent");
          repaired = true;
        },
      },
    },
  );
  try {
    process.env.WHATSAPP_PROVIDER = "whapi";
    global.fetch = async () => {
      throw new Error("No debe transmitir al recuperar un historial");
    };
    await dispatchProviderMessages();
    assert.equal(repaired, true);
    assert.equal(clears, 1);
  } finally {
    global.fetch = originalFetch;
    if (previous === undefined) delete process.env.WHATSAPP_PROVIDER;
    else process.env.WHATSAPP_PROVIDER = previous;
  }
});
