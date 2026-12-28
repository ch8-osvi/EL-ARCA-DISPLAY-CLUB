import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { readFile } from "node:fs/promises";
import * as XLSX from "xlsx";
import { ensureAuth } from "./auth";

const auth = path.resolve("test-results/workflows-auth.json");
test.use({ storageState: auth, viewport: { width: 390, height: 844 } });
test.beforeAll(async ({ playwright }) => ensureAuth(playwright, auth));

test("Excel por categorías: descargar y reimportar conserva ID, precio y stock", async ({
  page,
  request,
}) => {
  const prefix = "QA XLSX " + Date.now();
  const categories = [
    ["Pantallas", "DISPLAY"],
    ["Baterías", "BATERIA"],
    ["Repuestos", "REPUESTO"],
    ["Accesorios y herramientas", "ACCESORIO"],
  ];
  const makeBook = (invalid: boolean) => {
    const book = XLSX.utils.book_new();
    categories.forEach(([label], i) => {
      XLSX.utils.book_append_sheet(
        book,
        XLSX.utils.aoa_to_sheet([
          ["MARCA", "MODELO", "CALIDAD", "PRECIO USD", "UNIDADES"],
          [
            "QA",
            prefix + " " + i,
            "ORIGINAL",
            invalid && i === 3 ? "inválido" : 8 + i,
            2 + i,
          ],
        ]),
        label,
      );
    });
    return XLSX.write(book, { type: "buffer", bookType: "xlsx" });
  };
  const upload = async (buffer: Buffer) => {
    await page.locator('input[type="file"]').setInputFiles({
      name: "categorias.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer,
    });
  };
  const inventory = async () => {
    const response = await request.get("/api/stock");
    expect(response.ok()).toBe(true);
    const { products } = await response.json();
    return products
      .filter((p: { modelo: string }) => p.modelo.startsWith(prefix))
      .map(
        ({
          id,
          modelo,
          categoria,
          precio,
          stock,
        }: {
          id: string;
          modelo: string;
          categoria: string;
          precio: number;
          stock: number;
        }) => ({ id, modelo, categoria, precio, stock }),
      )
      .sort((a: { modelo: string }, b: { modelo: string }) =>
        a.modelo.localeCompare(b.modelo),
      );
  };
  await page.goto("/admin");
  const open = page.getByRole("button", { name: "Cargar Excel" });
  await open.click();
  await upload(makeBook(true));
  await expect(page.getByRole("dialog")).toContainText(
    /Accesorios y herramientas.*Fila 2: precio inválido/,
  );
  expect(await inventory()).toHaveLength(0);
  await upload(makeBook(false));
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const before = await inventory();
  expect(before).toHaveLength(4);
  const downloaded = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar Excel" }).click();
  const download = await downloaded;
  const bytes = await readFile((await download.path())!);
  const book = XLSX.read(bytes, { type: "buffer" });
  expect(book.SheetNames).toEqual(categories.map(([label]) => label));
  for (const [i, [label, category]] of categories.entries()) {
    const rows = XLSX.utils
      .sheet_to_json<unknown[]>(book.Sheets[label], { header: 1 })
      .slice(1)
      .filter((row) => row[8]);
    expect(rows.every((row) => row[7] === category)).toBe(true);
    expect(rows.find((row) => row[8] === before[i].id)).toEqual(
      expect.arrayContaining([prefix + " " + i, category]),
    );
    expect(before[i]).toMatchObject({
      modelo: prefix + " " + i,
      categoria: category,
      precio: 8 + i,
      stock: 2 + i,
    });
  }
  await open.click();
  await upload(bytes);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await inventory()).toEqual(before);
});

