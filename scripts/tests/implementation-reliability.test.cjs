const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

function productFixture() {
  let product = null;
  const receipts = new Map(),
    movements = [];
  const query = (value) => ({
    lean: async () => value,
    then: (yes, no) => Promise.resolve(value).then(yes, no),
  });
  const Product = {
    findOne: () => query(product),
    create: async (value) =>
      (product = {
        ...value,
        save: async function () {
          return this;
        },
      }),
    find: () => ({
      sort() {
        return this;
      },
      lean: async () => (product ? [product] : []),
    }),
    countDocuments: async () => 0,
  };
  const mocks = {
    "@/lib/security/admin": { requireAdmin: async () => null },
    "@/lib/security/atomic-response": { atomicResponse: async (run) => run() },
    "@/lib/mongoose": { __esModule: true, default: async () => {} },
    "@/lib/models/Product": { Product },
    "@/lib/models/StockHistory": {
      StockHistory: { create: async (row) => movements.push(row) },
    },
    "@/lib/models/Sale": { Sale: {} },
    "@/lib/models/ProductImage": { ProductImage: {} },
    "@/lib/models/MutationReceipt": {
      MutationReceipt: {
        findById: (id) => query(receipts.get(id)),
        create: async (row) => receipts.set(row._id, row),
      },
    },
    "@/lib/catalogImport": {},
    "@/lib/catalogRanking": {},
  };
  const route = loadSource("src/app/api/products/route.ts", mocks);
  const send = (body) =>
    route.POST(
      new Request("https://arca.test/api/products", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    );
  const body = {
    action: "add",
    requestId: "qa-product-unique-001",
    product: {
      marca: "QA",
      modelo: "A12",
      calidad: "ORIGINAL",
      categoria: "DISPLAY",
      precio: 10,
      stock: 3,
    },
  };
  return {
    send,
    body,
    movements,
    receipts,
    mocks,
    product: () => product,
    remove: () => (product = null),
  };
}

test("alta: un reintento recupera el mismo producto sin volver a sumar existencias", async () => {
  const f = productFixture();
  assert.equal((await f.send(f.body)).status, 200);
  const result = await (await f.send(f.body)).json();
  assert.equal(result.replayed, true);
  assert.equal(f.product().stock, 3);
  assert.equal(f.movements.length, 1);
  assert.equal(f.receipts.size, 1);
});
test("alta: precio, cantidad o identidad distintos no reutilizan el recibo anterior", async () => {
  const f = productFixture();
  await f.send(f.body);
  for (const patch of [{ stock: 4 }, { precio: 12 }, { modelo: "A03S" }])
    assert.equal(
      (await f.send({ ...f.body, product: { ...f.body.product, ...patch } }))
        .status,
      409,
    );
  assert.equal(f.product().stock, 3);
  assert.equal(f.movements.length, 1);
});
test("alta: permite otra entrada explícita con un identificador nuevo y conserva clientes antiguos", async () => {
  const f = productFixture();
  await f.send(f.body);
  assert.equal(
    (await f.send({ ...f.body, requestId: "qa-product-unique-002" })).status,
    200,
  );
  const { requestId, ...legacy } = f.body;
  assert.equal((await f.send(legacy)).status, 200);
  assert.equal(f.product().stock, 9);
});
test("alta: stock cero también conserva recibo y no depende de un movimiento de stock", async () => {
  const f = productFixture(),
    body = { ...f.body, product: { ...f.body.product, stock: 0 } };
  await f.send(body);
  assert.equal((await (await f.send(body)).json()).replayed, true);
  assert.equal(f.movements.length, 0);
  assert.equal(f.receipts.size, 1);
});
test("alta: eliminar el producto no permite que un reintento lo recree", async () => {
  const f = productFixture();
  await f.send(f.body);
  f.remove();
  const result = await (await f.send(f.body)).json();
  assert.equal(result.replayed, true);
  assert.equal(result.product, null);
  assert.equal(f.movements.length, 1);
});
test("alta: rechaza identificadores inválidos antes de cualquier escritura", async () => {
  const f = productFixture();
  for (const requestId of [null, {}, "", "x".repeat(101)])
    assert.equal((await f.send({ ...f.body, requestId })).status, 400);
  assert.equal(f.product(), null);
});
test("operaciones: resultado confirmado se consulta por sesión e identificador sin escrituras", async () => {
  const f = productFixture();
  await f.send(f.body);
  const route = loadSource("src/app/api/operations/route.ts", f.mocks);
  const result = await (
    await route.GET(
      new Request(
        "https://arca.test/api/operations?kind=product-add&requestId=" +
          f.body.requestId,
      ),
    )
  ).json();
  assert.equal(result.found, true);
  assert.equal(result.state, "committed");
  assert.equal(result.product.stock, 3);
  assert.equal(f.movements.length, 1);
  assert.equal(
    (
      await route.GET(
        new Request(
          "https://arca.test/api/operations?kind=other&requestId=invalid",
        ),
      )
    ).status,
    400,
  );
});

function browserFixture() {
  const keys = ["window", "localStorage", "fetch"],
    before = Object.fromEntries(keys.map((k) => [k, global[k]])),
    storage = new Map();
  global.window = new EventTarget();
  global.localStorage = {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  };
  return {
    load: () => loadSource("src/lib/pendingOperation.ts"),
    storage,
    restore: () => {
      for (const k of keys) {
        if (before[k] === undefined) delete global[k];
        else global[k] = before[k];
      }
    },
  };
}
test("recuperación: una recarga conserva el identificador después de perder la respuesta", async () => {
  const f = browserFixture(),
    ids = [];
  try {
    global.fetch = async (url, init) => {
      ids.push(JSON.parse(init.body).requestId);
      throw Error("lost response");
    };
    await assert.rejects(
      f
        .load()
        .requestOperation("stock", { action: "add", productId: "qa", qty: 3 }),
    );
    global.fetch = async (url, init) => {
      ids.push(JSON.parse(init.body).requestId);
      return Response.json({ success: true, replayed: true });
    };
    const reloaded = f.load();
    await reloaded.requestOperation("stock", {
      qty: 3,
      productId: "qa",
      action: "add",
    });
    assert.equal(ids[0], ids[1]);
    assert.equal(reloaded.pendingOperation("stock"), null);
  } finally {
    f.restore();
  }
});
test("recuperación: cambiar el formulario no transforma una operación incierta en otra", async () => {
  const f = browserFixture();
  try {
    global.fetch = async () => {
      throw Error("lost");
    };
    const mod = f.load();
    await assert.rejects(
      mod.requestOperation("sale", { action: "create", items: [{ qty: 1 }] }),
    );
    let sent = false;
    global.fetch = async () => {
      sent = true;
    };
    await assert.rejects(
      mod.requestOperation("sale", { action: "create", items: [{ qty: 2 }] }),
      /pendiente/,
    );
    assert.equal(sent, false);
  } finally {
    f.restore();
  }
});
test("recuperación: 503 o sesión expirada conservan el comprobante, rechazo definitivo lo retira", async () => {
  const f = browserFixture();
  try {
    const mod = f.load(),
      body = { action: "refund", saleId: "qa" };
    for (const status of [503, 401]) {
      global.fetch = async () => Response.json({ success: false }, { status });
      await mod.requestOperation("refund", body);
      assert.ok(mod.pendingOperation("refund"));
    }
    global.fetch = async () =>
      Response.json({ success: false }, { status: 400 });
    await mod.requestOperation("refund", body);
    assert.equal(mod.pendingOperation("refund"), null);
  } finally {
    f.restore();
  }
});
test("recuperación: almacenamiento corrupto o lleno bloquea el envío sin perder el comprobante", async () => {
  const f = browserFixture();
  try {
    let sent = false;
    global.fetch = async () => {
      sent = true;
    };
    const mod = f.load();
    f.storage.set("el_arca_pending_operation_v1:stock", "{");
    await assert.rejects(mod.requestOperation("stock", { action: "add" }));
    assert.equal(sent, false);
    f.storage.clear();
    localStorage.setItem = () => {
      throw Error("quota");
    };
    await assert.rejects(
      mod.requestOperation("stock", { action: "add" }),
      /identificador/,
    );
    assert.equal(sent, false);
  } finally {
    f.restore();
  }
});
test("recuperación: consultar una operación todavía no confirmada conserva el reintento", async () => {
  const f = browserFixture();
  try {
    const mod = f.load();
    global.fetch = async () => {
      throw Error("lost");
    };
    await assert.rejects(mod.requestOperation("stock", { action: "add" }));
    const op = mod.pendingOperation("stock");
    global.fetch = async () => Response.json({ success: true, found: false });
    await mod.checkOperation(op);
    assert.ok(mod.pendingOperation("stock"));
    global.fetch = async () =>
      Response.json({ success: true, found: true, product: { id: "qa" } });
    await mod.checkOperation(op);
    assert.equal(mod.pendingOperation("stock"), null);
  } finally {
    f.restore();
  }
});

test("duplicados cortos: coincidencias exactas conservan las barreras de calidad y variante", () => {
  const { detectDuplicates } = loadSource("src/lib/duplicateDetector.ts");
  for (const modelo of ["A12", "G20", "A5", "A03S"]) {
    const p = {
      id: "a",
      marca: "QA",
      modelo,
      calidad: "ORIGINAL",
      categoria: "DISPLAY",
      precio: 10,
      stock: 1,
    };
    assert.equal(detectDuplicates([p, { ...p, id: "b" }]).length, 1);
    assert.equal(
      detectDuplicates([p, { ...p, id: "b", calidad: "INCELL" }]).length,
      0,
    );
    assert.equal(
      detectDuplicates([p, { ...p, id: "b", modelo: modelo + " PRO" }]).length,
      0,
    );
    assert.equal(
      detectDuplicates([p, { ...p, id: "b", categoria: "BATERIA" }]).length,
      0,
    );
  }
});
test("etiqueta manual: mantiene el contrato publicado sin crear referencias vendibles", () => {
  const { createManualSticker, isManualSticker } = loadSource(
    "src/lib/manualSticker.ts",
  );
  const p = createManualSticker("LOTE A\nREVISADO");
  assert.ok(isManualSticker(p));
  assert.equal(p.id, "sticker-manual:LOTE A\nREVISADO");
  assert.equal(p.stock, 0);
  assert.equal(p.precio, 0);
  assert.equal(p.modelo, "LOTE A\nREVISADO");
});

test("puente: recibos repetidos conservan fecha y reparan un fallo de historial sin transmitir", async () => {
  let message = {
      _id: "qa-out",
      provider: "bridge",
      status: "sent",
      providerId: "provider-1",
    },
    fail = true;
  const logs = [];
  const { advanceDelivery } = loadSource("src/lib/whatsapp/delivery.ts", {
    "@/lib/models/BotState": {
      BotOutbound: {
        findOneAndUpdate: async (f, u) => {
          if (f.status.$nin.includes(message.status)) return null;
          Object.assign(message, u.$set);
          return message;
        },
        findOne: () => ({ lean: async () => message }),
        updateOne: async (f, u) => Object.assign(message, u.$set),
      },
    },
    "@/lib/models/WhatsAppLog": {
      WhatsAppLog: {
        updateMany: async (f, u) => {
          if (fail) throw Error("log unavailable");
          logs.push(u.$set.status);
        },
      },
    },
    "./campaigns": {},
  });
  await assert.rejects(advanceDelivery("qa-out", "read", "provider-1"));
  const first = message.readAt;
  assert.equal(message.deliveryLogPending, true);
  fail = false;
  await advanceDelivery("qa-out", "read");
  assert.equal(message.readAt, first);
  assert.equal(message.providerId, "provider-1");
  assert.equal(message.deliveryLogPending, false);
  assert.equal(logs.at(-1), "read");
  for (const status of ["sent", "delivered", "failed", "submitted"])
    await advanceDelivery("qa-out", status, "provider-1");
  assert.equal(message.status, "read");
  assert.equal(message.readAt, first);
});

test("middleware: login conserva el destino y todas las respuestas llevan protecciones", async () => {
  const { NextRequest } = require("next/server");
  const { middleware } = loadSource("src/middleware.ts", {
    "@/lib/security/session": {
      SESSION_COOKIE: "session",
      validSession: async (token) => token === "valid",
      sameOrigin: () => false,
    },
  });
  for (const path of ["/admin/pos", "/api/stock", "/admin/acceso"]) {
    const r = await middleware(new NextRequest("https://arca.test" + path));
    assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(r.headers.get("X-Frame-Options"), "DENY");
    assert.match(r.headers.get("Cache-Control"), /no-store/);
    if (path === "/admin/pos")
      assert.equal(
        r.headers.get("x-middleware-rewrite"),
        "https://arca.test/admin/acceso",
      );
    if (path === "/api/stock") assert.equal(r.status, 401);
  }
  const forbidden = await middleware(
    new NextRequest("https://arca.test/api/products", {
      method: "POST",
      headers: { cookie: "session=valid" },
    }),
  );
  assert.equal(forbidden.status, 403);
  assert.ok(forbidden.headers.get("Content-Security-Policy"));
});
