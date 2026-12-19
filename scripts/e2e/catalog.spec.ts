import { expect, test } from "@playwright/test";

test("catálogo público: búsqueda, respaldo sin conexión y recuperación", async ({
  page,
}) => {
  await page.goto("/");
  const search = page.getByRole("textbox", {
    name: "Buscar repuesto, modelo o marca",
  });
  const status = page.getByRole("status").filter({ hasText: "Mostrando" });
  await expect(status).toHaveText(/Mostrando 3 de 3 modelos/);
  await search.fill("MODELO DE PRUEBA");
  await expect(status).toHaveText(/Mostrando 1 de 3 modelos/);
  await search.fill("ZZ999999999");
  await expect(
    page.getByRole("heading", { name: "No se encontraron repuestos" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restablecer Búsqueda" }).click();
  await expect(status).toHaveText(/Mostrando 3 de 3 modelos/);
  await page.route("**/api/products", (route) =>
    route.abort("internetdisconnected"),
  );
  await page.reload();
  const warning = page
    .getByRole("alert")
    .filter({ hasText: "No pudimos verificar el catálogo" });
  await expect(warning).toBeVisible();
  await expect(status).toHaveText(/Mostrando 3 de 3 modelos/);
  await page.unroute("**/api/products");
  await warning.getByRole("button", { name: "Reintentar" }).click();
  await expect(warning).toHaveCount(0);
  await expect(status).toHaveText(/Mostrando 3 de 3 modelos/);
});
