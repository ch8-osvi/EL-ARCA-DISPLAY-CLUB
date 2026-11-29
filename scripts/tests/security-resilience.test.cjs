const test = require("node:test");
const assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");

test("origen: rechaza peticiones cross-site incluso sin Origin", () => {
  const { sameOrigin } = loadSource("src/lib/security/session.ts");
  const request = (headers) =>
    new Request("https://arca.test/api/products", { headers });
  assert.equal(sameOrigin(request({ "sec-fetch-site": "cross-site" })), false);
  assert.equal(sameOrigin(request({ origin: "https://evil.test" })), false);
  assert.equal(
    sameOrigin(
      request({ origin: "https://arca.test", "sec-fetch-site": "same-origin" }),
    ),
    true,
  );
  assert.equal(sameOrigin(request({})), true);
});

test("limitador: recupera la carrera de creación y cuenta el intento", async () => {
  const calls = [];
  const { allowRequest } = loadSource("src/lib/security/limits.ts", {
    "@/lib/mongoose": { __esModule: true, default: async () => {} },
    mongoose: {
      models: {
        RequestLimit: {
          findOneAndUpdate: async (...args) => {
            calls.push(args);
            if (calls.length === 1)
              throw Object.assign(new Error("duplicate"), { code: 11000 });
            return { count: 9 };
          },
        },
      },
      Schema: class {
        index() {}
      },
    },
  });
  assert.equal(await allowRequest("login:qa", 8, 900), false);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0][0], calls[1][0]);
  assert.equal(calls[1][2].upsert, undefined);
});

test("login: fallos de infraestructura devuelven 503 y JSON malformado 400", async () => {
  let unavailable = true;
  const route = loadSource("src/app/api/auth/session/route.ts", {
    "@/lib/security/limits": {
      allowRequest: async () => {
        if (unavailable) throw new Error("offline");
        return true;
      },
    },
    "@/lib/security/admin": {
      registerSession: async () => {},
      revokeSession: async () => {
        throw new Error("offline");
      },
      requireAdmin: async () => null,
    },
  });
  const request = (body) =>
    new Request("https://arca.test/api/auth/session", { method: "POST", body });
  assert.equal((await route.POST(request("{}"))).status, 503);
  unavailable = false;
  for (const body of ["null", "[]", "{", '{"password":123}'])
    assert.equal((await route.POST(request(body))).status, 400);
  assert.equal(
    (
      await route.DELETE(
        new Request("https://arca.test/api/auth/session", { method: "DELETE" }),
      )
    ).status,
    503,
  );
});
