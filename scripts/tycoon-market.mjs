import { enter } from "./tycoon-entry.mjs";
import { chromium } from "playwright";
import { initial, quote } from "../src/app/elarcagame/engine.ts";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({ channel: "chrome" });
try {
  await Promise.all(
    [320, 390, 1280].map(async (width) => {
      const p = await browser.newPage({
        viewport: { width, height: width === 320 ? 568 : 844 },
        hasTouch: width !== 1280,
      });
      const s = initial(false);
      s.sales = 2;
      s.money = 78;
      s.stock[0] = 0;
      s.skill = width === 320 ? 0 : width === 390 ? 1 : 2;
      s.crafts = 3;
      s.orders = [
        { ...s.orders[0], items: [1, 2], sku: 15, limit: 3000, time: 3000 },
      ];
      s.delay = 3000;
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (r.url().includes("/api/")) errors.push(r.url());
      });
      p.setDefaultTimeout(14000);
      await p.addInitScript((s) => {
        if (!localStorage.getItem("arca.tycoon.v2"))
          localStorage.setItem("arca.tycoon.v2", JSON.stringify(s));
      }, s);
      const read = () =>
        p.evaluate(() => JSON.parse(localStorage.getItem("arca.tycoon.v2")));
      const btn = (name) => p.getByRole("button", { name, exact: true });
      const use = async (el) => {
        await el.waitFor();
        if (width === 1280) {
          await el.focus();
          await el.press("Enter");
        } else await el.tap();
      };
      const hit = (name) => use(btn(name));
      const shot = async (name) => {
        assert(
          await p
            .getByRole("dialog")
            .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          name + " " + width,
        );
        await p.screenshot({
          path: os.tmpdir() + "/arca2-" + width + "-" + name + ".png",
        });
      };
      const back = () => hit("Volver al juego");
      await p.goto(process.env.GAME_ORIGIN + "/elarcagame");
      await enter(p);
      await btn("Entregar pedido 1").waitFor();
      await hit("Almacén");
      await p.getByText("Saldo 78 · Normal", { exact: true }).waitFor();
      await shot("almacen");
      await hit("Comprar 5 · 50 monedas");
      await p.getByText(/Compra · 5 × Tukola/).waitFor();
      await use(
        p.locator("summary").filter({ hasText: "Accesorios por variante" }),
      );
      await hit("Cable");
      await hit("Comprar Cable USB-C (tipo C)");
      await p.getByText(/Compra · 1 × Cable/).waitFor();
      assert.equal((await read()).bins[11], s.bins[11] + 1);
      await shot("variantes");
      await hit("Comprar 1 · 10 monedas");
      assert(await btn("Comprar 1 · 10 monedas").isDisabled());
      await p
        .getByText("Te faltan 7 monedas", { exact: true })
        .first()
        .waitFor();
      await hit("Precios de venta");
      await shot("precios");
      await hit("Aplicar Premium");
      await p.getByText("Saldo 3 · Premium", { exact: true }).waitFor();
      await p.reload();
      await enter(p);
      await hit("Almacén");
      await p.getByText("Saldo 3 · Premium", { exact: true }).waitFor();
      assert.equal((await read()).stock[0], 6);
      await hit("Precios de venta");
      await hit("Aplicar Oferta");
      await hit("Precios de venta");
      await hit("Volver a Normal");
      await back();
      await hit("Pausa");
      await hit("Practicar Accesorios");
      await hit("Cable");
      await hit("Lightning");
      await p.getByText(/Reintenta/).waitFor();
      await shot("cables");
      await hit("USB-C (tipo C)");
      await hit("Terminar práctica");
      await back();
      assert.equal((await read()).money, 3);
      await hit("Pelly");
      await hit("Accesorios");
      await hit("Entregar pedido 1");
      await hit("Mica");
      await hit("Hidrogel mate");
      await hit("iPhone 11");
      await p.getByText(/Reintenta/).waitFor();
      await hit("Cancelar y conservar bolsa");
      await p.reload();
      await enter(p);
      await hit("Entregar pedido 1");
      await hit("Mica");
      await hit("Hidrogel mate");
      await hit("Redmi 9A");
      await hit("Entregar y cobrar");
      const cash = 3 + quote(s.orders[0]);
      await p
        .locator("header")
        .getByText(String(cash), { exact: true })
        .waitFor();
      await p.reload();
      await enter(p);
      await p
        .locator("header")
        .getByText(String(cash), { exact: true })
        .waitFor();
      const end = await read();
      assert.equal(end.sales, 3);
      assert.equal(end.bins[15], 0);
      assert.deepEqual(errors, []);
      console.log(
        width,
        cash,
        "almacén, precios, cable, mica, combo, reintento y recarga OK",
      );
    }),
  );
} finally {
  await browser.close();
}
