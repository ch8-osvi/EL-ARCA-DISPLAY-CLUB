const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { CATEGORIES, productFormDefaults, productQuality } = loadSource(
  "src/lib/categories.ts",
);
const { getQualityBadgeClass } = loadSource("src/lib/productBadges.ts");

test("calidades: baterías, repuestos y accesorios ofrecen sus opciones propias", () => {
  assert.deepEqual(CATEGORIES.find((c) => c.id === "BATERIA").qualities, [
    "ORIGINAL",
    "AAA",
    "EVERIZ CERTIFICADAS",
    "NEXCORE DIAGNOSTICO",
  ]);
  for (const id of ["REPUESTO", "ACCESORIO"])
    assert.deepEqual(CATEGORIES.find((c) => c.id === id).qualities, [
      "ORIGINAL",
      "AAA",
    ]);
});

test("alta: el filtro activo define la categoría y restablece su calidad al abrir otro producto", () => {
  for (const filter of [
    "ALL",
    "BATERIA",
    "REPUESTO",
    "ACCESORIO",
    "DISPLAY",
    "BATERIA",
  ]) {
    const defaults = productFormDefaults(filter);
    assert.equal(defaults.category, filter === "ALL" ? "DISPLAY" : filter);
    assert.equal(
      defaults.quality,
      defaults.category === "DISPLAY" ? "ORIGINAL C/M" : "ORIGINAL",
    );
    assert.equal(productQuality(defaults.quality), defaults.quality);
  }
});

test("etiquetas: NEXCORE y OLED diagnóstico comparten violeta sin cambiar las otras calidades", () => {
  for (const quality of [
    "NEXCORE DIAGNOSTICO",
    "nexcore diagnóstico",
    "OLED SOFT 120HZ DIAG",
    "AMOLED",
  ])
    assert.equal(getQualityBadgeClass(quality), "badge-oled");
  for (const [quality, badge] of [
    ["ORIGINAL", "badge-original"],
    ["ORIGINAL C/M", "badge-cm"],
    ["INCELL", "badge-incell"],
    ["AAA", "badge-other"],
    ["EVERIZ CERTIFICADAS", "badge-other"],
  ])
    assert.equal(getQualityBadgeClass(quality), badge);
});
