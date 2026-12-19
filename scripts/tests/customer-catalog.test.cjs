const test = require("node:test"),
  assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const {
  filterCustomerModelVariants,
  customerCatalogReply,
  normalizeCustomerQuery,
} = loadSource("src/lib/whatsapp/customerCatalog.ts");
const { customerSearchText } = loadSource("src/lib/whatsapp/customer.ts");
test("conversación: elige el menor precio disponible de la referencia solicitada", () => {
  const options = [
    { ...item("REDMI 9A"), precio: 20, calidad: "ORIGINAL" },
    { ...item("REDMI 9A"), precio: 12, calidad: "INCELL" },
    { ...item("REDMI 9A"), precio: 3, stock: 0 },
    { ...item("REDMI 9C"), precio: 4 },
  ];
  const question = "De esas opciones, ¿cuál es la más económica?";
  const query = customerSearchText(question, [{ sender: "user", text: "busco pantalla para mi Redmi9a" }]);
  const found = filterCustomerModelVariants(options, query);
  const reply = customerCatalogReply(question, query, found, 900);
  assert.match(reply, /12 USD/);
  assert.doesNotMatch(reply, /20 USD|3 USD|4 USD|9C/);
  const advice = "¿Cuál me recomiendas?";
  const turns = [{ sender: "user", text: "Busco pantalla Redmi9A" }];
  const adviceQuery = customerSearchText(advice, turns);
  const adviceReply = customerCatalogReply(advice, adviceQuery, filterCustomerModelVariants(options, adviceQuery), 900);
  assert.match(adviceReply, /20 USD/);
  assert.match(adviceReply, /12 USD/);
  assert.match(adviceReply, /menor precio o buscas una calidad/);
  const preference = "Quiero ahorrar";
  const continued = customerSearchText(preference, [...turns, { sender: "user", text: advice }]);
  assert.match(customerCatalogReply(preference, continued, filterCustomerModelVariants(options, continued), 900), /menor precio[\s\S]*12 USD/);
  assert.equal(normalizeCustomerQuery("RedmiNote11"), "REDMI NOTE 11");
});
const item = (modelo, id = "test") => ({
  id,
  modelo,
  marca: "XIAOMI",
  calidad: "ORIGINAL",
  precio: 12,
  stock: 5,
  categoria: "DISPLAY",
});
test("A70: conserva pieza y modelo cuando el cliente responde únicamente la marca", () => {
  const history = [{ sender: "user", text: "Arca tenemos pantalla d A70" }];
  const query = customerSearchText("Samsung", history);
  assert.match(query, /pantalla d A70 Samsung/i);
  assert.equal(customerSearchText("Samsung", [{ sender: "user", text: "Pantalla de Xiaomi Redmi A5" }]), "Samsung");
  assert.equal(normalizeCustomerQuery("SM-A70"), normalizeCustomerQuery("SM a70"));
  assert.deepEqual(filterCustomerModelVariants([item("SAMSUNG A70"), item("SAMSUNG A70S", "other")], "SM-A70").map(p => p.id), ["test"]);
});
test("Realme: C21Y y C21 son referencias distintas, también con el sufijo escrito separado", () => {
  const options = [
    {
      ...item("C11 2021 / C20 / C21 / NARZO 5I", "c21"),
      marca: "REALME / NARZO",
      precio: 13,
      stock: 4,
    },
    { ...item("C25Y / C21Y", "c21y"), marca: "REALME", precio: 12, stock: 0 },
  ];
  for (const q of ["Pantalla realme C21Y", "Pantalla de realmi c21 y"]) {
    const found = filterCustomerModelVariants(options, q);
    assert.deepEqual(
      found.map((p) => p.id),
      ["c21y"],
    );
    const reply = customerCatalogReply(q, q, found, 870);
    assert.equal(reply, "Este modelo está agotado.");
  }
  assert.deepEqual(
    filterCustomerModelVariants(options, "Pantalla Realme C21").map(
      (p) => p.id,
    ),
    ["c21"],
  );
});
test("cotización: modelo y calidad, disponibilidad y ambas monedas usan negrita WhatsApp válida", () => {
  const p = {
    ...item("IPHONE XR"),
    marca: "IPHONE",
    calidad: "INCELL",
    precio: 20,
    stock: 4,
  };
  const reply = customerCatalogReply(
    "Pantalla iPhone XR",
    "Pantalla iPhone XR",
    [p],
    870,
  );
  assert.match(reply, /\*IPHONE XR · INCELL\*/);
  assert.match(reply, /\*Disponible\*/);
  assert.match(reply, /\*20 USD\*/);
  assert.match(reply, /\*17.?400 CUP\*/);
  assert.doesNotMatch(reply, /\*\*|reserv|apart/i);
});
test("agotado: avisa sin precios, calidad ni detalles de referencia", () => {
  const p = { ...item("C25Y / C21Y"), marca: "REALME", stock: 0 };
  const reply = customerCatalogReply(
    "Precio pantalla C21Y",
    "Pantalla C21Y",
    [p],
    870,
  );
  assert.equal(reply, "Este modelo está agotado.");
});

