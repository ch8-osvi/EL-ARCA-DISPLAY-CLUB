// Local preview with synthetic contacts in a disposable DB. No bridge/AI worker is started.
const crypto = require("node:crypto"),
  { spawn } = require("node:child_process");
require("./local-network.cjs");
const mongoose = require("mongoose"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
const database = "codex_chat_" + crypto.randomBytes(5).toString("hex"),
  uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
let child,
  closing = false;
async function cleanup() {
  if (closing) return;
  closing = true;
  child?.kill();
  try {
    if (mongoose.connection.readyState !== 1)
      await mongoose.connect(uri.toString());
    if (
      mongoose.connection.name === database &&
      /^codex_chat_[a-f0-9]{10}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
    console.log("Vista previa cerrada; base temporal eliminada.");
    process.exit(0);
  }
}
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
(async () => {
  await mongoose.connect(uri.toString());
  const { WhatsAppLog } = loadSource("src/lib/models/WhatsAppLog.ts");
  const { BotContact, BotConversation } = loadSource(
    "src/lib/models/BotState.ts",
  );
  for (let i = 0; i < 45; i++) {
    const phone = "1555000" + String(i).padStart(4, "0");
    await BotContact.create({
      _id: phone,
      name: "Cliente de prueba " + (i + 1),
      alias: i === 0 ? "Taller de prueba" : "",
      review: i === 2 ? "review" : "open",
    });
    await BotConversation.create({ _id: phone, paused: i === 0 });
    const rows = Array.from({ length: i === 0 ? 60 : 1 }, (_, j) => ({
      senderPhone: phone,
      role: "client",
      userMessage:
        j % 2 ? "¿Y la calidad original?" : "¿Tienes pantalla Samsung A12?",
      botReply: "SAMSUNG A12 · ORIGINAL\nDisponible · 12 USD / 10.600 CUP",
      status: "delivered",
      messageId: `fixture-${i}-${j}`,
      createdAt: new Date(Date.now() - (60 - j) * 60000 - i * 1000),
      timestamp: new Date(Date.now() - (60 - j) * 60000 - i * 1000),
    }));
    await WhatsAppLog.insertMany(rows);
  }
  await mongoose.disconnect();
  child = spawn(
    process.execPath,
    [
      "--require",
      "./scripts/local-network.cjs",
      "node_modules/next/dist/bin/next",
      "start",
      "--port",
      "3016",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        MONGODB_URI: uri.toString(),
        ADMIN_PASSWORD: "QAWhatsApp2026!OnlyLocal",
      },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  child.on("exit", () => {
    if (!closing) void cleanup();
  });
  console.log("Vista previa aislada: http://127.0.0.1:3016/admin");
})().catch(async (e) => {
  console.error("Vista previa:", e.message);
  await cleanup();
});
