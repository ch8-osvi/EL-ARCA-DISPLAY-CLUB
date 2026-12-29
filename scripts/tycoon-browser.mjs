import { chromium } from "playwright";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
try {
  await Promise.all(
    [390, 1280].map(async (width) => {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 850 },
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
      assert.deepEqual(errors, []);
      console.log(width, "OK");
      await page.close();
    }),
  );
} finally {
  await browser.close();
}
