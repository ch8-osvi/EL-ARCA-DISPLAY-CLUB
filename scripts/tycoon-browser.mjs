import { chromium } from "playwright";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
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
      const button = (name) => page.getByRole("button", { name, exact: true });
      await page.waitForTimeout(700);
      await page.screenshot({
        path: os.tmpdir() + "/tycoon-map-" + width + ".png",
      });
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
      await button("Confitura").tap();
      await page.locator(".got").waitFor({ timeout: 5000 });
      await button("Refresco").tap();
      await page.locator(".got").nth(1).waitFor({ timeout: 5000 });
      await button("Entregar pedido 2").dblclick();
      await page.getByText("120", { exact: true }).waitFor({ timeout: 4500 });
      await button("Entregar pedido 1").tap();
      await page.getByText("145", { exact: true }).waitFor({ timeout: 4500 });
      await page.reload();
      await page.getByText("145", { exact: true }).waitFor({ timeout: 5000 });
      await button("Pedidos").tap();
      const dialog = page.getByRole("dialog");
      assert.ok((await dialog.innerText()).includes("2 ventas"));
      assert.ok((await dialog.innerText()).includes("+45"));
      await button("Gestionar stock").tap();
      await button("Premium").tap();
      assert.equal(
        await button("Premium").getAttribute("aria-pressed"),
        "true",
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
      await page.getByText("145", { exact: true }).waitFor({ timeout: 5000 });
      await button("Tienda").tap();
      assert.equal(
        await button("Premium").getAttribute("aria-pressed"),
        "true",
      );
      assert.ok(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      // A fresh test page uses a local fixture, independent of any player's save.
      await page.addInitScript(() => {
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
      const urgent = page.locator(".bubble.got .deadline");
      await urgent.waitFor({ timeout: 5000 });
      await page.screenshot({
        path: os.tmpdir() + "/tycoon-urgent-" + width + ".png",
      });
      assert.match(await urgent.innerText(), /^(10|[1-9]) s$/);
      await button("Entregar pedido 1").tap();
      await page.getByText("170", { exact: true }).waitFor({ timeout: 4000 });
      await tap(60, 235);
      await page
        .locator('.noe[data-x="40"][data-y="235"]')
        .waitFor({ timeout: 5000 });
      await tap(30, 405);
      await page
        .locator('.noe[data-x="30"][data-y="405"]')
        .waitFor({ timeout: 5000 });
      assert.deepEqual(errors, []);
      console.log(width, "OK");
      await page.close();
    }),
  );
} finally {
  await browser.close();
}
