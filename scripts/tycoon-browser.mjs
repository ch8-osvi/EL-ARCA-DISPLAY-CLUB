import { enter } from "./tycoon-entry.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({
  channel: process.env.TYCOON_BROWSER || "chrome",
});
try {
  await Promise.all(
    [320, 390, 1280].map(async (width) => {
      const page = await browser.newPage({
        viewport: {
          width,
          height: width === 320 ? 568 : width === 390 ? 844 : 850,
        },
        hasTouch: true,
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (r) => {
        if (r.url().includes("/api/")) errors.push(r.url());
      });
      await page.goto(
        (process.env.GAME_ORIGIN || "http://127.0.0.1:3431") + "/elarcagame",
      );
      await enter(page);
      const button = (name) => page.getByRole("button", { name, exact: true });
      await page.waitForTimeout(700);
      await page.screenshot({
        path: os.tmpdir() + "/tycoon-map-" + width + ".png",
      });
      const press = async (name) =>
        width === 1280 ? button(name).click() : button(name).tap();
      const shot = async (name) =>
        page.screenshot({
          path: os.tmpdir() + "/arca-" + name + "-" + width + ".png",
        });
      const cash = async (amount) =>
        page
          .locator("header strong span")
          .filter({ hasText: new RegExp("^" + amount + "$") })
          .waitFor({ timeout: 7500 });
      assert.equal(await page.locator(".bubble").count(), 1);
      assert.equal(await page.locator(".ticket").innerText(), "25");
      assert.ok(await button("Pelly").isDisabled());
      await press("Tukola");
      await page.locator(".bubble.got").waitFor({ timeout: 6000 });
      await shot("entrega");
      await page.reload();
      await enter(page);
      await page.locator(".bubble.got").waitFor({ timeout: 5000 });
      await press("Entregar pedido 1");
      await cash(125);
      await button("Entregar pedido 3").waitFor({ timeout: 8500 });
      await shot("doble");
      const bubbles = await page.locator(".ticket").evaluateAll((els) =>
        els
          .map((e) => e.getBoundingClientRect())
          .map((r) => [r.x, r.right])
          .sort((a, b) => a[0] - b[0]),
      );
      assert.ok(bubbles[0][1] < bubbles[1][0]);
      assert.equal(
        await button("Entregar pedido 3").locator(".ticket").innerText(),
        "40",
      );
      await press("Accesorios");
      await page.locator(".bubble.got").waitFor({ timeout: 5000 });
      await press("Entregar pedido 3");
      await press("Tukola");
      // The delivery can already have reached the counter by the next paint.
      const route = await page.locator(".hint").innerText();
      if (!/Cobrar 40.*Tukola/.test(route)) {
        await button("Funda").waitFor();
        await page.waitForFunction(() => {
          const s = JSON.parse(localStorage.getItem("arca.tycoon.v2"));
          return (
            s?.challenge === 3 &&
            s.queue.some((j) => j.kind === "take" && j.id === 0)
          );
        });
      }
      await shot("ruta");
      await button("Funda").waitFor({ timeout: 6000 });
      await press("Funda");
      await press("Antigolpes");
      await page.getByText(/Reintenta/).waitFor();
      await press("Transparente");
      await press("Samsung Galaxy A12");
      await press("Entregar y cobrar");
      await cash(165);
      await press("Pelly");
      await press("Entregar pedido 2");
      await cash(210);
      await press("Pedidos");
      assert.ok(
        await page
          .locator("[role=dialog]")
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      assert.equal(
        await page
          .locator("[role=dialog]")
          .evaluate((el) => el.contains(document.activeElement)),
        true,
      );
      assert.match(
        await page.locator(".salesLog").innerText(),
        /Funda transparente para Samsung Galaxy A12 · \+40 a caja/,
      );
      await shot("cuentas");
      await press("Volver al juego");
      await press("Almacén");
      await press("Volver al juego");
      await press("Mejoras");
      await press("Volver al juego");
      await page.reload();
      await enter(page);
      await cash(210);
      await press("Pausa");
      await press("Practicar con Noé");
      await cash(100);
      await press("Tukola");
      await page.locator(".got").waitFor({ timeout: 5000 });
      await press("Entregar pedido 1");
      await cash(125);
      await press("Pausa");
      await press("Volver a mi partida");
      await cash(210);
      await press("Pausa");
      await press("Practicar con Noé");
      await cash(100);
      await page.reload();
      await enter(page);
      await cash(210);
      await press("Pausa");
      await press("Reiniciar partida");
      await press("Sí, borrar todo el progreso");
      await press("Omitir guía");
      assert.equal(await page.locator(".bubble").count(), 3);
      const r = await page.locator(".room").boundingBox();
      const tap = (x, y) =>
        page.touchscreen.tap(
          r.x + (x * r.width) / 400,
          r.y + (y * r.height) / 440,
        );
      await tap(145, 110);
      await page.locator(".noe.back").waitFor({ timeout: 4000 });
      await page.locator('.noe[data-y="110"]').waitFor({ timeout: 4500 });
      await button("Pelly").tap();
      await page.locator(".got").waitFor({ timeout: 5000 });
      await button("Tukola").tap();
      await page.locator(".got").nth(1).waitFor({ timeout: 5000 });
      await button("Entregar pedido 2").dblclick();
      await page
        .locator("header")
        .getByText("120", { exact: true })
        .waitFor({ timeout: 4500 });
      await button("Entregar pedido 1").tap();
      await page
        .locator("header")
        .getByText("145", { exact: true })
        .waitFor({ timeout: 4500 });
      await page.reload();
      await enter(page);
      await page
        .locator("header")
        .getByText("145", { exact: true })
        .waitFor({ timeout: 5000 });
      await button("Pedidos").tap();
      const dialog = page.getByRole("dialog");
      assert.ok((await dialog.innerText()).includes("2 ventas"));
      assert.ok((await dialog.innerText()).includes("+45"));
      await button("Gestionar stock").tap();
      await button("Precios de venta").tap();
      await button("Aplicar Premium").tap();
      assert.equal(
        await dialog.locator(".till").innerText(),
        "Saldo 145 · Premium",
      );
      await page.getByRole("button", { name: /Reposición automática/ }).tap();
      await button("Volver al juego").tap();
      await button("Pausa").tap();
      await page.waitForTimeout(200);
      const before = await page
        .locator(".visitor .bubble i")
        .first()
        .getAttribute("style");
      await page.waitForTimeout(400);
      assert.equal(
        await page.locator(".visitor .bubble i").first().getAttribute("style"),
        before,
      );
      await button("Volver al juego").tap();
      await page.reload();
      await enter(page);
      await page
        .locator("header")
        .getByText("145", { exact: true })
        .waitFor({ timeout: 5000 });
      await button("Almacén").tap();
      assert.equal(
        await dialog.locator(".till").innerText(),
        "Saldo 145 · Premium",
      );
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      // A fresh test page uses a local fixture, independent of any player's save.
      await page.addInitScript(() => {
        if (sessionStorage.getItem("staff-test")) return;
        const k = "arca.tycoon.v2";
        const s = JSON.parse(localStorage.getItem(k));
        s.orders = [
          {
            id: 1,
            slot: 0,
            items: [0],
            time: 190,
            entry: 0,
            limit: 900,
            policy: 1,
          },
        ];
        s.owned = [5];
        s.bag = [0];
        s.team = [];
        s.job = null;
        s.queue = [];
        s.delay = 500;
        localStorage.setItem(k, JSON.stringify(s));
      });
      await page.reload();
      await enter(page);
      const urgent = page.locator(".bubble.got .deadline");
      await urgent.waitFor({ timeout: 5000 });
      await page.screenshot({
        path: os.tmpdir() + "/tycoon-urgent-" + width + ".png",
      });
      assert.match(await urgent.innerText(), /^(10|[1-9]) s$/);
      await button("Entregar pedido 1").tap();
      await page
        .locator("header")
        .getByText("170", { exact: true })
        .waitFor({ timeout: 4000 });
      await tap(60, 235);
      await page
        .locator('.noe[data-x="40"][data-y="235"]')
        .waitFor({ timeout: 5000 });
      await tap(30, 405);
      await page
        .locator('.noe[data-x="30"][data-y="405"]')
        .waitFor({ timeout: 5000 });
      await page.evaluate(() => sessionStorage.setItem("staff-test", "1"));
      await page.addInitScript(() => {
        const k = "arca.tycoon.v2";
        const s = JSON.parse(localStorage.getItem(k));
        s.orders = [1, 2].map((id) => ({
          id,
          slot: id - 1,
          items: [0],
          time: 500 + id * 20,
          entry: 0,
          limit: 900,
          policy: 1,
        }));
        s.money = 100;
        s.auto = false;
        s.report.streak = 0;
        s.report.commission = 0;
        s.next = 4;
        s.owned = [3];
        s.bag = [0];
        s.stock[0] = 1;
        s.delay = 500;
        s.departed = [];
        localStorage.setItem(k, JSON.stringify(s));
      });
      await page.reload();
      await enter(page);
      const handled = page.locator(".bubble.handled");
      await handled.waitFor({ timeout: 4000 });
      assert.equal(
        await handled.getAttribute("aria-label"),
        "Entregar pedido 2",
      );
      assert.match(await handled.getAttribute("aria-description"), /Atiende/);
      await page.locator(".bubble.got").click();
      await page
        .locator("header")
        .getByText("145", { exact: true })
        .waitFor({ timeout: 12000 })
        .catch(async (error) => {
          console.log(width, await page.locator("body").innerText());
          throw error;
        });
      assert.deepEqual(errors, []);
      console.log(width, "OK");
      await page.close();
    }),
  );
} finally {
  await browser.close();
}
