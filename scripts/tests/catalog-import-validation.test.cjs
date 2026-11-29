const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("importación: rechaza campos no textuales y excesivos antes de escribir", async () => {
  let writes = 0;
  const { importCatalog } = loadSource("src/lib/catalogImport.ts", {
    "./models/Product": {
      Product: {
        find: () => ({ lean: async () => [] }),
        bulkWrite: async () => {
          writes++;
        },
      },
    },
    "./models/StockHistory": {
      StockHistory: {
        insertMany: async () => {
          writes++;
        },
      },
    },
  });
  const valid = {
    marca: "QA",
    modelo: "A12",
    calidad: "ORIGINAL",
    precio: 12,
    stock: 0,
  };
  for (const invalid of [null, {}, "not-a-list"])
    await assert.rejects(importCatalog(invalid), /Importa/);
  for (const field of ["marca", "modelo", "calidad"]) {
    for (const value of [
      null,
      {},
      [],
      123,
      "x".repeat(field === "modelo" ? 2001 : 201),
    ])
      await assert.rejects(
        importCatalog([valid, { ...valid, [field]: value }]),
        /debe ser texto/,
      );
  }
  assert.equal(writes, 0);
  await importCatalog([{ ...valid, modelo: "X".repeat(2000) }]);
  assert.equal(writes, 1);
});
