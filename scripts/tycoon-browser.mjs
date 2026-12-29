import { chromium } from "playwright";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1280]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 850 },
      hasTouch: true,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => {
      if (req.url().includes("/api/")) errors.push(req.url());
    });
    await page.goto(
      (process.env.GAME_ORIGIN || "http://127.0.0.1:3428") + "/elarcagame",
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    await button("Entregar pedido").waitFor({ timeout: 12000 });
    await page.screenshot({ path: os.tmpdir() + "/tycoon-" + width + ".png" });
    await button("Refresco").tap();
    await page.locator(".got").waitFor({ timeout: 5000 });
    await page.waitForTimeout(950);
    await button("Entregar pedido").dblclick();
    await page
      .locator("strong")
      .first()
      .getByText("125")
      .or(page.getByText("125", { exact: true }))
      .first()
      .waitFor({ timeout: 4000 });
    await page.reload();
    await page.getByText("125", { exact: true }).waitFor({ timeout: 5000 });
    assert.deepEqual(errors, []);
    console.log(width, "OK");
    await page.close();
  }
} finally {
  await browser.close();
}
