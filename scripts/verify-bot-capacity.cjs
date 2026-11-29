// This legacy check exercises one-message-per-job behavior; grouping is covered separately.
process.env.BOT_GROUP_MESSAGES = "false";
// Bounded load check in a NEW database. No WhatsApp transport or real AI is called.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs");
require("./local-network.cjs");
const original = new URL(process.env.MONGODB_URI);
const database = "codex_bot_load_" + crypto.randomBytes(6).toString("hex");
original.pathname = "/" + database;
process.env.MONGODB_URI = original.toString();
const mongoose = require("mongoose"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
let aiCalls = 0;
const cache = new Map();
function load(file) {
  return loadSource(
    file,
    {
      "@/lib/ai/gemini": {
        queryGemini: async () => {
          aiCalls++;
          throw Error("AI disabled in isolated load test");
        },
      },
    },
    cache,
  );
}
async function parallel(items, width, fn) {
  let cursor = 0;
  await Promise.all(
    Array.from({ length: width }, async () => {
      while (cursor < items.length) {
        const i = cursor++;
        await fn(items[i], i);
      }
    }),
  );
}
async function main() {
  try {
    const connect = load("src/lib/mongoose.ts").default;
    await connect();
    assert.equal(mongoose.connection.name, database);
    const { Product } = load("src/lib/models/Product.ts");
    const { BotInbox, BotOutbound, BotConversation } = load(
      "src/lib/models/BotState.ts",
    );
    const rates = load("src/lib/exchangeRate.ts");
    const inbox = load("src/lib/whatsapp/inbox.ts");
    for (const model of Object.values(mongoose.models)) await model.init();
    await rates.saveActiveExchangeRate(880);
    const users = Array.from({ length: 20 }, (_, i) => ({
      phone: `1555000${String(i).padStart(4, "0")}`,
      model: `QA${100 + i}`,
      price: 10 + i,
    }));
    await Product.insertMany(
      users.map((u, i) => ({
        id: `load-${i}`,
        marca: "PRUEBA",
        modelo: u.model,
        categoria: "DISPLAY",
        calidad: "ORIGINAL",
        precio: u.price,
        stock: 5,
        isHidden: false,
      })),
    );
    const ingestStart = performance.now();
    await parallel(users, 4, async (u, i) =>
      inbox.receiveMessage(`initial-${i}`, u.phone, `Pantalla ${u.model}`),
    );
    await parallel(users, 4, async (u, i) =>
      inbox.receiveMessage(`price-${i}`, u.phone, "Y el precio"),
    );
    // Retransmission of existing native IDs must not add queued queries.
    await parallel(users.slice(0, 5), 2, async (u, i) =>
      inbox.receiveMessage(`initial-${i}`, u.phone, `Pantalla ${u.model}`),
    );
    assert.equal(await BotInbox.countDocuments(), 40);
    const ingestMs = performance.now() - ingestStart;
    const processingStart = performance.now(),
      durations = [];
    let processed = 0;
    const workers = process.argv.includes("--parallel") ? 2 : 1;
    await Promise.all(
      Array.from({ length: workers }, async () => {
        let idle = 0;
        while (processed < 40 && idle < 100) {
          const start = performance.now();
          if (await inbox.processNextMessage()) {
            durations.push(performance.now() - start);
            processed++;
            idle = 0;
            if (processed % 10 === 0)
              console.log(`Procesados ${processed}/40 mensajes sintéticos.`);
          } else {
            idle++;
            await new Promise((resolve) => setTimeout(resolve, 300));
          }
        }
      }),
    );
    const processingMs = performance.now() - processingStart;
    assert.equal(processed, 40);
    assert.equal(aiCalls, 0);
    const outgoing = await BotOutbound.find({ _id: /^reply:/ }).lean();
    assert.equal(outgoing.length, 40);
    assert.ok(outgoing.every((o) => o.status === "queued"));
    for (const user of users) {
      const replies = outgoing.filter((o) => o.to === user.phone);
      assert.equal(replies.length, 2);
      for (const reply of replies) {
        assert.ok(reply.text.includes(user.model));
        assert.ok(reply.text.includes(`${user.price} USD`));
        for (const other of users.filter((o) => o.phone !== user.phone))
          assert.ok(!reply.text.includes(other.model));
      }
      const conversation = await BotConversation.findById(user.phone).lean();
      assert.equal(conversation.turns.length, 4);
    }
    assert.equal(await BotInbox.countDocuments({ status: "completed" }), 40);
    assert.equal(await Product.countDocuments({ stock: 5 }), 20);
    const sorted = durations.toSorted((a, b) => a - b);
    const result = {
      date: new Date().toISOString(),
      scope:
        "Isolated MongoDB inbox → real catalog handler → queued outbox; no WhatsApp delivery, no real Gemini, no bridge polling",
      workers,
      users: 20,
      uniqueMessages: 40,
      retransmissions: 5,
      completed: processed,
      outgoingQueued: outgoing.length,
      aiCalls,
      mixedConversations: 0,
      ingestMs: Math.round(ingestMs),
      processingMs: Math.round(processingMs),
      meanServiceMs: Math.round(
        durations.reduce((a, b) => a + b, 0) / durations.length,
      ),
      p95ServiceMs: Math.round(sorted[Math.ceil(sorted.length * 0.95) - 1]),
      localPipelineMessagesPerMinute: Number(
        ((60000 * processed) / processingMs).toFixed(2),
      ),
    };
    fs.writeFileSync(
      process.argv.includes("--parallel")
        ? "docs/qa-bot-capacity-2026-11-01.json"
        : "docs/qa-bot-capacity-2026-10-31.json",
      JSON.stringify(result, null, 2) + "\n",
    );
    console.log(JSON.stringify(result));
  } finally {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_bot_load_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
}
main().catch((error) => {
  console.error("FAIL capacity verification:", error.message);
  process.exitCode = 1;
});
