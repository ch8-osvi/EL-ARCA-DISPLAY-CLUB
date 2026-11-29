import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import path from "node:path";
import { ensureAuth } from "./auth";

const auth = path.resolve("test-results/a11y-auth.json");
test.use({ storageState: auth, viewport: { width: 390, height: 844 } });
test.beforeAll(async ({ playwright }) => {
  await ensureAuth(playwright, auth);
});

for (const route of [
  "/",
  "/admin",
  "/admin/acceso",
  "/admin/pos",
  "/admin/pos/inventario",
  "/admin/pos/historial",
  "/admin/duplicados",
  "/admin/ocultos",
  "/admin/etiquetas",
  "/admin/ia",
  "/admin/whatsapp",
  "/admin/whatsapp/chat",
  "/admin/whatsapp/campanas",
  "/admin/seguimiento",
]) {
  test(`accesibilidad automática ${route}`, async ({ page }, testInfo) => {
    await page.goto(route);
    await expect(page.locator("h1,h2").first()).toBeVisible();
    if (["/", "/admin", "/admin/pos", "/admin/pos/inventario"].includes(route))
      await expect(
        page.getByText("MODELO DE PRUEBA", { exact: true }).first(),
      ).toBeVisible();
    if (route === "/admin/ocultos")
      await expect(
        page.getByText("OCULTO QA", { exact: true }).first(),
      ).toBeVisible();
    if (route === "/admin/duplicados")
      await expect(
        page.getByText("QA MODELO DUPLICADO", { exact: true }).first(),
      ).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    await testInfo.attach("accessibility", {
      body: JSON.stringify(result.violations, null, 2),
      contentType: "application/json",
    });
    expect(
      result.violations.map(({ id, nodes }) => ({
        id,
        nodes: nodes.map(({ target, failureSummary }) => ({
          target,
          failureSummary,
        })),
      })),
    ).toEqual([]);
  });
}

for (const action of ["alta", "entrada", "edición", "eliminación"] as const) {
  test(`accesibilidad del diálogo de ${action}`, async ({ page }, testInfo) => {
    await page.goto("/admin/pos/inventario");
    const card = page.locator('[data-inventory-product="qa-ui-product"]');
    await expect(card).toBeVisible();
    if (action === "alta")
      await page
        .getByRole("button", { name: "Agregar Producto", exact: true })
        .click();
    if (action === "entrada")
      await card.getByRole("button", { name: "Stock", exact: true }).click();
    if (action === "edición")
      await card.getByTitle("Editar producto", { exact: true }).click();
    if (action === "eliminación")
      await card
        .getByTitle("Eliminar permanentemente del sistema", { exact: true })
        .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    await testInfo.attach("accessibility", {
      body: JSON.stringify(result.violations, null, 2),
      contentType: "application/json",
    });
    expect(
      result.violations.map(({ id, nodes }) => ({
        id,
        targets: nodes.map(({ target }) => target),
      })),
    ).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
