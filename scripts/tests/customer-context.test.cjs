const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { customerSearchText, customerCatalogConstraints } = loadSource(
  "src/lib/whatsapp/customer.ts",
);
const turns = (...texts) => texts.map((text) => ({ sender: "user", text }));
test("conversación: cambia de pieza para el mismo teléfono y acepta una corrección de modelo", () => {
  const history = turns("Necesito la pantalla OLED con marco para mi Redmi9A");
  const battery = customerSearchText(
    "¿Y cuánto vale la batería para ese mismo teléfono?",
    history,
  );
  assert.match(battery, /Redmi9A.*batería/i);
  assert.doesNotMatch(battery, /pantalla|marco|oled/i);
  assert.equal(
    customerSearchText("en realidad es un Redmi 9C", history),
    "pantalla en realidad es un Redmi 9C",
  );
  assert.doesNotMatch(
    customerSearchText("para otro celular quiero batería", history),
    /9A/i,
  );
});
const { businessReply } = loadSource("src/lib/whatsapp/customerPolicy.ts");

test("cliente: retoma el repuesto tras una pregunta sobre la tienda", () => {
  const query = customerSearchText(
    "¿Y cuánto cuesta?",
    turns("Pantalla Samsung A12", "¿A qué hora abren?", "Gracias"),
  );
  assert.match(query, /Pantalla Samsung A12/);
  assert.doesNotMatch(query, /abren/);
});

test("cliente: cambiar el marco reemplaza la opción anterior", () => {
  const query = customerSearchText(
    "¿Y el precio?",
    turns("Pantalla Samsung A12 OLED con marco", "No, mejor sin marco"),
  );
  assert.match(query, /A12 OLED.*sin marco/i);
  assert.doesNotMatch(query, /con marco/i);
});

test("cliente: cambiar de versión sustituye el dato anterior", () => {
  assert.equal(
    customerSearchText(
      "¿Y la versión 5G?",
      turns("Pantalla Redmi Note 11 Pro 4G"),
    ),
    "Pantalla Redmi Note 11 Pro 5G",
  );
  assert.equal(
    customerSearchText("¿Y el Pro Max?", turns("Pantalla iPhone 13 Pro")),
    "Pantalla iPhone 13 Pro Max",
  );
});

test("cliente: un modelo nuevo conserva la pieza, sin heredar calidad ni marco", () => {
  assert.equal(
    customerSearchText(
      "¿Y del Redmi Note 11?",
      turns("Pantalla Samsung A12 OLED con marco"),
    ),
    "Pantalla ¿Y del Redmi Note 11?",
  );
});

test("cliente: el número del modelo no se interpreta como teléfono de la tienda", () => {
  assert.equal(businessReply("El número del modelo es A12"), undefined);
  assert.match(
    businessReply("¿Cuál es el número del local?", { contact: "Confirmado" }),
    /Confirmado/,
  );
});

test("cliente: mantiene la marca al pedir precios y no vuelve al modelo anterior", () => {
  const history = turns(
    "Pantalla Redmi 9A",
    "Y dime si hay de iPhone y los modelos",
  );
  const query = customerSearchText("Y los precios", history);
  assert.match(query, /iPhone/);
  assert.doesNotMatch(query, /9A|Redmi/);
});

test("cliente: resuelve varios seguimientos y nunca usa modelos sugeridos por el bot", () => {
  const history = [
    ...turns("Pantalla Samsung A12", "Con marco"),
    { sender: "model", text: "Tenemos Redmi 9A" },
    ...turns("Gracias"),
  ];
  assert.match(customerSearchText("Y el precio", history), /Samsung A12/);
  assert.doesNotMatch(customerSearchText("Y el precio", history), /Redmi/);
  assert.equal(
    customerSearchText("Ahora Pixel 99Z", history),
    "Ahora Pixel 99Z",
  );
});

test("cliente: una respuesta 4G conserva el Note 11; una batería sustituye la categoría pantalla", () => {
  assert.match(
    customerSearchText("4g", turns("Pantalla Redmi Note 11")),
    /Note 11.*4g/,
  );
  const battery = customerSearchText("Batería", turns("Pantalla iPhone XR"));
  assert.match(battery, /iPhone XR.*Batería/);
  assert.doesNotMatch(battery, /Pantalla/i);
});

function matches(product, conditions) {
  return conditions.every((c) =>
    c.$or.some((part) =>
      Object.entries(part).every(([key, regex]) =>
        regex.test(product[key] || ""),
      ),
    ),
  );
}
test("cliente: XR y la marca delimitan resultados; SE no interpreta el pronombre se", () => {
  const xr = customerCatalogConstraints("Batería iPhone XR");
  assert.equal(matches({ marca: "IPHONE", modelo: "IPHONE XR" }, xr), true);
  assert.equal(matches({ marca: "IPHONE", modelo: "IPHONE 11" }, xr), false);
  assert.equal(matches({ marca: "OTRA", modelo: "XRANDOM" }, xr), false);
  const se = customerCatalogConstraints("pantalla iphone se");
  assert.equal(matches({ marca: "IPHONE", modelo: "IPHONE XR" }, se), false);
  assert.deepEqual(customerCatalogConstraints("se puede saber el precio"), []);
  assert.equal(
    matches(
      { marca: "XIAOMI", modelo: "A12" },
      customerCatalogConstraints("Samsung A12"),
    ),
    false,
  );
});
