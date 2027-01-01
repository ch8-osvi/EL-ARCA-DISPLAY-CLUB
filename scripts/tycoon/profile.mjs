import { chromium, webkit } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { initial } from "../../src/app/tycoon/engine.ts";
import { tlsLab } from "./tls.mjs";
const tls = process.argv[2] === "ios" ? await tlsLab() : null;
const url = tls
    ? "https://localhost:3526/tycoon"
    : "http://localhost:3525/tycoon",
  user = "p" + randomUUID().slice(0, 8),
  password = randomUUID();
const mode = process.argv[2] || "full";
const safari = mode === "webkit" || mode === "ios";
const browser = await (safari ? webkit : chromium).launch(
  safari ? {} : { channel: "chrome" },
);
const button = (p, name) => p.getByRole("button", { name, exact: true });
const hit = async (p, name) => {
  const b = button(p, name);
  if (p.viewportSize().width === 1280) await b.press("Enter");
  else await b.tap();
};
const errors = [];
async function open(width) {
  const p = await browser.newPage({
    ignoreHTTPSErrors: !!tls,
    viewport: { width, height: width === 320 ? 568 : 844 },
    hasTouch: width !== 1280,
    reducedMotion: "reduce",
    isMobile: width !== 1280,
  });
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.name));
  p.on("response", (r) => {
    if (r.url().endsWith("/player") && r.status() !== 401)
      console.log("player", r.status());
  });
  const t = Date.now();
  await p.goto(url, { waitUntil: "domcontentloaded" });
  await button(p, "Nueva partida").waitFor();
  console.log(mode, width, "ready ms", Date.now() - t);
  return p;
}
async function shot(p, name) {
  assert(
    await p.evaluate(() =>
      [
        document.documentElement,
        ...document.querySelectorAll("dialog,.welcome"),
      ].every((n) => n.scrollWidth <= n.clientWidth + 1),
    ),
  );
  await p.screenshot({
    path:
      ".vercel/" + mode + "-" + p.viewportSize().width + "-" + name + ".png",
  });
}
async function edit(p, alias) {
  await p.getByLabel("Alias visible").fill(alias);
  for (const name of [
    "Piel Canela",
    "Cabello Rizos",
    "Color Jade",
    "Uniforme Delantal",
    "Accesorio Gafas",
    "Girar a la izquierda",
    "Girar a la derecha",
    "Reparar",
  ])
    await hit(p, name);
  await shot(p, "editor");
  await hit(p, "Guardar personaje");
  await p.locator("dialog").waitFor({ state: "hidden" });
}
async function auth(p, label) {
  await hit(p, label);
  await p.locator("[name=name]").fill(user);
  await p.locator("[name=password]").fill(password);
  await button(p.locator("dialog"), label).click();
}
async function profile(p) {
  await p
    .getByRole("button", { name: /Mi perfil/ })
    .first()
    .click();
}
const saved = (p) =>
  p.waitForFunction(
    () =>
      document.body.innerText.includes("Guardado") &&
      !document.body.innerText.includes("Guardando"),
  );
try {
  const p = await open(safari ? 320 : 390);
  await shot(p, "inicio");
  await hit(p, "Nueva partida");
  await hit(p, "Tukola");
  await p.locator(".bubble.got").waitFor();
  await hit(p, "Entregar pedido 1");
  await p.locator('[aria-label="Saldo 125 monedas"]').waitFor();
  await hit(p, "Pausa");
  await profile(p);
  await hit(p, "Editar personaje");
  await edit(p, "Lía");
  await p.reload();
  await p.getByText(/1 ventas · 125 monedas/).waitFor();
  await p.getByText(/Mi perfil · Lía/).waitFor();
  console.log("guest + tutorial + avatar OK");
  if (mode === "full" || mode === "ios") {
    await auth(p, "Crear cuenta");
    await p.getByText(/Usar partida local/).click();
    await edit(p, "Mara");
    await p.waitForTimeout(1200);
    await saved(p);
    const b = await open(1280);
    await auth(b, "Iniciar sesión");
    await b.getByRole("heading", { name: "Mara" }).waitFor();
    await shot(b, "perfil");
    await hit(b, "Cerrar perfil");
    await b.getByText(/1 ventas · 125 monedas/).waitFor();
    console.log("device B OK");
    await profile(p);
    await hit(p, "Editar personaje");
    await p.context().setOffline(true);
    await edit(p, "Luna");
    await p.getByText(/Sin conexión/).waitFor();
    await p.context().setOffline(false);
    await saved(p);
    await profile(b);
    await hit(b, "Editar personaje");
    await edit(b, "Sol");
    await b.getByRole("heading", { name: "Elegir partida" }).waitFor();
    await shot(b, "conflict");
    await b.getByText(/Usar cuenta/).click();
    await b.getByRole("heading", { name: "Luna" }).waitFor();
    await hit(b, "Cerrar sesión");
    await button(b, "Iniciar sesión").waitFor();
    await b.reload();
    await button(b, "Nueva partida").waitFor();
    assert(!(await button(b, "Continuar").count()));
    await p.reload();
    await p.getByText(/Mi perfil · Luna/).waitFor();
    await hit(p, "Continuar");
    await p.locator(".noe .doll").waitFor();
    await shot(p, "mapa");
    console.log("offline retry + conflict + logout + reload OK");
  } else {
    await profile(p);
    await p.getByText("Copias y dispositivos").click();
    const file = (v) =>
      p.locator("input[type=file]").setInputFiles({
        name: "juego.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(v)),
      });
    await file({ money: -2 });
    await p.getByText(/Copia no válida/).waitFor();
    const old = initial();
    old.money = 407;
    await file(old);
    await hit(p, "Reemplazar y conservar copia");
    if (!(await button(p, "Ver copia anterior").isVisible()))
      await p.getByText("Copias y dispositivos").click();
    await hit(p, "Ver copia anterior");
    await hit(p, "Reemplazar y conservar copia");
    if (mode === "offline") {
      if (!(await button(p, "Preparar juego sin conexión").isVisible()))
        await p.getByText("Copias y dispositivos").click();
      await hit(p, "Preparar juego sin conexión");
      await p.getByText(/Invitado disponible/).waitFor();
      await p.context().setOffline(true);
      await p.reload({ waitUntil: "domcontentloaded" });
      await p.getByText(/1 ventas · 125 monedas/).waitFor();
      await hit(p, "Continuar");
      await p.locator(".noe .doll").waitFor();
      assert(
        await p.evaluate(async () => {
          const c = await caches.open("arca-guest-25-v1");
          return (await c.keys()).every(
            (r) => !r.url.includes("/player") && !r.url.includes("/api/"),
          );
        }),
      );
      console.log("offline cold reload OK");
    } else {
      await hit(p, "Cerrar perfil");
      await p.getByText(/1 ventas · 125 monedas/).waitFor();
    }
    console.log("import + rollback OK");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  tls?.close();
  tls?.closeAllConnections();
}
