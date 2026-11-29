const test = require("node:test"),
  assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const policy = loadSource("src/lib/whatsapp/customerPolicy.ts");
test("cliente: retira ofertas de reserva o apartado sin borrar una negativa explícita", () => {
  assert.equal(
    policy.withoutReservationOffers(
      "Información verificada. ¿Deseas que te reservemos una?",
    ),
    "Información verificada.",
  );
  assert.doesNotMatch(
    policy.withoutReservationOffers("¿Quieres que te apartemos una?"),
    /te apartemos/,
  );
  assert.match(
    policy.withoutReservationOffers(
      "No podemos reservar productos por este chat.",
    ),
    /No podemos reservar/,
  );
  assert.equal(
    policy.withoutReservationOffers("Gracias. Puedo orientarte."),
    "Gracias.\nPuedo orientarte.",
  );
});
const queue = loadSource("src/lib/whatsapp/queuePolicy.ts");
const proposals = loadSource("src/lib/ai/proposalFormat.ts");
const catalog = loadSource("src/lib/whatsapp/customerCatalog.ts");
test("recepción: una descarga lenta conserva el orden del chat sin bloquear a otro", async () => {
  const receiver =
    require("../../whatsapp-bridge/chat-receiver").chatReceiver();
  const trace = [];
  let release;
  const first = receiver.enqueue("one", async () => {
    await new Promise((r) => {
      release = r;
    });
    trace.push("audio");
  });
  const second = receiver.enqueue("one", async () => trace.push("text"));
  const other = receiver.enqueue("two", async () => trace.push("other"));
  await other;
  assert.deepEqual(trace, ["other"]);
  release();
  await Promise.all([first, second]);
  assert.deepEqual(trace, ["other", "audio", "text"]);
  assert.equal(receiver.size(), 0);
});
test("políticas: no reserva ni crea órdenes para clientes; no inventa precios históricos", () => {
  assert.match(
    policy.businessReply("resérvame una pantalla A12"),
    /no se realizan/,
  );
  assert.match(
    policy.businessReply("Qué precio tenía cuando había"),
    /No dispongo de un historial/,
  );
  assert.equal(policy.businessReply("Precio actual de A12"), undefined);
});
test("negocio: responde únicamente campos confirmados, incluyendo preguntas combinadas", () => {
  const reply = policy.businessReply("Dirección y horario", {
    address: "Dirección confirmada",
  });
  assert.match(reply, /Dirección confirmada/);
  assert.match(reply, /Horario: sin información confirmada/);
  assert.doesNotMatch(reply, /8:00|lunes/i);
});
test("varios modelos: conserva pieza y marca sin corregir A03G a A03S", () => {
  const queries = policy.splitCustomerQueries(
    "pantalla Samsung A12, A03G y Redmi 14C",
  );
  assert.equal(queries.length, 3);
  assert.match(queries[1], /Samsung A03G/);
  assert.doesNotMatch(queries[2], /Samsung/);
  assert.deepEqual(policy.splitCustomerQueries("Hola\npantalla\nA12"), []);
  const mixed = policy.splitCustomerQueries(
    "pantalla Samsung A12, batería A50",
  );
  assert.doesNotMatch(mixed[1], /pantalla/);
  assert.match(mixed[1], /batería A50/);
  const products = [
    {
      id: "a03s",
      marca: "SAMSUNG",
      modelo: "A03S",
      calidad: "ORIGINAL",
      categoria: "DISPLAY",
      precio: 13,
      stock: 1,
    },
  ];
  assert.equal(
    catalog.filterCustomerModelVariants(products, queries[1]).length,
    0,
  );
});
test("cola: agrupación limitada; excluye acciones y audio, concurrencia acotada", () => {
  assert.equal(queue.groupDeadline(1000, 5500), 6000);
  assert.equal(queue.groupDeadline(1000, 2000), 4000);
  assert.equal(queue.canGroup("CONFIRMAR A1234567", false, null), false);
  assert.equal(queue.canGroup("hola", true, null), false);
  assert.equal(queue.canGroup("hola", false, {}), false);
  const old = process.env.BOT_CONCURRENCY;
  try {
    process.env.BOT_CONCURRENCY = "100";
    assert.equal(queue.botConcurrency(), 4);
    process.env.BOT_CONCURRENCY = "1";
    assert.equal(queue.botConcurrency(), 1);
  } finally {
    if (old == null) delete process.env.BOT_CONCURRENCY;
    else process.env.BOT_CONCURRENCY = old;
  }
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(queue.retryDelay),
    [1000, 5000, 15000, 60000, 60000],
  );
});
test("propuesta: legible, importes por línea, total y PENDIENTE sin JSON", () => {
  const p = {
    id: "test",
    marca: "SAMSUNG",
    modelo: "A12",
    calidad: "ORIGINAL",
    precio: 12.5,
    stock: 4,
  };
  const text = proposals.proposalText(
    [
      {
        type: "CREAR_ORDEN",
        payload: {
          clientName: "Taller de prueba",
          items: [{ productQuery: "test", qty: 3 }],
          currency: "USD",
          paid: false,
        },
      },
    ],
    [p],
    880,
  );
  assert.match(text, /SAMSUNG A12/);
  assert.match(text, /PENDIENTE/);
  assert.match(text, /3 × 12[.,]50 USD = 37[.,]50 USD/);
  assert.match(text, /33.?000[.,]00 CUP/);
  assert.doesNotMatch(text, /productQuery|"items"|\{\s*"/);
});
test("propuestas largas: conserva todas las líneas y rechaza secciones que no puede dividir", () => {
  const body = Array.from(
    { length: 50 },
    (_, i) => `Producto ${i}: ${"A".repeat(150)}`,
  ).join("\n\n");
  const divided = proposals.proposalParts(body);
  assert.match(divided, /Parte 1\//);
  for (let i = 0; i < 50; i++) assert.ok(divided.includes(`Producto ${i}:`));
  assert.throws(
    () => proposals.proposalParts("A".repeat(3300)),
    /Divide el lote/,
  );
});
test("nuevas APIs: todas rechazan lectura y escritura sin sesión antes de acceder a datos", async () => {
  for (const file of ["conversations", "knowledge", "photo", "health"]) {
    const route = loadSource(`src/app/api/whatsapp/admin/${file}/route.ts`, {
      "@/lib/security/admin": {
        requireAdmin: async () =>
          Response.json({ error: "Sesión" }, { status: 401 }),
      },
    });
    for (const method of ["GET", "PATCH", "PUT"].filter((m) => route[m]))
      assert.equal(
        (
          await route[method](
            new Request("https://example.test/api", { method }),
          )
        ).status,
        401,
      );
  }
});
