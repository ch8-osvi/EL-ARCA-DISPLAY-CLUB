const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { createCatalogRankingCache } = loadSource("src/lib/catalogRanking.ts");

test("popularidad: comparte la consulta concurrente y reutiliza el resultado vigente", async () => {
  const cache = createCatalogRankingCache();
  let calls = 0;
  const load = async () => {
    calls++;
    return [{ _id: "qa", totalSold: 3 }];
  };
  const rows = await Promise.all([cache(load), cache(load), cache(load)]);
  assert.equal(calls, 1);
  assert.deepEqual(rows[0], [{ _id: "qa", totalSold: 3 }]);
  assert.deepEqual(await cache(load), rows[0]);
  assert.equal(calls, 1);
});

test("popularidad: caduca y no conserva errores de conexión", async () => {
  const cache = createCatalogRankingCache(0);
  await assert.rejects(
    cache(async () => {
      throw new Error("offline");
    }),
    /offline/,
  );
  assert.deepEqual(await cache(async () => [{ _id: "new", totalSold: 2 }]), [
    { _id: "new", totalSold: 2 },
  ]);
  assert.deepEqual(await cache(async () => []), []);
});
