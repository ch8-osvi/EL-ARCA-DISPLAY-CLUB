const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { adminPage, PaginationError } = loadSource(
  "src/lib/security/pagination.ts",
);
test("paginación administrativa: límites enteros sin fracciones, operadores ni coerciones", () => {
  for (const value of [null, "", "1"]) assert.equal(adminPage(value), 1);
  assert.equal(adminPage("10000"), 10000);
  for (const value of [
    "0",
    "-1",
    "1.5",
    "1e3",
    "Infinity",
    "NaN",
    " 2",
    "10001",
    "99999999999999999999",
  ])
    assert.throws(() => adminPage(value), PaginationError);
});
test("recuperación de registros: IDs de objeto y estructuras inválidas no llegan a MongoDB", async () => {
  let writes = 0;
  const route = loadSource("src/app/api/whatsapp/admin/stats/route.ts", {
    "@/lib/security/admin": { requireAdmin: async () => null },
    "@/lib/mongoose": { __esModule: true, default: async () => {} },
    "@/lib/models/WhatsAppLog": {
      WhatsAppLog: {
        updateMany: async () => {
          writes++;
          return { modifiedCount: 0 };
        },
      },
    },
    "@/lib/models/BotState": {},
    "@/lib/models/WhatsAppConfig": {},
    "@/lib/exchangeRate": {},
  });
  for (const body of [
    "null",
    "[]",
    "{",
    JSON.stringify({ id: { $ne: null } }),
    JSON.stringify({ id: null }),
    JSON.stringify({ id: "" }),
  ]) {
    assert.equal(
      (
        await route.PATCH(
          new Request("https://arca.test/api/whatsapp/admin/stats", {
            method: "PATCH",
            body,
          }),
        )
      ).status,
      400,
    );
  }
  for (const query of [
    "clearAll=false",
    "id=bad",
    "id=&clearAll=true",
    "id=0123456789abcdef01234567&clearAll=true",
  ])
    assert.equal(
      (
        await route.DELETE(
          new Request("https://arca.test/api/whatsapp/admin/stats?" + query, {
            method: "DELETE",
          }),
        )
      ).status,
      400,
    );
  assert.equal(writes, 0);
});
