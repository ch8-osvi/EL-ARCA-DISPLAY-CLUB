// Explicitly named, synthetic preview only. Never accepts a business database name.
const assert = require("node:assert/strict");
require("./local-network.cjs");
const mongoose = require("mongoose"),
  database = process.argv[2];
assert.match(database || "", /^codex_chat_[a-f0-9]{10}$/);
const uri = new URL(process.env.MONGODB_URI);
uri.pathname = "/" + database;
(async () => {
  try {
    await mongoose.connect(uri.toString());
    assert.equal(mongoose.connection.name, database);
    const db = mongoose.connection.db;
    assert.equal(await db.collection("botcontacts").countDocuments(), 45);
    assert.equal(
      await db
        .collection("botcontacts")
        .countDocuments({ _id: /^1555000\d{4}$/ }),
      45,
    );
    assert.equal(
      await db
        .collection("whatsapplogs")
        .countDocuments({
          messageId: {
            $not: /^(?:fixture-|manual:test-chat-http-fixed-2026$)/,
          },
        }),
      0,
    );
    await mongoose.connection.dropDatabase();
    console.log("Base sintética de vista previa verificada y eliminada.");
  } finally {
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error("No se eliminó la base:", e.message);
  process.exitCode = 1;
});
