const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

const mocks = {
  "@/lib/security/admin": { requireAdmin: async () => null },
  "@/lib/security/atomic-response": { atomicResponse: async (run) => run() },
  "@/lib/mongoose": { __esModule: true, default: async () => {} },
  "@/lib/models/Product": { Product: {} },
  "@/lib/models/StockHistory": { StockHistory: {} },
  "@/lib/exchangeRate": { validExchangeRate: () => false },
  "@/lib/eltoque": {},
  "@/lib/whatsapp/service": {},
  "@/lib/models/BotKnowledge": {},
  "@/lib/models/BotState": {},
  "@/lib/whatsapp/customerPolicy": { businessFields: { address: "Dirección" } },
  "@/lib/security/limits": { allowRequest: async () => true },
  "@/lib/whatsapp/outbox": {},
  "@/lib/models/WhatsAppLog": {},
  "@/lib/whatsapp/attention": {},
};

for (const [file, method] of [
  ["stock", "POST"],
  ["exchange-rate", "POST"],
  ["ai/chat", "POST"],
  ["whatsapp/admin/knowledge", "PUT"],
  ["whatsapp/admin/send", "POST"],
]) {
  test(`${file}: entradas malformadas responden 400 sin ejecutar operaciones`, async () => {
    const route = loadSource(`src/app/api/${file}/route.ts`, mocks);
    for (const body of ["{", "null", "[]"])
      assert.equal(
        (
          await route[method](
            new Request(`https://arca.test/api/${file}`, { method, body }),
          )
        ).status,
        400,
      );
  });
}

test("chat: IDs de conversación/operación inválidos no llegan al proveedor", async () => {
  const route = loadSource("src/app/api/ai/chat/route.ts", mocks);
  for (const fields of [
    { conversationId: "x".repeat(81) },
    { requestId: {} },
    { requestId: "bad" },
  ]) {
    const response = await route.POST(
      new Request("https://arca.test/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ prompt: "hola", ...fields }),
      }),
    );
    assert.equal(response.status, 400);
  }
});
