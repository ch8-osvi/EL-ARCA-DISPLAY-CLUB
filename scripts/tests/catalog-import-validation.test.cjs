const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("Excel conserva los decimales y valida los grupos de miles antes de quitarlos", () => {
  const { parseCatalogNumber } = loadSource("src/lib/catalogNumbers.ts");
  for (const text of ["$1,234.50 USD", "1.234,50", "1 234,50", "1\u202f234.50"])
    assert.equal(parseCatalogNumber(text), 1234.5, text);
  for (const text of ["1.23.4,50", "1,25,0.50", "1 2", "1$2", "1 USD 2"])
    assert.ok(Number.isNaN(parseCatalogNumber(text)), text);
  assert.equal(parseCatalogNumber("1,234"), 1.234);
  assert.equal(parseCatalogNumber("-$12,50"), -12.5);
  assert.equal(parseCatalogNumber("12,50 $"), 12.5);
  assert.equal(parseCatalogNumber("0"), 0);
});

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