test("cotización iPhone: omite INCELL agotada y conserva OLED disponible y bajo stock", () => {
  const options = [
    {
      ...item("IPHONE 12 PRO MAX", "incell"),
      marca: "IPHONE",
      calidad: "INCELL",
      precio: 27,
      stock: 0,
    },
    {
      ...item("IPHONE 12 PRO MAX", "oled"),
      marca: "IPHONE",
      calidad: "OLED SOFT 120HZ DIAG",
      precio: 50,
      stock: 1,
    },
  ];
  const reply = customerCatalogReply(
    "Pantalla iPhone 12 Pro Max",
    "Pantalla iPhone 12 Pro Max",
    options,
    900,
  );
  assert.match(reply, /IPHONE 12 PRO MAX · OLED SOFT 120HZ DIAG/);
  assert.match(reply, /Disponible · bajo stock/);
  assert.match(reply, /50 USD/);
  assert.match(reply, /45.?000 CUP/);
  assert.doesNotMatch(reply, /INCELL|27 USD|24.?300 CUP|agotado|referencia/i);
});

test("catálogo: los agotados no ocupan las cinco opciones ni causan ambigüedad de marca", () => {
  const exhausted = Array.from({ length: 6 }, (_, i) => ({
    ...item("HONOR 9A", `empty-${i}`),
    marca: "HONOR",
    stock: 0,
  }));
  const available = { ...item("REDMI 9A"), stock: 2 };
  const reply = customerCatalogReply(
    "Tienes pantalla 9A",
    "pantalla 9A",
    [...exhausted, available],
    900,
  );
  assert.match(reply, /REDMI 9A/);
  assert.doesNotMatch(reply, /HONOR|qué marca|parcial|agotado/i);
});
test("bot: respeta marco, tecnología y 120Hz sin tratar la calidad como modelo", () => {
  const options = [
    { ...item("IPHONE 12 PRO MAX", "incell"), calidad: "INCELL" },
    { ...item("IPHONE 12 PRO MAX", "framed"), calidad: "INCELL C/M" },
    { ...item("IPHONE 12 PRO MAX", "oled"), calidad: "OLED SOFT 120HZ DIAG" },
  ];
  assert.deepEqual(
    filterCustomerModelVariants(
      options,
      "Pantalla iPhone 12 Pro Max incell con marco",
    ).map((p) => p.id),
    ["framed"],
  );
  assert.deepEqual(
    filterCustomerModelVariants(
      options,
      "Pantalla iPhone 12 Pro Max OLED SOFT 120 HZ",
    ).map((p) => p.id),
    ["oled"],
  );
  assert.deepEqual(
    filterCustomerModelVariants(
      options,
      "Pantalla iPhone 12 Pro Max incell sin marco",
    ).map((p) => p.id),
    ["incell"],
  );
});
test("bot: Note 9 no equivale a Note 9 Pro; Pro y Pro Max son versiones distintas", () => {
  const base = item("REDMI NOTE 9 / 10X", "base"),
    pro = item("REDMI NOTE 9 PRO / NOTE 9S", "pro");
  assert.deepEqual(
    filterCustomerModelVariants([base, pro], "Pantalla Redmi Note 9").map(
      (p) => p.id,
    ),
    ["base"],
  );
  assert.deepEqual(
    filterCustomerModelVariants([base, pro], "Pantalla Redmi Note 9 Pro").map(
      (p) => p.id,
    ),
    ["pro"],
  );
  assert.equal(
    filterCustomerModelVariants([item("IPHONE 12 PRO MAX")], "iPhone 12 Pro")
      .length,
    0,
  );
});
test("bot: no combina 11 con 4G que pertenece a otra variante de la misma ficha", () => {
  const mixed = item("REDMI NOTE 10 PRO 4G / NOTE 11 PRO / NOTE 12 PRO 4G");
  assert.equal(
    filterCustomerModelVariants([mixed], "Redmi Note 11 4g").length,
    0,
  );
  assert.equal(
    filterCustomerModelVariants(
      [item("REDMI 10 / NOTE 11 4G")],
      "Redmi Note 11 4g",
    ).length,
    1,
  );
});
test("bot: alias escritos con espacios, confirmación breve y calidad con Hz", () => {
  assert.match(normalizeCustomerQuery("realmi c21 y"), /REALME C21Y/);
  assert.match(normalizeCustomerQuery("red mi 9 A"), /REDMI 9A/);
  assert.doesNotMatch(normalizeCustomerQuery("A12 y A50"), /A12Y/);
  assert.equal(
    customerSearchText("???", [
      { sender: "user", text: "Pantalla 9A" },
      { sender: "model", text: "Error IA" },
    ]),
    "Pantalla 9A",
  );
  assert.match(
    customerSearchText("OLED SOFT 120HZ", [
      { sender: "user", text: "Pantalla iPhone 12 Pro Max" },
    ]),
    /12 Pro Max/,
  );
  const battery = customerSearchText("Batería", [
    { sender: "user", text: "Pantalla iPhone XR INCELL con marco" },
  ]);
  assert.match(battery, /XR/);
  assert.doesNotMatch(battery, /INCELL|marco/i);
});
test("bot: no inventa ausencias, precios CUP ni stock exacto; distingue un agotado", () => {
  const quantityQuery = customerSearchText("Cuántas unidades quedan", [
    { sender: "user", text: "Pantalla Redmi 9A" },
  ]);
  assert.match(quantityQuery, /9A/);
  const quantityReply = customerCatalogReply(
    "Cuántas unidades quedan",
    quantityQuery,
    [item("REDMI 9A")],
    880,
  );
  assert.match(quantityReply, /Hay disponibilidad/);
  assert.doesNotMatch(quantityReply, /5 unidades/);
  assert.doesNotMatch(
    customerCatalogReply("Batería iPhone 8", "Batería iPhone 8", [], 880),
    /no tenemos|no contamos/i,
  );
  assert.equal(
    customerCatalogReply("Dónde están", "Dónde están", [], 880),
    undefined,
  );
  let reply = customerCatalogReply(
    "Pantalla Redmi 9A",
    "Pantalla Redmi 9A",
    [item("REDMI 9A")],
    undefined,
  );
  assert.match(reply, /12 USD/);
  assert.doesNotMatch(reply, /CUP|5 unidades/);
  reply = customerCatalogReply(
    "Precio pantalla Redmi 9A",
    "Pantalla Redmi 9A",
    [{ ...item("REDMI 9A"), stock: 0 }],
    880,
  );
  assert.equal(reply, "Este modelo está agotado.");
});
test("bot: ambigüedad de marca se aclara; no inventa compatibilidad ni precios históricos", () => {
  const a = item("REDMI 9A"),
    b = { ...item("HONOR 9A"), marca: "HONOR" };
  assert.equal(
    customerCatalogReply(
      "Qué significa original",
      "Pantalla Redmi 9A original",
      [a],
      880,
    ),
    undefined,
  );
  assert.match(
    customerCatalogReply("Tienes pantalla 9A", "pantalla 9A", [a, b], 880),
    /qué marca/,
  );
  assert.equal(
    customerCatalogReply(
      "Qué precio tenía cuando había",
      "Pantalla Redmi 9A",
      [a],
      880,
    ),
    undefined,
  );
  const reply = customerCatalogReply(
    "Con qué es compatible la pantalla Redmi 9A",
    "Pantalla Redmi 9A",
    [a],
    880,
  );
  assert.match(reply, /REDMI 9A/);
  assert.doesNotMatch(reply, /9C|exclusiv/);
});
