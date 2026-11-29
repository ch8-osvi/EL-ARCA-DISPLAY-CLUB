const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
test("historial de stock: cursores inválidos no llegan a la base de datos", async () => {
  let connections = 0;
  const route = loadSource("src/app/api/stock/route.ts", {
    "@/lib/security/admin": { requireAdmin: async () => null },
    "@/lib/mongoose": {
      __esModule: true,
      default: async () => {
        connections++;
        throw new Error("No debe conectar");
      },
    },
  });
  for (const before of [
    "",
    "bad",
    "2026-11-02|0123456789abcdef01234567",
    "2026-11-02T00:00:00.000Z|bad",
    "2026-11-02T00:00:00.000Z|0123456789abcdef01234567|extra",
  ]) {
    const res = await route.GET(
      new Request(
        "https://arca.test/api/stock?productId=qa&before=" +
          encodeURIComponent(before),
      ),
    );
    assert.equal(res.status, 400, before);
  }
  assert.equal(connections, 0);
});
