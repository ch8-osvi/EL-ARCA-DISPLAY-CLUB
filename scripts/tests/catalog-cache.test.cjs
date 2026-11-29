const test = require("node:test"),
  assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { readCatalogCache, safeStorageGet, safeStorageSet } = loadSource(
  "src/lib/catalogCache.ts",
);
test("respaldo de etiquetas: permite stock cero validado sin introducir ocultos ni JSON corrupto", () => {
  const row = {
    id: "qa",
    marca: "QA",
    modelo: "A12",
    calidad: "ORIGINAL",
    precio: 12,
    stock: 0,
  };
  assert.deepEqual(readCatalogCache(JSON.stringify([row])), []);
  assert.equal(readCatalogCache(JSON.stringify([row]), true).length, 1);
  assert.deepEqual(
    readCatalogCache(JSON.stringify([{ ...row, isHidden: true }]), true),
    [],
  );
  assert.deepEqual(readCatalogCache('{"products":[]}', true), []);
  assert.deepEqual(
    readCatalogCache(JSON.stringify([{ ...row, stock: {} }]), true),
    [],
  );
});
test("caché: JSON corrupto u objetos en lugar de listas no rompen el catálogo", () => {
  for (const raw of [null, "{", "{}", "42", "null"])
    assert.deepEqual(readCatalogCache(raw), []);
  const valid = {
    id: "x",
    marca: "SAMSUNG",
    modelo: "A12",
    calidad: "ORIGINAL",
    stock: 1,
    precio: 12,
  };
  const rows = [
    valid,
    { ...valid, stock: 0 },
    { ...valid, stock: -1 },
    { ...valid, isHidden: true },
    { ...valid, precio: "12" },
    { ...valid, modelo: { bad: 1 } },
    { ...valid, categoria: "BOGUS" },
  ];
  assert.equal(readCatalogCache(JSON.stringify(rows)).length, 1);
  const legacy = readCatalogCache(
    JSON.stringify([{ ...valid, categoria: "TAPA" }]),
  );
  assert.equal(legacy[0].categoria, "REPUESTO");
  assert.match(legacy[0].modelo, /TAPA/);
});
test("caché: almacenamiento bloqueado o lleno no convierte un guardado confirmado en error", () => {
  const descriptor = Object.getOwnPropertyDescriptor(global, "localStorage");
  Object.defineProperty(global, "localStorage", {
    configurable: true,
    get() {
      throw new Error("Blocked storage");
    },
  });
  try {
    assert.equal(safeStorageGet("catalog"), null);
    assert.equal(safeStorageSet("catalog", "[]"), false);
  } finally {
    if (descriptor) Object.defineProperty(global, "localStorage", descriptor);
    else delete global.localStorage;
  }
});
