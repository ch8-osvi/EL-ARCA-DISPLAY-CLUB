// Synthetic browser QA, isolated DB; no WhatsApp bridge worker.
const crypto = require("node:crypto"),
  { spawn } = require("node:child_process");
require("./local-network.cjs");
const mongoose = require("mongoose"),
  sharp = require("sharp"),
  { loadSource } = require("./tests/helpers/load-source.cjs");
const database = "codex_avatar_ui_" + crypto.randomBytes(4).toString("hex"),
  uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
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
      /^codex_avatar_ui_[a-f0-9]{8}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
  } finally {
    await mongoose.disconnect();
    console.log("Vista de avatares cerrada; base sintética eliminada.");
    process.exit(0);
  }
}
process.on("SIGINT", cleanup);
process.on("SIGTERM", cleanup);
(async () => {
  await mongoose.connect(uri.toString());
  const { BotContact } = loadSource("src/lib/models/BotState.ts"),
    { WhatsAppLog } = loadSource("src/lib/models/WhatsAppLog.ts");
  const photo = await sharp(
    Buffer.from(
      '<svg width="96" height="96"><rect width="96" height="96" fill="#22395c"/><circle cx="48" cy="34" r="20" fill="#E5C158"/><path d="M12 96a36 40 0 0 1 72 0" fill="#D4AF37"/></svg>',
    ),
  )
    .webp()
    .toBuffer();
  await BotContact.insertMany([
    {
      _id: "15550000001",
      name: "Cliente de prueba",
      photo: photo.toString("base64"),
      photoExpiresAt: new Date(Date.now() + 86400000),
    },
    {
      _id: "15550000002",
      name: "Taller Central",
      photo: "",
      photoExpiresAt: new Date(Date.now() + 86400000),
    },
    { _id: "15550000003" },
  ]);
  await WhatsAppLog.insertMany(
    [1, 2, 3].map((i) => ({
      senderPhone: "1555000000" + i,
      role: "client",
      userMessage: "Consulta sintética de pantalla",
      botReply: "Información verificada de prueba",
      status: "read",
      messageId: "fixture-avatar-" + i,
      createdAt: new Date(Date.now() - i * 60000),
    })),
  );
  await mongoose.disconnect();
  child = spawn(
    process.execPath,
    [
      "--require",
      "./scripts/local-network.cjs",
      "node_modules/next/dist/bin/next",
      "start",
      "--port",
      "3017",
    ],
    {
      windowsHide: true,
      env: {
        ...process.env,
        MONGODB_URI: uri.toString(),
        ADMIN_PASSWORD: "QAWhatsApp2026!OnlyLocal",
        ADMIN_SESSION_SECRET: crypto.randomBytes(32).toString("hex"),
      },
      stdio: ["ignore", "inherit", "inherit"],
    },
  );
  child.on("exit", () => {
    if (!closing) void cleanup();
  });
  console.log("Vista aislada de avatares: http://localhost:3017/admin");
})().catch(async (e) => {
  console.error(e.message);
  await cleanup();
});
