import { chromium } from "playwright";
import { initial } from "../../src/app/tycoon/engine.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    viewport: { width: 320, height: 568 },
    hasTouch: true,
  });
  p.setDefaultTimeout(12000);
  const state = initial(false);
  state.sales = 14;
  state.owned = [1, 2, 8];
  const look = {
    alias: "Lía",
    custom: true,
    skin: 4,
    hair: 1,
    color: 2,
    suit: 1,
    extra: 1,
    week: 1,
    baseline: 0,
    paid: false,
    decor: 0,
  };
  await p.goto("http://localhost:3525/tycoon");
  await p.evaluate(
    ({ state, look }) => {
      localStorage.setItem("arca.tycoon.v2", JSON.stringify(state));
      localStorage.setItem(
        "arca.tycoon.profile",
        JSON.stringify({ look, at: Date.now() }),
      );
    },
    { state, look },
  );
  await p.reload();
  const b = (name) => p.getByRole("button", { name, exact: true });
  await b("Mi perfil · Lía").tap();
  await p.getByText(/Semana 1 · Reto/).tap();
  await b("Recibir premio").tap();
  assert(await b("Premio obtenido").isDisabled());
  await p.getByText("Ambiente del local").tap();
  await b("Galería").tap();
  await p.getByText("Copias y dispositivos").tap();
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    b("Exportar partida JSON").tap(),
  ]);
  const { readFile } = await import("node:fs/promises");
  const x = JSON.parse(await readFile(await file.path(), "utf8"));
  assert.equal(x.state.money, 125);
  assert.equal(x.look.decor, 1);
  assert.equal(x.look.paid, true);
  assert.deepEqual(Object.keys(x).sort(), ["at", "look", "schema", "state"]);
  await p.reload();
  await b("Mi perfil · Lía").tap();
  await p.getByText(/Semana 1 · Reto/).tap();
  assert(await b("Premio obtenido").isDisabled());
  await b("Editar personaje").tap();
  await b("Restaurar Noé clásico").tap();
  await b("Guardar personaje").tap();
  await b("Continuar").tap();
  await p.locator(".noe img").first().waitFor();
  assert.equal(await p.locator("#tycoon").getAttribute("data-light"), "1");
  await p
    .locator('img[src="/elarcagame/cristal.svg"]')
    .first()
    .waitFor({ state: "attached" });
  assert(
    await p.evaluate(() =>
      [...document.images]
        .filter((i) => i.src.endsWith("cristal.svg"))
        .every((i) => i.naturalWidth > 0),
    ),
  );
  console.log(
    "Weekly reward once, export, decor, restore classic and Cristal OK",
  );
} finally {
  await browser.close();
}
