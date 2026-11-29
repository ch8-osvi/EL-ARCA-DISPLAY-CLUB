import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import { ensureAuth } from "./auth";

const auth = path.resolve("test-results/scroll-auth.json");
// IntersectionObserver can report 0.999999 for fully visible transformed buttons.
const fullyVisible = { ratio: 0.999 };
test.use({ storageState: auth });
test.beforeAll(async ({ playwright }) => {
  await ensureAuth(playwright, auth);
});

async function openEditor(page: Page) {
  await page.goto("/admin/pos/inventario");
  const trigger = page
    .locator('[data-inventory-product="qa-ui-product"]')
    .getByTitle("Editar producto", { exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", {
    name: "Editar producto",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  return { dialog, trigger };
}

async function expectInsideViewport(dialog: Locator, page: Page) {
  await expect
    .poll(() =>
      dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.top >= 15 && rect.bottom <= innerHeight - 15;
      }),
    )
    .toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
}

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 844 },
  { width: 768, height: 844 },
  { width: 831, height: 571 },
  { width: 1440, height: 900 },
]) {
  test(`edición: rueda y teclado dentro del recuadro ${viewport.width}x${viewport.height}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(viewport);
    const writes: string[] = [];
    page.on("request", (request) => {
      if (
        /\/api\/(products|stock)/.test(request.url()) &&
        request.method() !== "GET"
      )
        writes.push(request.method() + " " + new URL(request.url()).pathname);
    });
    const { dialog, trigger } = await openEditor(page);
    await expectInsideViewport(dialog, page);
    const backgroundScroll = await page.evaluate(() => scrollY);
    const save = dialog.getByRole("button", {
      name: "Guardar Cambios",
      exact: true,
    });
    const close = dialog.getByRole("button", {
      name: "Cerrar edición de producto",
      exact: true,
    });

    // Only real wheel/keyboard input reaches the bottom; no programmatic scroll.
    await close.focus();
    await expect(
      dialog.getByRole("heading", { name: "Editar producto" }),
    ).toBeInViewport(fullyVisible);
    if (viewport.width === 831) {
      await testInfo.attach("edicion-inicio", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    }
    await dialog.getByLabel("Marca", { exact: true }).hover();
    await page.mouse.wheel(0, 1600);
    await expect(save).toBeInViewport(fullyVisible);
    if (viewport.height <= 571)
      expect(
        await dialog.evaluate((element) => element.scrollTop),
      ).toBeGreaterThan(0);
    expect(await page.evaluate(() => scrollY)).toBe(backgroundScroll);
    await save.hover();
    await page.mouse.wheel(0, -1600);
    await expect
      .poll(() => dialog.evaluate((element) => element.scrollTop))
      .toBe(0);
    await expect(close).toBeInViewport(fullyVisible);

    await close.focus();
    for (let index = 0; index < 20; index++) {
      await page.keyboard.press("Tab");
      expect(
        await dialog.evaluate((element) =>
          element.contains(document.activeElement),
        ),
      ).toBe(true);
      if (await save.evaluate((element) => element === document.activeElement))
        break;
    }
    await expect(save).toBeFocused();
    await expect(save).toBeInViewport(fullyVisible);
    await expect(
      dialog.getByLabel("Precio ($ USD)", { exact: true }),
    ).toHaveValue("12");
    await expect(
      dialog.getByLabel("Stock (Uds.)", { exact: true }),
    ).toHaveValue("3");
    if (viewport.width === 831) {
      await testInfo.attach("edicion-botones-accesibles", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(writes).toEqual([]);
  });
}

test("edición: se adapta al reducir la altura con el formulario abierto", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { dialog } = await openEditor(page);
  await page.setViewportSize({ width: 390, height: 420 });
  await expectInsideViewport(dialog, page);
  await dialog.getByLabel("Producto / modelo", { exact: true }).focus();
  await expect(
    dialog.getByLabel("Producto / modelo", { exact: true }),
  ).toBeInViewport(fullyVisible);
  await dialog.getByLabel("Stock (Uds.)", { exact: true }).press("Tab");
  await expect(
    dialog.getByRole("button", { name: "Cancelar", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  const save = dialog.getByRole("button", {
    name: "Guardar Cambios",
    exact: true,
  });
  await expect(save).toBeFocused();
  await expect(save).toBeInViewport(fullyVisible);
  await testInfo.attach("edicion-altura-reducida", {
    body: await page.screenshot(),
    contentType: "image/png",
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
