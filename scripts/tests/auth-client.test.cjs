const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
const { logoutAdminResult, loginAdminResult } = loadSource(
  "src/lib/auth-client.ts",
);

test("cerrar sesión: exige confirmación del servidor y conserva errores de revocación", async () => {
  const original = global.fetch;
  try {
    global.fetch = async () => Response.json({ authenticated: false });
    assert.deepEqual(await logoutAdminResult(), { success: true });
    global.fetch = async () =>
      Response.json({ error: "No se pudo revocar" }, { status: 503 });
    assert.deepEqual(await logoutAdminResult(), {
      success: false,
      error: "No se pudo revocar",
    });
    global.fetch = async () => Response.json({ authenticated: true });
    assert.equal((await logoutAdminResult()).success, false);
    global.fetch = async () => {
      throw new Error("offline");
    };
    assert.equal((await logoutAdminResult()).success, false);
  } finally {
    global.fetch = original;
  }
});

test("acceso: distingue límite de intentos y problemas de conexión", async () => {
  const original = global.fetch;
  try {
    global.fetch = async () =>
      Response.json({ error: "Demasiados intentos" }, { status: 429 });
    assert.deepEqual(await loginAdminResult("qa"), {
      authenticated: false,
      error: "Demasiados intentos",
    });
    global.fetch = async () => {
      throw new Error("offline");
    };
    assert.match((await loginAdminResult("qa")).error, /conectar/);
  } finally {
    global.fetch = original;
  }
});
