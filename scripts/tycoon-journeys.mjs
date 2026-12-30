import { chromium } from "playwright";
import assert from "node:assert/strict";
import os from "node:os";
import { initial } from "../src/app/elarcagame/engine.ts";
const browser = await chromium.launch({
  channel: process.env.TYCOON_BROWSER || "chrome",
});
try {
  for (const width of process.env.TYCOON_WIDTH
    ? [Number(process.env.TYCOON_WIDTH)]
    : [320, 390, 1280]) {
    const page = await browser.newPage({
      viewport: {
        width,
        height: width === 320 ? 568 : width === 390 ? 844 : 850,
      },
      hasTouch: width < 500,
      reducedMotion: width === 390 ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (r.url().includes("/api/")) errors.push(r.url());
    });
    const s = initial(false);
    s.money = 3000;
    s.delay = 1000;
    s.next = 9;
    s.orders.forEach((o, i) => {
      o.id = 6 + i;
      o.items = [i === 0 ? 3 : i === 1 ? 4 : 2];
      o.time = o.limit = 1600;
    });
    await page.addInitScript((save) => {
      if (!localStorage.getItem("arca.tycoon.v2"))
        localStorage.setItem("arca.tycoon.v2", JSON.stringify(save));
      window.speed = 1;
      window.notes = [];
      const start = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.notes.push(this.frequency.value);
        return start.apply(this, args);
      };
      const interval = window.setInterval.bind(window);
      window.setInterval = (fn, ms, ...args) =>
        interval(() => {
          for (let i = 0; i < (ms === 50 ? window.speed : 1); i++) fn(...args);
        }, ms);
    }, s);
    const btn = (name) =>
      page.getByRole("button", { name, exact: typeof name === "string" });
    const use = async (locator) => {
      if (width < 500) await locator.tap();
      else {
        await locator.waitFor();
        await page.waitForFunction(
          (el) => !el.disabled,
          await locator.elementHandle(),
        );
        await locator.focus();
        await locator.press("Enter");
      }
    };
    const hit = async (name) => use(btn(name));
    const shot = async (label) => {
      const modal = page.getByRole("dialog");
      assert(
        await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      await page.screenshot({
        path: os.tmpdir() + "/arca2-" + width + "-" + label + ".png",
      });
    };
    const read = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem("arca.tycoon.v2")));
    const back = () => hit("Volver al juego");
    const buy = async (n) =>
      use(
        page
          .getByRole("dialog")
          .locator(".line")
          .filter({ hasText: n })
          .getByRole("button")
          .first(),
      );
    const wait = (ms) => page.waitForTimeout(ms);
    const engrave = async () => {
      await hit("Izquierda");
      await hit("Arriba");
      await hit("Fijar plantilla");
      await shot("plantilla");
      for (let n = 1; n <= 4; n++)
        await hit(width === 1280 ? "Trazar punto " + n : "Punto " + n);
    };
    try {
      await page.goto(process.env.GAME_ORIGIN + "/elarcagame");
      await btn("Entregar pedido 6").waitFor();
      await hit("Pausa");
      await hit("Practicar CNC");
      await engrave();
      await shot("grabado");
      await hit("Terminar práctica");
      assert.equal((await read()).money, 3000);
      assert.equal((await read()).sales, 0);
      await back();
      assert(
        await btn("Agenda").evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      );
      await hit("Agenda");
      await shot("agenda");
      await hit("Aceptar evento");
      await back();
      await hit("Mejoras");
      for (const n of [
        "Taller EL ARCA",
        "Estación CNC",
        "Sucursal de Jagua",
        "Generador",
        "Vitrina",
        "Nevera doble",
        "Jardín",
        "Almacén",
      ])
        await buy(n);
      await back();
      await hit("Reparación");
      await hit("Entregar pedido 6");
      await btn("Bahía B7").waitFor();
      await page.reload();
      await hit("Sol S2");
      await page.getByText(/Reintenta/).waitFor();
      await hit("Bahía B7");
      await shot("taller");
      await hit("Montar cristal");
      await hit("Fijar esquinas");
      await hit("Entregar y cobrar");
      await hit("CNC");
      await hit("Entregar pedido 7");
      await engrave();
      await hit("Entregar y cobrar");
      await hit("Accesorios");
      await hit("Entregar pedido 8");
      await hit("Mica");
      await hit("Bahía");
      await hit("Entregar y cobrar");
      await hit("Agenda");
      await hit("Reclamar · +20");
      await hit("Camisa azul · +25");
      await hit("Azul");
      await back();
      await hit("Personal");
      await buy("Contratar dependiente");
      await buy("Contratar técnico");
      await use(btn(/Prioridad · Urgencia/).first());
      await back();
      await hit("Mejoras");
      await hit("Gestionar Jagua");
      await shot("jagua");
      for (let k = 0; k < 3; k++) {
        for (const product of ["Refresco", "Confitura", "Accesorios"]) {
          const b = btn("Cargar " + product);
          for (
            let n = 0;
            n < 3 && (await b.count()) && (await b.isEnabled());
            n++
          )
            await use(b);
        }
        await hit(/Despachar/);
      }
      await page.getByText(/Ruta completa/).waitFor();
      await back();
      await hit("Tienda");
      await hit(/Reposición automática/);
      await back();
      await page.screenshot({
        path: os.tmpdir() + "/arca2-" + width + "-local.png",
      });
      await hit("Pausa");
      await wait(200);
      let state = await read();
      assert.equal(state.sales, 3);
      assert.equal(state.shipped, 3);
      assert.equal(state.report.quality, 17);
      assert.equal(state.report.branch, 212);
      assert.equal(state.eventsWon, 1);
      assert.equal(state.report.bonus, 120);
      const clock = state.clock;
      const notes = await page.evaluate(() => window.notes.length);
      assert(notes > 0);
      await wait(350);
      assert.equal((await read()).clock, clock);
      await hit("Sonido · Sí");
      await page.getByRole("slider", { name: "Volumen" }).press("Home");
      await back();
      await hit("Pedidos");
      await wait(200);
      assert.equal(await page.evaluate(() => window.notes.length), notes);
      await page.reload();
      await hit("Pausa");
      await btn("Sonido · No").waitFor();
      assert.equal((await read()).volume, 0);
      await back();
      const fps = await page.evaluate(
        () =>
          new Promise((resolve) => {
            let frames = 0;
            const start = performance.now();
            function loop(t) {
              if (t - start >= 1500)
                resolve(Math.round((frames * 1000) / (t - start)));
              else {
                frames++;
                requestAnimationFrame(loop);
              }
            }
            requestAnimationFrame(loop);
          }),
      );
      const speed = (n) => page.evaluate((n) => (window.speed = n), n);
      const logs = [];
      for (let day = 1; day <= 3; day++) {
        if (day > 1) {
          await hit("Agenda");
          await hit("Aceptar evento");
          if (day === 2) await hit(/Más visitas/);
          await back();
        }
        await speed(48);
        await page.waitForFunction(
          (d) =>
            document
              .querySelector(".timepiece")
              .innerText.includes("DÍA " + (d + 1)),
          day,
          { timeout: 50000 },
        );
        await speed(1);
        await hit("Pausa");
        await wait(130);
        state = await read();
        assert(state.previous.sales >= 3);
        assert(state.money >= 0);
        assert(state.eventsWon >= day);
        logs.push([
          day,
          state.previous.sales,
          state.previous.missed,
          state.eventsWon,
          state.money,
        ]);
        await back();
      }
      assert.deepEqual(errors, []);
      console.log({ width, fps, notes, logs });
    } catch (e) {
      console.log(width, await page.locator("body").innerText(), errors);
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
