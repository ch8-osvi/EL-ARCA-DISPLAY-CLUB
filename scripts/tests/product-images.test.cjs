const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { loadSource } = require("./helpers/load-source.cjs");
const images = loadSource("src/lib/productImages.ts");
const id = "00112233-4455-4677-8899-aabbccddeeff";
const storage = loadSource("src/lib/productImageStorage.ts", {
  "./models/ProductImage": { ProductImage: {} },
});
test("fotos: referencias cerradas, sin URLs externas ni rutas arbitrarias", () => {
  assert.equal(images.productImageUrl(id), `/api/product-images/${id}/thumb`);
  for (const value of [
    "../../secret",
    "https://evil.test/a.svg",
    { $ne: null },
    1,
    "x",
    null,
  ])
    assert.equal(images.productImageUrl(value), undefined);
  assert.doesNotThrow(() => images.validateProductImageReference(null));
  assert.throws(() =>
    images.validateProductImageReference("javascript:alert(1)"),
  );
});
test("fotos: WebP optimizado, proporción conservada, miniatura real y metadatos eliminados", async () => {
  const source = await sharp({
    create: { width: 1800, height: 900, channels: 3, background: "#dcc160" },
  })
    .jpeg()
    .withMetadata({ density: 300 })
    .toBuffer();
  const result = await storage.optimizeProductImage(source);
  assert.equal(result.width, 1200);
  assert.equal(result.height, 600);
  const full = await sharp(result.full).metadata(),
    thumb = await sharp(result.thumb).metadata();
  assert.equal(full.format, "webp");
  assert.equal(thumb.format, "webp");
  assert.equal(thumb.width, 144);
  assert.equal(thumb.height, 72);
  assert.equal(full.exif, undefined);
  assert.equal(full.icc, undefined);
  assert.ok(result.thumb.length < 20000);
});
test("fotos: rechaza SVG, archivos falsos, corruptos y demasiados píxeles", async () => {
  for (const bytes of [
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>',
    ),
    Buffer.from("not a photo"),
  ])
    await assert.rejects(
      storage.optimizeProductImage(bytes),
      (e) => e.status === 422,
    );
  const huge = await sharp({
    create: { width: 6000, height: 5000, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await assert.rejects(
    storage.optimizeProductImage(huge),
    (e) => e.status === 422,
  );
});
test("fotos: conserva el icono; sin foto no crea imagen, con foto reserva 40×40 y carga diferida", () => {
  const Identity = loadSource("src/components/ProductIdentity.tsx", {
    "lucide-react": new Proxy(
      {},
      { get: () => (props) => React.createElement("svg", props) },
    ),
  }).default;
  const empty = renderToStaticMarkup(
    React.createElement(Identity, { model: "A50", category: "BATERIA" }),
  );
  assert.match(empty, /<svg/);
  assert.doesNotMatch(empty, /<img|Ver foto/);
  const photo = renderToStaticMarkup(
    React.createElement(Identity, {
      model: "A50",
      category: "BATERIA",
      imageId: id,
    }),
  );
  assert.match(photo, /Tipo de repuesto: Batería/);
  assert.match(photo, /Ver foto de A50/);
  assert.match(photo, /width="40" height="40" loading="lazy" decoding="async"/);
  assert.match(photo, /h-9 w-9/);
});
function uploadFixture({ denied = false, fail = false } = {}) {
  const calls = [];
  const api = loadSource("src/app/api/product-images/upload/route.ts", {
    "@/lib/security/admin": {
      requireAdmin: async () =>
        denied ? new Response(null, { status: 401 }) : null,
      sessionToken: () => "test-session",
    },
    "@/lib/security/limits": { allowRequest: async () => true },
    "@/lib/productImageStorage": {
      imageStorageConfig: () => ({}),
      ProductImageError: storage.ProductImageError,
      storeProductImage: async (...args) => {
        calls.push(args);
        if (fail) throw new Error("Secret provider error");
      },
    },
  });
  return { api, calls };
}
function request(file) {
  const form = new FormData();
  form.append("image", file);
  return new Request("https://test/api/product-images/upload", {
    method: "POST",
    body: form,
  });
}
test("fotos: API exige administrador, valida MIME/tamaño y oculta errores de almacenamiento", async () => {
  const denied = uploadFixture({ denied: true });
  assert.equal(
    (
      await denied.api.POST(
        request(new File(["x"], "a.jpg", { type: "image/jpeg" })),
      )
    ).status,
    401,
  );
  assert.equal(denied.calls.length, 0);
  const f = uploadFixture();
  assert.equal(
    (
      await f.api.POST(
        request(new File(["svg"], "a.svg", { type: "image/svg+xml" })),
      )
    ).status,
    422,
  );
  assert.equal(
    (
      await f.api.POST(
        request(
          new File(
            [new Uint8Array(images.MAX_PRODUCT_IMAGE_BYTES + 1)],
            "a.jpg",
            { type: "image/jpeg" },
          ),
        ),
      )
    ).status,
    413,
  );
  assert.equal(f.calls.length, 0);
  const result = await f.api.POST(
    request(new File(["test-mocked-image"], "a.jpg", { type: "image/jpeg" })),
  );
  assert.equal(result.status, 200);
  assert.ok(images.validProductImageId((await result.json()).imageId));
  const broken = uploadFixture({ fail: true });
  const error = await broken.api.POST(
    request(new File(["x"], "a.jpg", { type: "image/jpeg" })),
  );
  assert.equal(error.status, 503);
  assert.doesNotMatch(await error.text(), /Secret provider/);
});
test("fotos: ruta pública solo sirve assets asociados; foto de oculto exige sesión", async () => {
  let isPublic = true,
    authorized = false,
    reads = 0;
  const api = loadSource("src/app/api/product-images/[id]/[size]/route.ts", {
    "@/lib/mongoose": { __esModule: true, default: async () => {} },
    "@/lib/models/Product": { Product: { exists: async () => isPublic } },
    "@/lib/models/ProductImage": { ProductImage: { exists: async () => true } },
    "@/lib/security/admin": {
      requireAdmin: async () =>
        authorized ? null : new Response(null, { status: 401 }),
    },
    "@/lib/productImageStorage": {
      readProductImage: async () => {
        reads++;
        return {
          Body: { transformToWebStream: () => new Blob(["webp"]).stream() },
        };
      },
    },
  });
  const run = (size = "thumb", imageId = id) =>
    api.GET(new Request("https://test/image"), {
      params: Promise.resolve({ id: imageId, size }),
    });
  assert.equal((await run("../secret")).status, 404);
  assert.equal(reads, 0);
  let response = await run();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "image/webp");
  isPublic = false;
  assert.equal((await run()).status, 404);
  assert.equal(reads, 1);
  authorized = true;
  response = await run();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("fotos: middleware permite ver miniaturas públicas pero protege las subidas", async () => {
  const { NextRequest } = require("next/server");
  const api = loadSource("src/middleware.ts", {
    "@/lib/security/session": {
      validSession: async () => false,
      sameOrigin: () => true,
      SESSION_COOKIE: "test",
    },
  });
  assert.equal(
    (
      await api.middleware(
        new NextRequest(`https://test/api/product-images/${id}/thumb`),
      )
    ).status,
    200,
  );
  assert.equal(
    (
      await api.middleware(
        new NextRequest("https://test/api/product-images/upload"),
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await api.middleware(
        new NextRequest(`https://test/api/product-images/${id}/thumb`, {
          method: "POST",
        }),
      )
    ).status,
    401,
  );
});