test("Excel rechaza toda la hoja con un precio inválido y acepta el archivo corregido", async ({
  page,
  request,
}) => {
  const model = "QA IMPORTACIÓN " + Date.now();
  const upload = async (price: string, priceHeader = "PRECIO USD") => {
    const book = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([
      ["MARCA", "MODELO", "CALIDAD", priceHeader, "UNIDADES", "PRECIO CUP"],
      ["QA", model + " A", "ORIGINAL", 12, 1, 10800],
      ["OTRA MARCA", model + " B", "ORIGINAL", price, 2, 1111050],
    ]);
    XLSX.utils.book_append_sheet(book, sheet, "DISPLAYS");
    await page.locator('input[type="file"]').setInputFiles({
      name: "catalogo.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: XLSX.write(book, { type: "buffer", bookType: "xlsx" }),
    });
  };
  const imported = async () => {
    const response = await request.get("/api/stock");
    expect(response.ok()).toBe(true);
    const { products } = await response.json();
    return products.filter((p: { modelo: string }) =>
      p.modelo.startsWith(model),
    );
  };
  await page.goto("/admin");
  await page.getByRole("button", { name: "Cargar Excel" }).click();
  await upload("12", "NOTAS");
  await expect(
    page.getByRole("dialog").getByText(/requiere una columna de precio en USD/),
  ).toBeVisible();
  expect(await imported()).toHaveLength(0);
  await upload("1.23.4,50");
  await expect(
    page.getByRole("dialog").getByText(/Fila 3: precio inválido/),
  ).toBeVisible();
  expect(await imported()).toHaveLength(0);
  await upload("1.234,50");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(await imported()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ modelo: model + " A", precio: 12, stock: 1 }),
      expect.objectContaining({
        modelo: model + " B",
        precio: 1234.5,
        stock: 2,
      }),
    ]),
  );
});

test("duplicados: el error no desaparece y se puede descartar sin alterar stock", async ({
  page,
  request,
}) => {
  const before = await (await request.get("/api/stock")).json();
  await page.goto("/admin/duplicados");
  const ignore = page.getByRole("button", {
    name: "Ignorar sugerencia",
    exact: true,
  });
  await expect(ignore).toBeVisible();
  await page.clock.install();
  await page.route(
    "**/api/duplicados/ignored",
    (route) =>
      route.fulfill({
        status: 400,
        json: { success: false, error: "Error QA conservado" },
      }),
    { times: 1 },
  );
  await ignore.click();
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "Error QA conservado" });
  await expect(alert).toBeVisible();
  await page.clock.fastForward(6000);
  await expect(alert).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Cerrar aviso", exact: true }).click();
  await expect(alert).toHaveCount(0);
  const after = await (await request.get("/api/stock")).json();
  expect(
    after.products.map((p: { id: string; stock: number }) => [p.id, p.stock]),
  ).toEqual(
    before.products.map((p: { id: string; stock: number }) => [p.id, p.stock]),
  );
});

