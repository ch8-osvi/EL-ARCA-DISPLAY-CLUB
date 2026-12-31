import { chromium } from "playwright";
import { initial, shiftTicks, key } from "../src/app/elarcagame/engine.ts";
import { enter } from "./tycoon-entry.mjs";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
try {
  await Promise.all(
    [320, 390, 1280].map(async (width) => {
      const s = initial(false);
      s.skill = 0;
      s.money = 1600;
      s.sales = 40;
      s.clock = 3 * shiftTicks;
      s.delay = 4000;
      s.owned = [1, 7, 8, 10];
      s.orders = [
        { ...s.orders[0], items: [3], part: 0, time: 3000, limit: 3000 },
      ];
      for (const k of ["shipment", "delivery", "outage", "visits", "prep"])
        delete s[k];
      const p = await browser.newPage({
        viewport: {
          width,
          height: width === 320 ? 568 : width === 390 ? 844 : 850,
        },
        hasTouch: width !== 1280,
        reducedMotion: width === 320 ? "reduce" : "no-preference",
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      p.on("response", (r) => {
        if (r.status() >= 400 || r.url().includes("/api/"))
          errors.push(r.url());
      });
      p.setDefaultTimeout(18000);
      await p.addInitScript(
        ({ s, key }) => {
          if (!localStorage.getItem(key))
            localStorage.setItem(key, JSON.stringify(s));
        },
        { s, key },
      );
      const read = () =>
        p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
      const use = async (el) => {
        await el.waitFor();
        if (width === 1280) {
          await el.focus();
          await el.press("Enter");
        } else await el.tap();
      };
      const hit = (name) =>
        use(p.getByRole("button", { name, exact: typeof name === "string" }));
      const back = () => hit("Volver al juego");
      const shot = async (name) => {
        await p.waitForTimeout(400);
        assert(
          await p.evaluate(() =>
            [
              ...document.querySelectorAll("[role=dialog],.welcome,.cabinet"),
            ].every((n) => n.scrollWidth <= n.clientWidth + 1),
          ),
          name,
        );
        await p.screenshot({
          path: os.tmpdir() + "/casa-" + name + "-" + width + ".png",
        });
      };
      try {
        await p.goto(process.env.GAME_ORIGIN + "/elarcagame");
        await p.getByRole("button", { name: "Continuar" }).waitFor();
        await shot("inicio");
        assert.equal(
          await p.locator(".crest img").evaluate((el) => el.naturalWidth),
          840,
        );
        await hit("Cómo jugar");
        await hit("Volver");
        await hit("Nueva partida");
        await hit("Conservar mi partida");
        assert.deepEqual(await read(), s);
        await hit("Preparar la mañana");
        await hit("Taller y CNC");
        await back();
        await p.locator(".room.stage1").waitFor();
        await shot("galeria");
        await hit("Mejoras");
        await use(p.locator(".tour summary"));
        await p.locator(".tour select").selectOption("9");
        await p.locator(".mini.stage2").waitFor();
        await shot("previa");
        assert.deepEqual((await read()).owned, s.owned);
        await use(
          p
            .locator(".line")
            .filter({ hasText: "Jardín interior" })
            .getByRole("button"),
        );
        await back();
        await p.locator(".room.stage2").waitFor();
        await shot("salon");
        await hit("Almacén");
        await use(p.locator(".lots summary"));
        await shot("lotes");
        await hit("Pedir 5 · 45 monedas");
        await p.getByText(/Pagado/).waitFor();
        await p.reload();
        await enter(p);
        assert.equal((await read()).money, 1435);
        await hit("Reparación");
        await hit("Entregar pedido 1");
        await hit("Redmi 9A");
        await hit("Montar cristal");
        await hit("Fijar esquinas");
        await p.getByRole("button", { name: "Entregar y cobrar" }).waitFor();
        await hit(/Dejar listo/);
        await p.locator(".returning").waitFor();
        await p.reload();
        await enter(p);
        await p.locator(".shipment").waitFor({ timeout: 30000 });
        await shot("recibir");
        await hit(/Recoger y colocar en stock/);
        await p
          .locator(".bubble .ticket")
          .getByText("113", { exact: true })
          .or(p.locator(".ticket").filter({ hasText: "113" }))
          .first()
          .waitFor();
        await hit("Entregar pedido 1");
        await p.locator("header").getByText("1,548", { exact: true }).waitFor();
        await p.reload();
        await enter(p);
        await p.locator(".room.stage2").waitFor();
        const state = await read();
        assert.equal(state.money, 1548);
        assert.equal(state.sales, 41);
        assert.equal(state.prep, 2);
        assert.equal(state.delivery, null);
        assert.equal(state.stock[0], 10);
        assert.equal(state.parts[0], 0);
        await p.reload();
        await hit("Nueva partida");
        await hit("Borrar y empezar de nuevo");
        await p.locator("header").getByText("100", { exact: true }).waitFor();
        assert.equal((await read()).lesson, 1);
        assert.deepEqual(errors, []);
        console.log(
          width,
          "2.3, inicio, preparación, mejoras, recepción, cita y recarga",
          state.money,
        );
      } catch (e) {
        console.log(width, errors, await p.locator("body").innerText());
        throw e;
      }
    }),
  );
} finally {
  await browser.close();
}
