// Regression against real MongoDB in a fresh temporary DB; no WhatsApp/Gemini calls.
const assert = require("node:assert/strict"),
  crypto = require("node:crypto"),
  fs = require("node:fs");
require("./local-network.cjs");
const uri = new URL(process.env.MONGODB_URI),
  database = "codex_release_" + crypto.randomBytes(6).toString("hex");
uri.pathname = "/" + database;
process.env.MONGODB_URI = uri.toString();
const mongoose = require("mongoose"),
  { loadSource } = require("./tests/helpers/load-source.cjs"),
  cache = new Map();
let aiCalls = 0;
const mocks = {
  "@/lib/ai/gemini": {
    queryGemini: async () => {
      aiCalls++;
      throw Error("Disabled");
    },
  },
};
const load = (f) => loadSource(f, mocks, cache);
(async () => {
  try {
    await load("src/lib/mongoose.ts").default();
    assert.equal(mongoose.connection.name, database);
    const { Product } = load("src/lib/models/Product.ts");
    const service = load("src/lib/whatsapp/service.ts");
    const rate = load("src/lib/exchangeRate.ts");
    for (const m of Object.values(mongoose.models)) await m.init();
    await rate.saveActiveExchangeRate(870);
    await Product.insertMany([
      {
        id: "qa-c21",
        marca: "REALME / NARZO",
        modelo: "C11 2021 / C20 / C21 / NARZO 5I",
        calidad: "ORIGINAL",
        precio: 13,
        stock: 4,
        categoria: "DISPLAY",
        isHidden: false,
      },
      {
        id: "qa-c21y",
        marca: "REALME",
        modelo: "C25Y / C21Y",
        calidad: "ORIGINAL",
        precio: 12,
        stock: 0,
        categoria: "DISPLAY",
        isHidden: false,
      },
      {
        id: "qa-xr",
        marca: "IPHONE",
        modelo: "IPHONE XR",
        calidad: "INCELL",
        precio: 20,
        stock: 4,
        categoria: "DISPLAY",
        isHidden: false,
      },
    ]);
    const results = [];
    for (const q of ["Pantalla de realme c21y", "Pantalla de realmi c21 y"]) {
      const reply = await service.processWhatsAppAiMessage(q, "15550000011");
      assert.match(reply, /C21Y/);
      assert.match(reply, /\*12 USD\*/);
      assert.match(reply, /\*Agotado\*/);
      assert.doesNotMatch(reply, /13 USD|reservemos|apartemos/);
      results.push({ query: q, reply });
    }
    const conversion = await service.processWhatsAppAiMessage(
      "en CUP",
      "15550000011",
    );
    assert.match(conversion, /\*12[.,]00 USD\*/);
    assert.match(conversion, /\*Agotado\*/);
    results.push({ query: "en CUP", reply: conversion });
    const c21 = await service.processWhatsAppAiMessage(
      "Pantalla Realme C21",
      "15550000012",
    );
    assert.match(c21, /\*13 USD\*/);
    assert.match(c21, /Disponible/);
    assert.doesNotMatch(c21, /C21Y/);
    results.push({ query: "Pantalla Realme C21", reply: c21 });
    const xr = await service.processWhatsAppAiMessage(
      "Precio pantalla iPhone XR",
      "15550000013",
    );
    assert.match(xr, /\*IPHONE XR · INCELL\*/);
    assert.match(xr, /\*20 USD\*/);
    assert.match(xr, /\*17.?400 CUP\*/);
    assert.doesNotMatch(xr, /reserv|apart/i);
    results.push({ query: "Precio pantalla iPhone XR", reply: xr });
    const reserve = await service.processWhatsAppAiMessage(
      "Reservame una pantalla XR",
      "15550000013",
    );
    assert.match(reserve, /no se realizan/);
    assert.equal(aiCalls, 0);
    assert.equal(await Product.countDocuments({ stock: 4 }), 2);
    assert.equal(await Product.countDocuments({ stock: 0 }), 1);
    const output = {
      date: new Date().toISOString(),
      scope:
        "Synthetic products and temporary MongoDB; real catalog service; no Gemini or transport",
      cases: results,
      reservationRejected: true,
      aiCalls,
      messagesSent: 0,
    };
    fs.writeFileSync(
      "docs/qa-whatsapp-release-cases-2026-11-01.json",
      JSON.stringify(output, null, 2) + "\n",
    );
    console.log(
      "PASS: C21Y/C21, suffix separated, exhausted conversion, bold USD/CUP, reservation rejected; no Gemini or WhatsApp calls.",
    );
  } finally {
    if (
      mongoose.connection.readyState === 1 &&
      mongoose.connection.name === database &&
      /^codex_release_[a-f0-9]{12}$/.test(database)
    )
      await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
})().catch((e) => {
  console.error("FAIL release cases:", e.message);
  process.exitCode = 1;
});
