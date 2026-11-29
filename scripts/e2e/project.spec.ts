import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { ensureAuth } from "./auth";

const auth = path.resolve("test-results/qa-auth.json");
test.use({ storageState: auth });
test.beforeAll(async ({ playwright }) => {
  await ensureAuth(playwright, auth);
});

const screens = [
  ["/", "Encuentra el repuesto para tu celular en EL ARCA"],
  ["/admin", "Gestión del catálogo"],
  ["/admin/acceso", "Acceso al panel de EL ARCA"],
  ["/admin/pos", "Orden Actual"],
  ["/admin/pos/inventario", "Control de Inventario & Stock"],
  ["/admin/pos/historial", "Ventas y caja"],
  ["/admin/duplicados", "Limpieza y Fusión de Duplicados"],
  ["/admin/ocultos", "Productos Ocultos y Apartados"],
  ["/admin/etiquetas", "Etiquetador de Cajas"],
  ["/admin/ia", "Asistente Inteligente"],
  ["/admin/whatsapp", "IA WhatsApp El Arca"],
  ["/admin/whatsapp/chat", "Conversaciones"],
  ["/admin/whatsapp/campanas", "Campañas"],
  ["/admin/seguimiento", "Seguimiento de competidores"],
] as const;
for (const width of [320, 390, 768, 1440]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });
    for (const [route, title] of screens)
      test(`pantalla ${route}`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(route);
        await expect(
          page.getByText(title, { exact: true }).first(),
        ).toBeVisible();
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
        expect(errors).toEqual([]);
        if (
          (width === 390 && route === "/admin/pos/inventario") ||
          (width === 320 && route === "/admin/etiquetas")
        ) {
          if (route.endsWith("inventario"))
            await expect(
              page.getByRole("heading", {
                name: "MODELO DE PRUEBA",
                exact: true,
              }),
            ).toBeVisible();
          if (route.endsWith("etiquetas")) {
            await expect(page.locator(".animate-pulse")).toHaveCount(0);
            // The hidden fourth fixture belongs only in inventory, not the label catalogue.
            await expect(
              page.getByRole("button", { name: /Todos los productos/ }),
            ).toContainText("(3)");
          }
          fs.mkdirSync("docs/qa-2026-11-22", { recursive: true });
          await page.screenshot({
            path: `docs/qa-2026-11-22/${route.endsWith("inventario") ? "inventario" : "etiquetas"}-${width}.png`,
            fullPage: true,
          });
        }
      });
  });
}

