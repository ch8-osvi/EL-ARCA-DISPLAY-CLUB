// Real, offline OCR of synthetic images. No database, cloud AI or WhatsApp calls.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const { loadSource } = require("./tests/helpers/load-source.cjs");
const { prepareCapture, readCapture } = loadSource(
  "src/lib/competition/image.ts",
);
const { priceFromText, normalizeLabel } = loadSource(
  "src/lib/competition/publications.ts",
);
const reportPath =
  process.env.QA_REPORT_PATH || "docs/qa-2026-11-23/ocr-local.json";
const output = path.dirname(reportPath);

async function main() {
  fs.mkdirSync(output, { recursive: true });
  const columns = [0, 220, 650, 1050, 1400];
  const rows = [
    ["MARCA", "MODELO", "CALIDAD", "PRECIO"],
    ["SAMSUNG", "NOTE", "ORIGINAL S/M", "12.50 USD"],
    ["MOTOROLA", "G20", "INCELL C/M", "8 USD"],
  ];
  // Avoid 1/l ambiguity in this layout fixture across platform font substitutes.
  const cells = rows
    .flatMap((row, y) =>
      row.map(
        (text, x) =>
          `<rect x="${columns[x]}" y="${y * 80}" width="${columns[x + 1] - columns[x]}" height="80" fill="${y && x === 2 ? "#ffd966" : y && x === 3 ? "#c6efce" : "white"}" stroke="#555" stroke-width="3"/><text x="${columns[x] + 18}" y="${y * 80 + 52}" font-family="Arial" font-size="32" fill="black">${text}</text>`,
      ),
    )
    .join("");
  const image = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="240">${cells}</svg>`,
    ),
  )
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(output, "captura-ocr-sintetica.png"), image);
  await assert.rejects(prepareCapture(Buffer.from("not an image")));
  const checks = [];
  for (const [name, bytes] of [
    ["PNG", image],
    ["JPEG 80 %", await sharp(image).jpeg({ quality: 80 }).toBuffer()],
  ]) {
    const prepared = await prepareCapture(bytes);
    const result = await readCapture(prepared, "available");
    assert.equal(result.length, 2, JSON.stringify(result));
    for (const [model, cents, quality, brand] of [
      ["NOTE", 1250, "ORIGINAL S/M", "SAMSUNG"],
      ["G20", 800, "INCELL C/M", "MOTOROLA"],
    ]) {
      const row = result.find((item) => normalizeLabel(item.models) === model);
      assert.ok(row, JSON.stringify(result));
      assert.equal(
        priceFromText(row.price, "USD")?.cents,
        cents,
        JSON.stringify(row),
      );
      assert.equal(normalizeLabel(row.quality), quality);
      assert.equal(normalizeLabel(row.brand), brand);
      assert.equal(priceFromText(row.price, "USD")?.currency, "USD");
      assert.equal(row.status, "available");
      assert.ok(row.region?.width > 0 && row.region?.height > 0);
    }
    checks.push({ name, rows: result });
    console.log(
      "PASS: offline OCR",
      name,
      "preserves models, quality, prices and evidence regions",
    );
  }
  fs.writeFileSync(
    reportPath,
    JSON.stringify(
      {
        recordedAt: new Date().toISOString(),
        engine: "Tesseract local",
        cloudRequests: 0,
        synthetic: true,
        checks,
        limitation:
          "Synthetic legible tables; font-dependent 1/l confusion and representative competitor images still require manual review",
      },
      null,
      2,
    ) + "\n",
  );
}
main().catch((error) => {
  console.error("FAIL:", error.stack);
  process.exitCode = 1;
});
