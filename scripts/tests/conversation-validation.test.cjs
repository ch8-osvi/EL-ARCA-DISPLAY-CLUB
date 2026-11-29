const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("contactos: JSON, acciones y perfiles inválidos se rechazan antes de conectar", async () => {
  let connections = 0;
  const route = loadSource(
    "src/app/api/whatsapp/admin/conversations/route.ts",
    {
      "@/lib/security/admin": { requireAdmin: async () => null },
      "@/lib/mongoose": {
        __esModule: true,
        default: async () => {
          connections++;
          throw new Error("No debe conectar con datos inválidos");
        },
      },
    },
  );
  for (const body of [
    "null",
    "[]",
    "{",
    "{}",
    JSON.stringify({ action: { $ne: null } }),
    JSON.stringify({
      action: "profile",
      alias: { $set: "bad" },
      review: "open",
    }),
    JSON.stringify({
      action: "profile",
      alias: "x".repeat(101),
      review: "open",
    }),
    JSON.stringify({ action: "profile", alias: "QA", review: "unknown" }),
  ]) {
    const response = await route.PATCH(
      new Request("https://arca.test/api/whatsapp/admin/conversations", {
        method: "PATCH",
        body,
      }),
    );
    assert.equal(response.status, 400, body);
  }
  assert.equal(connections, 0);
});
