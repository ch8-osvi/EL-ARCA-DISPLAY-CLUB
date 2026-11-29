const test = require("node:test"),
  assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path");
const { loadSource } = require("./helpers/load-source.cjs");
const { printViaBluetooth, printViaUsb } = loadSource(
  "src/components/PrintTicket.tsx",
);
const ticket = {
  orderNumber: "TEST",
  items: [],
  currency: "USD",
  exchangeRate: 880,
  subtotalUSD: 0,
  totalUSD: 0,
  totalCUP: 0,
  paid: true,
  createdAt: "2026-10-31T12:00:00Z",
};
async function withNavigator(value, fn) {
  const old = Object.getOwnPropertyDescriptor(global, "navigator");
  Object.defineProperty(global, "navigator", { configurable: true, value });
  try {
    await fn();
  } finally {
    if (old) Object.defineProperty(global, "navigator", old);
    else delete global.navigator;
  }
}
test("impresión: Bluetooth con respuesta no utiliza un método sin respuesta no admitido", async () => {
  let written = 0;
  const char = {
    properties: { write: true, writeWithoutResponse: false },
    writeValueWithoutResponse: async () => {
      throw Error("Unsupported");
    },
    writeValueWithResponse: async () => {
      written++;
    },
  };
  const device = {
    gatt: {
      connect: async () => ({
        getPrimaryService: async () => ({
          getCharacteristics: async () => [char],
        }),
      }),
    },
  };
  await withNavigator(
    { bluetooth: { requestDevice: async () => device } },
    async () => {
      assert.equal((await printViaBluetooth(ticket)).success, true);
      assert.ok(written > 0);
    },
  );
});
test("impresión: USB libera bloqueo y cierra el puerto incluso si falla la escritura", async () => {
  let released = false,
    closed = false;
  const port = {
    open: async () => {},
    writable: {
      getWriter: () => ({
        write: async () => {
          throw Error("Simulated print error");
        },
        releaseLock: () => {
          released = true;
        },
      }),
    },
    close: async () => {
      closed = true;
    },
  };
  await withNavigator(
    { serial: { requestPort: async () => port } },
    async () => {
      assert.equal((await printViaUsb(ticket)).success, false);
      assert.equal(released, true);
      assert.equal(closed, true);
    },
  );
});
test("contenedor: los módulos locales requeridos por el puente están incluidos en COPY", () => {
  const root = path.resolve(__dirname, "../../whatsapp-bridge"),
    docker = fs.readFileSync(path.join(root, "Dockerfile"), "utf8");
  const copyPatterns = [...docker.matchAll(/^COPY (.+) \.\/$/gm)].flatMap((m) =>
    m[1].split(/\s+/),
  );
  const needed = new Set();
  for (const file of fs.readdirSync(root).filter((f) => f.endsWith(".js"))) {
    const text = fs.readFileSync(path.join(root, file), "utf8");
    for (const m of text.matchAll(/require\(["']\.\/([^"']+)["']\)/g))
      needed.add(m[1].endsWith(".js") ? m[1] : m[1] + ".js");
  }
  for (const module of needed)
    assert.ok(
      copyPatterns.some(
        (p) => p === module || (p === "*.js" && module.endsWith(".js")),
      ),
      `${module} falta en Docker`,
    );
  assert.match(
    fs.readFileSync(path.join(root, ".dockerignore"), "utf8"),
    /auth_session\//,
  );
});
