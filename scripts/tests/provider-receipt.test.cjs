const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
test("Meta: eventos tardíos y repetidos no degradan leído/entregado", async () => {
  let status = "sent",
    calls = 0;
  const logs = [];
  const { applyMetaReceipt } = loadSource(
    "src/lib/whatsapp/providerReceipt.ts",
    {
      "@/lib/models/BotState": {
        BotOutbound: {
          findOne: () => ({
            select: () => ({
              lean: async () => ({ _id: "reply:qa-inbound", status }),
            }),
          }),
          updateOne: async (filter, update) => {
            if (filter._id) {
              assert.equal(filter._id, "reply:qa-inbound");
              assert.equal(update.$set.deliveryLogPending, false);
              return;
            }
            calls++;
            assert.equal(filter.provider, "meta");
            assert.equal(filter.providerId, "provider-qa");
            if (!filter.status.$nin.includes(status))
              status = update.$set.status;
          },
        },
      },
      "./deliveryLog": {
        syncProviderDeliveryLog: async (id, state) => logs.push({ id, state }),
      },
    },
  );
  await applyMetaReceipt("provider-qa", "delivered");
  assert.equal(status, "delivered");
  await applyMetaReceipt("provider-qa", "failed");
  assert.equal(status, "delivered");
  await applyMetaReceipt("provider-qa", "read");
  assert.equal(status, "read");
  assert.deepEqual(logs.at(-1), { id: "reply:qa-inbound", state: "read" });
  for (const state of ["delivered", "failed", "read"])
    await applyMetaReceipt("provider-qa", state);
  assert.equal(status, "read");
  const validCalls = calls;
  const validLogs = logs.length;
  for (const id of [null, {}, "", "x".repeat(301)])
    await applyMetaReceipt(id, "read");
  await applyMetaReceipt("provider-qa", "unknown");
  assert.equal(calls, validCalls);
  assert.equal(logs.length, validLogs);
});

test("historial: un recibo actualiza sus referencias sin bajar leído o entregado", async () => {
  const rows = [
    { status: "queued" },
    { status: "delivered" },
    { status: "read" },
  ];
  const { syncProviderDeliveryLog } = loadSource(
    "src/lib/whatsapp/deliveryLog.ts",
    {
      "@/lib/models/WhatsAppLog": {
        WhatsAppLog: {
          updateMany: async (filter, update) => {
            assert.deepEqual(filter.$or, [
              { outboundId: "reply:qa" },
              { messageId: "reply:qa" },
              { messageId: "qa" },
            ]);
            for (const row of rows)
              if (!filter.status.$nin.includes(row.status))
                row.status = update.$set.status;
          },
        },
      },
    },
  );
  await syncProviderDeliveryLog("reply:qa", "failed");
  assert.deepEqual(
    rows.map((x) => x.status),
    ["failed", "delivered", "read"],
  );
  await syncProviderDeliveryLog("reply:qa", "delivered");
  assert.deepEqual(
    rows.map((x) => x.status),
    ["delivered", "delivered", "read"],
  );
  await syncProviderDeliveryLog("reply:qa", "read");
  assert.deepEqual(
    rows.map((x) => x.status),
    ["read", "read", "read"],
  );
});
