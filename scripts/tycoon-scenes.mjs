import { enter } from "./tycoon-entry.mjs";
import { chromium } from "playwright";
import { initial, parts, challengePlan } from "../src/app/elarcagame/engine.ts";
import assert from "node:assert/strict";
import os from "node:os";
const browser = await chromium.launch({
  channel: process.env.TYCOON_BROWSER || "chrome",
});
try {
  await Promise.all(
    (process.env.TYCOON_WIDTH
      ? [Number(process.env.TYCOON_WIDTH)]
      : [320, 390, 1280]
    ).map(async (width) => {
      const p = await browser.newPage({
        viewport: {
          width,
          height: width === 320 ? 568 : width === 390 ? 844 : 850,
        },
        hasTouch: width !== 1280,
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      p.setDefaultTimeout(16000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        if (r.url().includes("/api/")) errors.push(r.url());
      });
      const s = initial(false);
      const level = width === 320 ? 0 : width === 390 ? 1 : 2;
      s.skill = level;
      if (level === 2) s.crafts = 3;
      const seal = (signature) =>
        "Sello " +
        [...signature]
          .map(
            (c) =>
              ["Rombo", "Círculo", "Triángulo", "Estrella"]["◆●▲✦".indexOf(c)],
          )
          .join(" ");
      s.money = 400;
      s.sales = 3;
      s.owned = [1, 2, 5, 8];
      s.stock[6] = 3;
      s.delay = 3000;
      s.next = 10;
      s.orders = [0, 4, 8, 9].map((part, i) => ({
        ...s.orders[0],
        id: i + 1,
        slot: i,
        part,
        items: [3],
        limit: 3500,
        time: 3500,
      }));
      await p.addInitScript((v) => {
        const k = "arca.tycoon.v2";
        if (!localStorage.getItem(k))
          localStorage.setItem(k, JSON.stringify(v));
        if (sessionStorage.getItem("drinks")) {
          const d = JSON.parse(localStorage.getItem(k));
          d.orders = [
            {
              id: 9,
              slot: 0,
              entry: 0,
              items: [5, 6, 1],
              policy: 1,
              time: 600,
              limit: 1000,
            },
          ];
          d.departed = [];
          localStorage.setItem(k, JSON.stringify(d));
          sessionStorage.removeItem("drinks");
        }
      }, s);
      const read = () =>
        p.evaluate(() => JSON.parse(localStorage.getItem("arca.tycoon.v2")));
      const b = (name) => p.getByRole("button", { name, exact: true });
      async function hit(name) {
        const l = b(name);
        await l.waitFor();
        if (width !== 1280) return l.tap();
        await p.waitForFunction(
          (el) => el && !el.disabled,
          await l.elementHandle(),
        );
        await l.focus();
        await l.press("Enter");
      }
      const snap = async (tag) => {
        assert(
          await p.evaluate(() =>
            [
              ...document.querySelectorAll(
                ".cabinet,[role=dialog],.desktopDesk",
              ),
            ].every((el) => el.scrollWidth <= el.clientWidth + 1),
          ),
        );
        await p.screenshot({
          path: os.tmpdir() + "/arca21-" + width + "-" + tag + ".png",
        });
      };
      try {
        await p.goto(process.env.GAME_ORIGIN + "/elarcagame");
        await enter(p);
        await b("Entregar pedido 1").waitFor();
        await snap("desk");
        assert.deepEqual(
          await p
            .locator(".coldRow img")
            .evaluateAll((imgs) =>
              imgs.map((img) => img.naturalWidth && img.src.split("/").pop()),
            ),
          ["tukola.svg", "agua.svg", "faro.svg"],
        );
        console.log(
          "carga",
          width,
          await p.evaluate(() =>
            Math.round(
              performance.getEntriesByType("navigation")[0].loadEventEnd,
            ),
          ),
        );
        assert.equal(
          await p.locator(".desktopDesk").first().isVisible(),
          width === 1280,
        );
        let paid = 400;
        for (const [k, part] of [0, 4, 8, 9].entries()) {
          await hit("Reparación");
          await hit("Entregar pedido " + (k + 1));
          const plan = challengePlan(s.seed, k + 1, level, part);
          const family = level ? seal(plan.signature) : parts[part].family;
          await b(family).waitFor();
          await snap("work" + k);
          if (!k) {
            await hit("Cancelar y conservar bolsa");
            await hit("Entregar pedido 1");
            await b(family).waitFor();
            await p.reload();
            await enter(p);
            await b(family).waitFor();
            assert.equal((await read()).parts[part], 1);
          }
          await hit(family);
          if (k === 0) {
            if (width === 320) {
              const mat = await p.locator(".workMat").boundingBox();
              const client = await p.context().newCDPSession(p);
              for (const [type, ratio] of [
                ["touchStart", 0.85],
                ["touchMove", 0.62],
                ["touchEnd", 0.5],
              ]) {
                if (type === "touchEnd")
                  await client.send("Input.dispatchTouchEvent", {
                    type: "touchMove",
                    touchPoints: [
                      {
                        x: mat.x + ratio * mat.width,
                        y: mat.y + mat.height / 2,
                      },
                    ],
                  });
                await client.send("Input.dispatchTouchEvent", {
                  type,
                  touchPoints:
                    type === "touchEnd"
                      ? []
                      : [
                          {
                            x: mat.x + ratio * mat.width,
                            y: mat.y + mat.height / 2,
                          },
                        ],
                });
              }
            } else await hit("Montar cristal");
            await p.waitForTimeout(450);
            if (!level) await hit("Fijar esquinas");
            else
              for (const c of plan.corners)
                await hit(
                  [
                    "Superior izquierda",
                    "Superior derecha",
                    "Inferior izquierda",
                    "Inferior derecha",
                  ][c],
                );
          }
          if (k === 1) {
            await hit("Encajar");
            await p.getByText(/Reintenta/).waitFor();
            for (let r = plan.angle; r !== plan.target; r = (r + 1) % 4)
              await hit("Girar ↻");
            await hit("Encajar");
          }
          if (k === 2) {
            await hit("Colocar batería");
            if (level) {
              for (const cell of [...plan.cells].sort((a, b) =>
                plan.high ? b - a : a - b,
              ))
                await hit(String(cell));
            } else for (let n = 1; n <= 3; n++) await hit("Probar celda " + n);
          }
          if (k === 3) {
            for (const n of plan.reverse
              ? [...plan.sequence].reverse()
              : plan.sequence)
              await hit(["Luna", "Sol", "Ola"][n]);
          }
          await b("Entregar y cobrar").waitFor();
          await snap("result" + k);
          await hit("Entregar y cobrar");
          await hit("Pausa");
          await p.waitForTimeout(130);
          const state = await read();
          paid +=
            parts[part].price + (k === 1 ? 5 : 12) + state.receipts[0].tip;
          assert.equal(state.money, paid);
          assert.equal(state.parts[part], 0);
          assert.equal(state.sales, 4 + k);
          await hit("Volver al juego");
        }
        await hit("Almacén");
        await p.locator(".parts summary").click();
        await hit("Comprar Pantalla · Redmi 9A");
        paid -= 26;
        await hit("Volver al juego");
        await p.evaluate(() => sessionStorage.setItem("drinks", "yes"));
        await p.reload();
        await enter(p);
        await b("Entregar pedido 9").waitFor();
        for (const name of ["Agua Ciego Montero", "Cerveza Faro 0,0"]) {
          await hit("Nevera");
          await snap("cooler");
          await hit(name);
        }
        await hit("Pelly");
        await hit("Entregar pedido 9");
        await p.locator("header").getByText("8", { exact: true }).waitFor();
        await hit("Pausa");
        await p.waitForTimeout(180);
        const after = await read();
        assert.equal(after.money, paid + 68 + 45);
        assert.equal(after.parts[0], 1);
        assert.deepEqual(after.stock.slice(5), [3, 2]);
        await hit("Fácil");
        await hit("Practicar Reparación");
        await hit("Batería");
        await hit("iPhone 11");
        await hit("Colocar batería");
        for (let n = 1; n <= 3; n++) await hit("Probar celda " + n);
        await p.getByText(/Premio simulado/).waitFor();
        await hit("Terminar práctica");
        await p.waitForTimeout(150);
        const saved = await read();
        assert.equal(saved.money, after.money);
        assert.deepEqual(saved.parts, after.parts);
        assert.deepEqual(errors, []);
        console.log({
          width,
          sales: saved.sales,
          money: saved.money,
          parts: saved.parts,
        });
      } catch (e) {
        console.log(width, await p.locator("body").innerText(), errors);
        throw e;
      } finally {
        await p.close();
      }
    }),
  );
} finally {
  await browser.close();
}