test("duplicados: respuesta perdida al ignorar se comprueba antes de continuar", async ({
  page,
  request,
}) => {
  await page.goto("/admin/duplicados");
  const ignore = page.getByRole("button", {
    name: "Ignorar sugerencia",
    exact: true,
  });
  await expect(ignore).toBeVisible();
  let posts = 0;
  await page.route(
    "**/api/duplicados/ignored",
    async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      posts++;
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await ignore.click();
  await expect(
    page.getByText("Hay una sugerencia pendiente de comprobar.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(ignore).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Revisar y Unir", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Reintentar carga", exact: true })
    .click();
  await expect(ignore).toHaveCount(0);
  await page.getByRole("button", { name: /Sugerencias Ignoradas/ }).click();
  await page
    .getByRole("button", { name: "Restaurar a Automáticas", exact: true })
    .click();
  await expect(
    page.getByText("Sugerencia restaurada a Automáticas", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(ignore).toBeVisible();
  expect(
    (await (await request.get("/api/duplicados/ignored")).json()).ignoredIds,
  ).toHaveLength(0);
  expect(posts).toBe(1);
});

test("ocultos: un fallo conserva el aviso y exige verificar la lista", async ({
  page,
}) => {
  await page.goto("/admin/ocultos");
  const restore = page.getByRole("button", {
    name: "Reactivar en Catálogo",
    exact: true,
  });
  await expect(restore).toBeVisible();
  await page.clock.install();
  await page.route(
    "**/api/products",
    (route) =>
      route.fulfill({
        status: 503,
        json: {
          success: false,
          outcome: "unknown",
          error: "Recuperación QA pendiente",
        },
      }),
    { times: 1 },
  );
  await restore.click();
  await expect(
    page.getByText("Recuperación QA pendiente", { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(6000);
  await expect(
    page.getByText("Recuperación QA pendiente", { exact: true }),
  ).toBeVisible();
  await expect(restore).toBeDisabled();
  await page
    .getByRole("button", { name: "Reintentar carga", exact: true })
    .click();
  await expect(restore).toBeEnabled();
  await expect(
    page.getByText("Recuperación QA pendiente", { exact: true }),
  ).toHaveCount(0);
});

test("ocultos: respuesta perdida recupera la visibilidad sin sumar existencias", async ({
  page,
  request,
}) => {
  const before = (await (await request.get("/api/stock")).json()).products.find(
    (p: { id: string }) => p.id === "qa-ui-hidden",
  );
  try {
    await page.goto("/admin/ocultos");
    const restore = page.getByRole("button", {
      name: "Reactivar en Catálogo",
      exact: true,
    });
    await expect(restore).toBeVisible();
    await page.route(
      "**/api/products",
      async (route) => {
        expect((await route.fetch()).ok()).toBe(true);
        await route.abort("failed");
      },
      { times: 1 },
    );
    await restore.click();
    await expect(
      page.getByText("Hay una recuperación pendiente de comprobar.", {
        exact: false,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Reintentar carga", exact: true })
      .click();
    await expect(restore).toHaveCount(0);
    const after = (
      await (await request.get("/api/stock")).json()
    ).products.find((p: { id: string }) => p.id === before.id);
    expect(after.stock).toBe(before.stock);
    expect(after.isHidden).toBe(false);
    expect(
      (await (await request.get("/api/products")).json()).products.some(
        (p: { id: string }) => p.id === before.id,
      ),
    ).toBe(true);
  } finally {
    expect(
      (
        await request.post("/api/products", {
          headers: { origin: "http://localhost:3102" },
          data: { action: "delete", id: before.id },
        })
      ).ok(),
    ).toBe(true);
  }
});

test("fusión: validación conserva el formulario y su error hasta corregirlo", async ({
  page,
}) => {
  await page.goto("/admin/duplicados");
  await page
    .getByRole("button", { name: "Revisar y Unir", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Fusión y Unificación de Repuestos",
    exact: true,
  });
  await page.clock.install();
  await dialog.getByLabel("Precio final de la fusión").fill("-1");
  await dialog
    .getByRole("button", { name: "Confirmar y Fusionar", exact: true })
    .click();
  await expect(
    dialog.getByText("Ingresa un precio válido", { exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(6000);
  await expect(
    dialog.getByText("Ingresa un precio válido", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
});

test("fusión: una respuesta perdida no permite repetir la operación sin actualizar", async ({
  page,
  request,
}) => {
  const before = (await (await request.get("/api/stock")).json()).products;
  const initial = before.filter((p: { id: string }) =>
    ["qa-ui-duplicate-a", "qa-ui-duplicate-b"].includes(p.id),
  );
  await page.goto("/admin/duplicados");
  await page
    .getByRole("button", { name: "Revisar y Unir", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  let posts = 0;
  await page.route(
    "**/api/products/merge",
    async (route) => {
      posts++;
      expect((await route.fetch()).ok()).toBe(true);
      await route.abort("failed");
    },
    { times: 1 },
  );
  await dialog
    .getByRole("button", { name: "Confirmar y Fusionar", exact: true })
    .click();
  await expect(
    dialog.getByText("No pudimos confirmar la fusión.", { exact: false }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Confirmar y Fusionar", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await page
    .getByRole("button", { name: "Reintentar carga", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Revisar y Unir", exact: true }),
  ).toHaveCount(0);
  const after = (await (await request.get("/api/stock")).json()).products;
  const merged = after.filter((p: { id: string }) =>
    ["qa-ui-duplicate-a", "qa-ui-duplicate-b"].includes(p.id),
  );
  expect(merged).toHaveLength(1);
  expect(merged[0].stock).toBe(
    initial.reduce((n: number, p: { stock: number }) => n + p.stock, 0),
  );
  expect(
    after.reduce((n: number, p: { stock: number }) => n + p.stock, 0),
  ).toBe(before.reduce((n: number, p: { stock: number }) => n + p.stock, 0));
  expect(posts).toBe(1);
});

test("etiquetas consolidadas: texto rápido con teclado y líneas manuales persistentes sin alterar stock", async ({
  page,
  request,
}) => {
  const before = await (await request.get("/api/stock")).json();
  await page.goto("/admin/etiquetas");
  await page.getByRole("button", { name: /Stickers para Bolsitas/ }).click();
  const search = page.getByLabel(
    "Buscar modelo o escribir texto para el sticker",
    { exact: true },
  );
  await search.fill("LOTE RÁPIDO QA");
  await search.press("Tab");
  const quick = page.getByRole("button", {
    name: "Usar «LOTE RÁPIDO QA» como texto del sticker",
    exact: true,
  });
  await expect(quick).toBeFocused();
  await quick.press("Enter");
  await page
    .getByLabel("Cantidad de stickers a añadir", { exact: true })
    .fill("2");
  await page
    .getByLabel("Cantidad de stickers a añadir", { exact: true })
    .press("Enter");
  await expect(
    page.getByText("LOTE RÁPIDO QA", { exact: true }).first(),
  ).toBeVisible();
  const multiline = "CAJA QA\nLÍNEA DOS";
  await page
    .getByLabel("Texto de la etiqueta", { exact: true })
    .fill(multiline);
  await page
    .getByRole("button", { name: "Añadir etiqueta manual", exact: true })
    .click();
  const printed = page
    .locator(".single-sticker-label span")
    .filter({ hasText: "CAJA QA" })
    .first();
  await expect(printed).toHaveJSProperty("textContent", multiline);
  await expect(printed).toHaveCSS("white-space", "pre-wrap");
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.reload();
  await page.getByRole("button", { name: /Stickers para Bolsitas/ }).click();
  await expect(printed).toHaveJSProperty("textContent", multiline);
  const after = await (await request.get("/api/stock")).json();
  expect(
    after.products.map((p: { id: string; stock: number }) => [p.id, p.stock]),
  ).toEqual(
    before.products.map((p: { id: string; stock: number }) => [p.id, p.stock]),
  );
});

test("Tasas: intervalos visibles, pausa y bloqueo de referencias con advertencia", async ({
  page,
}) => {
  let active = 0,
    reference = 0;
  await page.clock.install();
  await page.route("**/api/exchange-rate", async (route) => {
    active++;
    await route.fulfill({ json: { success: true, rate: 800 } });
  });
  await page.route("**/api/eltoque", async (route) => {
    reference++;
    await route.fulfill({
      json: {
        success: true,
        rate: 825,
        warning: "Sin verificar",
        updatedAt: new Date().toISOString(),
      },
    });
  });
  await page.goto("/admin");
  await expect(
    page.getByRole("button", { name: /Ajustar a 825 CUP/ }),
  ).toBeDisabled();
  const initial = [active, reference];
  await page.clock.fastForward(301000);
  await expect
    .poll(() => [active, reference])
    .toEqual([initial[0] + 1, initial[1]]);
  await page.clock.fastForward(301000);
  await expect
    .poll(() => [active, reference])
    .toEqual([initial[0] + 2, initial[1] + 1]);
  const visible = async (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await visible(true);
  await page.clock.fastForward(601000);
  await visible(false);
  await expect
    .poll(() => [active, reference])
    .toEqual([initial[0] + 3, initial[1] + 2]);
});