for (const width of [320, 390, 768, 1440]) {
  test(`inventario ${width}px: foco contenido, etiquetas accesibles y conservación de datos al cancelar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/admin/pos/inventario");
    await page
      .getByRole("button", { name: "Agregar Producto", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Agregar producto",
      exact: true,
    });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Marca", { exact: true }).fill("QA");
    await dialog
      .getByLabel("Producto / modelo", { exact: true })
      .fill("NO GUARDAR");
    await dialog
      .getByRole("button", { name: "Guardar producto", exact: true })
      .press("Tab");
    expect(
      await page.evaluate(() => !!document.activeElement?.closest("dialog")),
    ).toBe(true);
    if (width <= 390) {
      await page.setViewportSize({ width, height: 420 });
      const save = dialog.getByRole("button", {
        name: "Guardar producto",
        exact: true,
      });
      await save.focus();
      await save.scrollIntoViewIfNeeded();
      const bounds = await save.boundingBox();
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(420);
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "NO GUARDAR", exact: true }),
    ).toHaveCount(0);
  });
}

test("inventario: mermas bloqueadas no bloquean el stock; un fallo se muestra sin inventar cero", async ({
  page,
}) => {
  await page.route("**/api/stock?type=merma", (route) =>
    route.fulfill({ status: 503, json: { success: false } }),
  );
  await page.goto("/admin/pos/inventario");
  await expect(
    page.getByRole("heading", { name: "MODELO DE PRUEBA", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("No se pudieron verificar las mermas.", { exact: false }),
  ).toBeVisible();
});

test("inventario: una lectura de mermas todavía pendiente permite usar stock válido", async ({
  page,
}) => {
  let release: (() => void) | undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/stock?type=merma", async (route) => {
    await held;
    await route.fulfill({ json: { success: true, mermas: [] } });
  });
  await page.goto("/admin/pos/inventario");
  await expect(
    page.getByRole("heading", { name: "MODELO DE PRUEBA", exact: true }),
  ).toBeVisible({ timeout: 10000 });
  await expect(
    page.getByRole("button", { name: "Agregar Producto", exact: true }),
  ).toBeEnabled();
  release?.();
});

test("alta: respuesta perdida, recarga y recuperación producen una sola entrada", async ({
  page,
  request,
}) => {
  const model = "ALTA RECUPERABLE QA " + Date.now();
  await page.goto("/admin/pos/inventario");
  await page
    .getByRole("button", { name: "Agregar Producto", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Agregar producto",
    exact: true,
  });
  await dialog.getByLabel("Marca", { exact: true }).fill("QA");
  await dialog.getByLabel("Producto / modelo", { exact: true }).fill(model);
  await dialog.getByLabel("Precio ($ USD)", { exact: true }).fill("10");
  await dialog.getByLabel("Stock Inicial", { exact: true }).fill("3");
  await page.route(
    "**/api/products",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await dialog
    .getByRole("button", { name: "Guardar producto", exact: true })
    .click();
  await expect(
    dialog.getByText("Error de conexión al guardar producto"),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Comprobar resultado", exact: true })
    .click();
  await expect(
    page.getByText("Operación registrada y recuperada. No se repitió."),
  ).toBeVisible();
  const data = await (await request.get("/api/stock")).json();
  const rows = data.products.filter(
    (p: { modelo: string }) => p.modelo === model,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].stock).toBe(3);
});

test("venta: respuesta perdida se recupera después de recargar sin otro descuento", async ({
  page,
  request,
}) => {
  const before = await (await request.get("/api/stock")).json();
  const stock = before.products.find(
    (p: { id: string }) => p.id === "qa-ui-product",
  ).stock;
  await page.goto("/admin/pos");
  await page
    .getByLabel("Buscar productos para la venta")
    .fill("MODELO DE PRUEBA");
  await page
    .getByRole("button", { name: "Vender", exact: true })
    .first()
    .click();
  await page.route(
    "**/api/sales",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await page
    .getByRole("button", { name: "Registrar sin imprimir", exact: true })
    .click();
  await expect(
    page.getByText("Resultado pendiente de confirmar", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Comprobar resultado", exact: true })
    .click();
  await expect(
    page.getByText("Operación registrada y recuperada. No se repitió."),
  ).toBeVisible();
  const after = await (await request.get("/api/stock")).json();
  expect(
    after.products.find((p: { id: string }) => p.id === "qa-ui-product").stock,
  ).toBe(stock - 1);
});

test("etiqueta manual: sobrevive a una recarga y no crea productos", async ({
  page,
  request,
}) => {
  const before = await (await request.get("/api/stock")).json();
  await page.goto("/admin/etiquetas");
  await page.getByRole("button", { name: /Stickers para Bolsitas/ }).click();
  await page.getByLabel("Texto de la etiqueta").fill("LOTE MANUAL QA");
  await page
    .getByRole("button", { name: "Añadir etiqueta manual", exact: true })
    .click();
  await expect(page.getByText("LOTE MANUAL QA").first()).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Stickers para Bolsitas/ }).click();
  await expect(page.getByText("LOTE MANUAL QA").first()).toBeVisible();
  const after = await (await request.get("/api/stock")).json();
  expect(after.products.length).toBe(before.products.length);
});

test("entrada de stock: recuperar tras una recarga añade las unidades una vez", async ({
  page,
  request,
}) => {
  const product = (
    await (await request.get("/api/stock")).json()
  ).products.find((p: { id: string }) => p.id === "qa-ui-product");
  await page.goto("/admin/pos/inventario");
  const card = page.locator('[data-inventory-product="qa-ui-product"]');
  await card.getByRole("button", { name: "Stock", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Cantidad a Añadir (+ Unidades)").fill("2");
  await dialog
    .getByLabel("Motivo / Nota de Entrada")
    .fill("Entrada QA recuperable");
  await page.route(
    "**/api/stock",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const result = await route.fetch();
      expect(result.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await dialog
    .getByRole("button", { name: "Confirmar Entrada", exact: true })
    .click();
  await expect(
    page.getByText("Resultado pendiente de confirmar", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Comprobar resultado", exact: true })
    .click();
  await expect(
    page.getByText("Operación registrada y recuperada. No se repitió."),
  ).toBeVisible();
  const after = (await (await request.get("/api/stock")).json()).products.find(
    (p: { id: string }) => p.id === "qa-ui-product",
  );
  expect(after.stock).toBe(product.stock + 2);
});

test("devolución: recuperar tras una recarga devuelve stock y dinero una vez", async ({
  page,
  request,
}) => {
  const product = (
    await (await request.get("/api/stock")).json()
  ).products.find((p: { id: string }) => p.id === "qa-ui-product");
  const created = await request.post("/api/sales", {
    headers: { origin: "http://localhost:3102" },
    data: {
      action: "create",
      requestId: crypto.randomUUID(),
      items: [{ productId: product.id, qty: 1, precioUSD: product.precio }],
      currency: "USD",
      exchangeRate: 900,
      paid: true,
      clientName: "Devolución QA recuperable",
    },
  });
  expect(created.ok()).toBe(true);
  const { sale } = await created.json();
  await page.goto("/admin/pos/historial");
  await page
    .getByLabel("Buscar en todo el historial")
    .fill("Devolución QA recuperable");
  const row = page.getByRole("article", {
    name: `Orden ${sale.orderNumber}`,
    exact: true,
  });
  await row
    .getByRole("button", {
      name: `Abrir información y acciones de orden ${sale.orderNumber}`,
    })
    .click();
  await row
    .getByRole("button", { name: "Registrar devolución", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", {
      name: `Añadir una unidad a devolver de ${product.modelo}`,
    })
    .click();
  await dialog
    .getByLabel("Motivo de la Devolución / Reembolso", { exact: false })
    .fill("Prueba aislada de respuesta perdida");
  await dialog.getByRole("button", { name: "Sin Ticket", exact: true }).click();
  await page.route(
    "**/api/sales",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const result = await route.fetch();
      expect(result.ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await dialog
    .getByRole("button", { name: "Confirmar Devolución", exact: true })
    .click();
  await expect(
    page.getByText("Resultado pendiente de confirmar", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Comprobar resultado", exact: true })
    .click();
  await expect(
    page.getByText("Operación registrada y recuperada. No se repitió."),
  ).toBeVisible();
  const after = (await (await request.get("/api/stock")).json()).products.find(
    (p: { id: string }) => p.id === product.id,
  );
  expect(after.stock).toBe(product.stock);
  const orders = await (
    await request.get(
      "/api/sales?search=" + encodeURIComponent("Devolución QA recuperable"),
    )
  ).json();
  const recovered = orders.sales.find(
    (s: { _id: string }) => s._id === sale._id,
  );
  expect(recovered.refunds).toHaveLength(1);
  expect(recovered.totalRefundedUSD).toBe(product.precio);
});

test("acceso directo: iniciar sesión recupera el destino, cerrar sesión revoca el acceso", async ({
  browser,
}) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  await page.goto("http://localhost:3102/admin/pos/inventario");
  await expect(
    page.getByRole("heading", { name: "Acceso al panel de EL ARCA" }),
  ).toBeVisible();
  await page.getByLabel("Contraseña").fill("QA-local-audit-2026");
  await page
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Control de Inventario & Stock" }),
  ).toBeVisible();
  const response = await context.request.delete(
    "http://localhost:3102/api/auth/session",
    { headers: { origin: "http://localhost:3102" } },
  );
  expect(response.ok()).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Acceso al panel de EL ARCA" }),
  ).toBeVisible();
  await context.close();
});

test("contrato HTTP: todos los métodos declarados protegen el acceso y sus cabeceras", async ({
  playwright,
}) => {
  const api = await playwright.request.newContext({
    baseURL: "http://localhost:3102",
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { origin: "http://localhost:3102" },
  });
  const files: string[] = [];
  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (entry.name === "route.ts") files.push(file);
    }
  }
  walk("src/app/api");
  const evidence: { route: string; method: string; status: number }[] = [];
  try {
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8"),
        ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
      const route =
        "/" +
        file
          .replaceAll("\\", "/")
          .replace("src/app/", "")
          .replace("/route.ts", "")
          .replace("[id]", "00000000-0000-4000-8000-000000000000")
          .replace("[size]", "thumb");
      const methods: string[] = [];
      ts.forEachChild(ast, (node) => {
        if (
          ts.isFunctionDeclaration(node) &&
          node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
          node.name &&
          /^(GET|POST|PATCH|DELETE|PUT)$/.test(node.name.text)
        )
          methods.push(node.name.text);
      });
      for (const method of methods) {
        const response = await api.fetch(route, {
          method,
          ...(["POST", "PUT", "PATCH"].includes(method) ? { data: {} } : {}),
        });
        let expected = 401;
        if (
          method === "GET" &&
          [
            "/api/products",
            "/api/exchange-rate",
            "/api/eltoque",
            "/api/whatsapp/contact",
            "/api/whatsapp/webhook",
            "/api/auth/session",
          ].includes(route)
        )
          expected = 200;
        if (route.startsWith("/api/product-images/0000")) expected = 404;
        if (route === "/api/auth/session" && method === "POST") expected = 400;
        if (route === "/api/auth/session" && method === "DELETE")
          expected = 200;
        if (route === "/api/analytics" && method === "POST") expected = 400;
        // The isolated server deliberately has no external elTOQUE token.
        if (route === "/api/eltoque" && method === "GET") {
          expected = 503;
          expect(await response.json()).toMatchObject({
            success: false,
            rate: null,
            stale: true,
          });
        }
        if (route === "/api/whatsapp/webhook" && method === "POST")
          expected = 403;
        expect(response.status(), method + " " + route).toBe(expected);
        expect(response.headers()["x-content-type-options"]).toBe("nosniff");
        expect(response.headers()["cache-control"]).toContain("no-store");
        evidence.push({ route, method, status: response.status() });
      }
    }
    expect((await api.get("/api/products?all=true")).status()).toBe(401);
    fs.writeFileSync(
      "test-results/api-guards.json",
      JSON.stringify(evidence, null, 2),
    );
  } finally {
    await api.dispose();
  }
});
