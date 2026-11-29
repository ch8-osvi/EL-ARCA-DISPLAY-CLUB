import path from "node:path";
import sharp from "sharp";
import { createWorker, OEM, PSM, type Worker } from "tesseract.js";
import { parseMessage, type Reading } from "./intake";
import {
  inferBrand,
  normalizeLabel,
  priceFromText,
  type AnnouncedState,
} from "./publications";

export const maxImageBytes = 4_000_000;
const pixelLimit = 20_000_000;
type Line = {
  text: string;
  center: number;
  top: number;
  bottom: number;
  confidence: number;
  needsPriceCheck?: boolean;
  needsQualityCheck?: boolean;
};
type Bounds = { start: number; end: number };
const knownQuality =
  /^(?:ORIGINAL|IPS|OLED|AMOLED|IN[ -]?CELL|LCD|TFT|AAA|SERVICE PACK)(?:\s+(?:[CS]\s*\/\s*M|(?:CON|SIN)\s+MARCO))?$/i;

function backgroundCutoff(gray: Buffer, width: number, y: number) {
  const right = (y + 1) * width;
  const sample = gray.subarray(right - Math.min(16, width), right - 3);
  return Math.max(
    90,
    sample.reduce((sum, value) => sum + value, 0) / Math.max(1, sample.length) -
      36,
  );
}

export async function prepareCapture(bytes: Buffer) {
  if (!bytes.length || bytes.length > maxImageBytes)
    throw new Error("Usa una imagen de hasta 4 MB.");
  const input = sharp(bytes, { limitInputPixels: pixelLimit, failOn: "error" });
  const meta = await input.metadata();
  if (
    !meta.format ||
    !["jpeg", "png", "webp", "heif"].includes(meta.format) ||
    (meta.pages || 1) > 1
  ) {
    throw new Error("El archivo debe ser una captura JPG, PNG o WebP válida.");
  }
  const normalized = await input
    .rotate()
    .flatten({ background: "white" })
    .png({ compressionLevel: 6 })
    .toBuffer();
  return normalized.length <= maxImageBytes
    ? normalized
    : sharp(normalized)
        .webp({ lossless: true })
        .toBuffer()
        .then(async (lossless) =>
          lossless.length <= maxImageBytes
            ? lossless
            : sharp(normalized)
                .jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
                .toBuffer(),
        );
}

function boundaries(counts: Uint32Array, minimum: number) {
  const result: number[] = [];
  let first = -1;
  for (let index = 0; index <= counts.length; index++) {
    if (counts[index] >= minimum) {
      if (first < 0) first = index;
    } else if (first >= 0) {
      result.push(Math.floor((first + index - 1) / 2));
      first = -1;
    }
  }
  return result;
}

async function layout(bytes: Buffer) {
  const { data, info } = await sharp(bytes)
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const darkX = new Uint32Array(width);
  const darkY = new Uint32Array(height);
  const neutralX = new Uint32Array(width);
  const neutralY = new Uint32Array(height);
  const verticalRun = new Uint32Array(width);
  const longestVertical = new Uint32Array(width);
  const longestHorizontal = new Uint32Array(height);
  const yellow = new Uint32Array(width);
  const green = new Uint32Array(width);
  for (let y = 0, i = 0; y < height; y++) {
    let horizontalRun = 0;
    for (let x = 0; x < width; x++, i += 3) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      if (Math.max(r, g, b) < 150) {
        darkX[x]++;
        darkY[y]++;
      }
      if (
        Math.max(r, g, b) < 220 &&
        Math.max(r, g, b) - Math.min(r, g, b) < 24
      ) {
        neutralX[x]++;
        neutralY[y]++;
        longestVertical[x] = Math.max(longestVertical[x], ++verticalRun[x]);
        longestHorizontal[y] = Math.max(longestHorizontal[y], ++horizontalRun);
      } else {
        verticalRun[x] = 0;
        horizontalRun = 0;
      }
      if (r > 175 && g > 125 && b < g - 25 && r > g - 8) yellow[x]++;
      if (g > 175 && g > r + 10 && b > 100 && g > b + 8) green[x]++;
    }
  }
  // Gray grid lines can disappear at the dark-text threshold after WhatsApp compression.
  const rowMask = Uint32Array.from(darkY, (count, y) =>
    count >= width * 0.64 ||
    (neutralY[y] >= width * 0.3 && longestHorizontal[y] >= width * 0.25)
      ? 1
      : 0,
  );
  const columnMask = Uint32Array.from(darkX, (count, x) =>
    count >= height * 0.62 ||
    (neutralX[x] >= height * 0.45 && longestVertical[x] >= height * 0.3)
      ? 1
      : 0,
  );
  const rows = boundaries(rowMask, 1);
  const lines = boundaries(columnMask, 1);
  const bands: Bounds[] = [];
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] - lines[i - 1] > width * 0.075)
      bands.push({ start: lines[i - 1] + 2, end: lines[i] - 1 });
  }
  if (bands.length === 4 && rows.length >= 3)
    return { width, height, bands, rows };

  const startOfTint = (counts: Uint32Array) =>
    counts.findIndex(
      (count, x) => count >= height * 0.3 && counts[x + 5] >= height * 0.3,
    );
  const quality = startOfTint(yellow),
    price = startOfTint(green);
  if (
    quality > width * 0.25 &&
    price > quality + width * 0.09 &&
    price < width * 0.92
  ) {
    const brandEnd = lines.find((x) => x > width * 0.075 && x < quality * 0.65);
    return {
      width,
      height,
      bands: [
        ...(brandEnd === undefined
          ? [{ start: 0, end: quality }]
          : [
              { start: 0, end: brandEnd },
              { start: brandEnd + 2, end: quality },
            ]),
        { start: quality, end: price },
        { start: price, end: width },
      ],
      rows: brandEnd === undefined ? [] : rows,
    };
  }
  return { width, height, bands: [], rows: [] };
}

async function readLines(
  worker: Worker,
  bytes: Buffer,
  band: Bounds,
  height: number,
  rowRules: number[],
  mode: PSM,
  threshold = 0,
): Promise<Line[]> {
  const width = band.end - band.start;
  const scale = height <= 1700 ? 2 : 1;
  const margin = 14;
  const gray = await sharp(bytes)
    .extract({ left: band.start, top: 0, width, height })
    .greyscale()
    .raw()
    .toBuffer();
  if (rowRules.length) {
    // Detected table borders can leave a thin vertical remnant inside a crop.
    // Erase only continuous edge columns, preserving strokes within the text.
    const edge = Math.min(4, Math.floor(width / 2));
    for (let x = 0; x < width; x++) {
      if (x >= edge && x < width - edge) continue;
      let dark = 0;
      for (let y = 0; y < height; y++) if (gray[y * width + x] < 220) dark++;
      if (dark < height * 0.65) continue;
      for (let y = 0; y < height; y++) gray[y * width + x] = 255;
    }
  }
  for (const y of rowRules) {
    gray.fill(255, Math.max(0, y - 2) * width, Math.min(height, y + 3) * width);
  }
  if (threshold)
    for (let y = 0; y < height; y++) {
      const cutoff =
        threshold < 0 ? backgroundCutoff(gray, width, y) : threshold;
      for (let i = y * width; i < (y + 1) * width; i++)
        gray[i] = gray[i] < cutoff ? 0 : 255;
    }
  const clean = await sharp(gray, { raw: { width, height, channels: 1 } })
    .resize(width * scale, height * scale)
    .extend({
      top: margin,
      bottom: margin,
      left: margin,
      right: margin,
      background: "white",
    })
    .png()
    .toBuffer();
  await worker.setParameters({
    tessedit_pageseg_mode: mode,
    user_defined_dpi: "160",
  });
  const { data } = await worker.recognize(clean, {}, { tsv: true });
  const lines = new Map<
    string,
    { words: string[]; top: number; bottom: number; confidence: number }
  >();
  for (const line of (data.tsv || "").split(/\r?\n/).slice(1)) {
    const [
      level,
      page,
      block,
      paragraph,
      row,
      _word,
      _left,
      top,
      _width,
      size,
      confidence,
      text,
    ] = line.split("\t");
    if (level !== "5" || !text?.trim()) continue;
    const key = [page, block, paragraph, row].join("/");
    const start = (+top - margin) / scale;
    const end = (+top + +size - margin) / scale;
    const entry = lines.get(key) || {
      words: [],
      top: start,
      bottom: end,
      confidence: 100,
    };
    entry.words.push(text.trim());
    entry.top = Math.min(entry.top, start);
    entry.bottom = Math.max(entry.bottom, end);
    entry.confidence = Math.min(entry.confidence, +confidence);
    lines.set(key, entry);
  }
  return [...lines.values()]
    .map((line) => ({
      text: line.words.join(" "),
      center: (line.top + line.bottom) / 2,
      top: line.top,
      bottom: line.bottom,
      confidence: line.confidence,
    }))
    .sort((left, right) => left.center - right.center);
}

async function readQualityCells(
  worker: Worker,
  bytes: Buffer,
  bounds: Bounds,
  prices: Line[],
  height: number,
) {
  if (!prices.length) return [];
  const width = bounds.end - bounds.start;
  const gray = await sharp(bytes)
    .extract({ left: bounds.start, top: 0, width, height })
    .greyscale()
    .raw()
    .toBuffer();
  const known: Line[] = [];
  for (let offset = 0; offset < prices.length; offset += 50) {
    const group = prices.slice(offset, offset + 50);
    const padding = 16;
    const slot = 44;
    const sheetWidth = width + padding * 2;
    const sheetHeight = slot * group.length;
    const sheet = Buffer.alloc(sheetWidth * sheetHeight, 255);
    for (const [index, price] of group.entries()) {
      const start = Math.max(0, Math.floor(price.top) - 3);
      const end = Math.min(
        height,
        Math.ceil(price.bottom) + 4,
        start + slot - 8,
      );
      for (let y = start; y < end; y++) {
        const cutoff = backgroundCutoff(gray, width, y);
        for (let x = 0; x < width; x++) {
          const value = gray[y * width + x];
          sheet[(index * slot + 4 + y - start) * sheetWidth + x + padding] =
            value < cutoff ? value : 255;
        }
      }
    }
    const image = await sharp(sheet, {
      raw: { width: sheetWidth, height: sheetHeight, channels: 1 },
    })
      .png()
      .toBuffer();
    const reading = await readLines(
      worker,
      image,
      { start: 0, end: sheetWidth },
      sheetHeight,
      [],
      PSM.SPARSE_TEXT,
    );
    for (const [index, price] of group.entries()) {
      const lines = reading.filter(
        (line) => Math.floor(line.center / slot) === index,
      );
      const text = lines.map((line) => line.text).join(" ");
      if (text)
        known.push({
          ...price,
          text,
          confidence: Math.min(...lines.map((line) => line.confidence)),
        });
    }
  }
  return known;
}

function joinCell(
  lines: Line[],
  kind: "model" | "brand" | "quality" | "price",
) {
  if (kind === "model") {
    if (lines.length === 2 && /^[a-z]$/i.test(lines[1].text))
      return lines[0].text + lines[1].text;
    return lines.map((line) => line.text).join(" ");
  }
  return lines
    .map((line) => line.text)
    .join(" ")
    .replace(/\bInfin\s+ix\b/gi, "Infinix")
    .replace(/\bM\s+arco\b/gi, "Marco");
}

function tableRows(
  { rows, width, height }: Awaited<ReturnType<typeof layout>>,
  columns: Line[][],
  status: AnnouncedState,
): Reading[] {
  const [brand, models, quality, prices] =
    columns.length === 4 ? columns : [[], ...columns];
  let rowBounds = rows.length
    ? rows.slice(1).map((end, index) => ({ start: rows[index], end }))
    : [];
  if (rows.length && rows[0] > 10)
    rowBounds.unshift({ start: 0, end: rows[0] });
  if (rows.length && rows.at(-1)! < height - 12)
    rowBounds.push({ start: rows.at(-1)!, end: height });
  if (!rows.length) {
    // Any detected row in any column gets a review slot, including a row without an amount.
    const centers: number[] = [];
    const separation = Math.max(3, Math.min(8, height / 150));
    for (const line of [...prices, ...models].sort(
      (a, b) => a.center - b.center,
    )) {
      if (
        !centers.some((center) => Math.abs(center - line.center) < separation)
      )
        centers.push(line.center);
    }
    rowBounds = centers.map((center, index) => ({
      start: index
        ? (center + centers[index - 1]) / 2
        : Math.max(0, center - separation),
      end:
        index < centers.length - 1
          ? (center + centers[index + 1]) / 2
          : Math.min(height, center + separation + 1),
    }));
  }
  const result: Reading[] = [];
  for (const { start, end } of rowBounds) {
    const [brandCell, modelCell, qualityCell, priceCell] = [
      brand,
      models,
      quality,
      prices,
    ].map((list) =>
      list.filter((line) => line.center >= start && line.center < end),
    );
    const printedModel = joinCell(modelCell, "model").replace(
      !brand.length ? /^\d{1,3}\s+(?=\S)/ : /$^/,
      "",
    );
    const model = printedModel.replace(
      /\b((?:Redmi\s+)?Note\s+\d{1,2})([45]G)\b/gi,
      "$1 $2",
    );
    const qualityText = joinCell(qualityCell, "quality");
    const price = joinCell(priceCell, "price");
    const brandText = joinCell(brandCell, "brand");
    const source = [brandText, printedModel, qualityText, price]
      .filter(Boolean)
      .join(" | ");
    if (
      /^(?:\d+\s+)?(?:MODELO|PANTALLA)\b/.test(normalizeLabel(model)) &&
      /CALIDAD|PRECIO/i.test(`${qualityText} ${price}`)
    )
      continue;
    if (!source && (!rows.length || end - start < 18 || start === 0)) continue;
    if (!qualityText && !price && /^\d{1,3}$/.test(model)) continue;
    const warnings: string[] = [];
    if (!model) warnings.push("No se pudo leer el modelo de esta fila.");
    if (
      (!qualityText && status === "infer") ||
      (qualityText && !knownQuality.test(qualityText)) ||
      qualityCell.some((line) => line.needsQualityCheck)
    )
      warnings.push("Comprueba la calidad y el marco de esta fila.");
    if (
      (!price && status === "infer") ||
      (price && !priceFromText(price)) ||
      priceCell.some((line) => line.needsPriceCheck)
    )
      warnings.push(
        "Comprueba el importe y la moneda directamente en la captura.",
      );
    if ([...brandCell, ...modelCell].some(({ confidence }) => confidence < 73))
      warnings.push(
        "Hay caracteres dudosos en esta fila. Compáralos con la captura.",
      );
    if (
      /[¢€®©]/.test(model) ||
      /\b[45]9\s*\/\s*[45]9\b|\b[45]G\d\b/i.test(model)
    )
      warnings.push(
        "Comprueba los caracteres de los códigos de compatibilidad o de la versión.",
      );
    if (
      !rows.length &&
      model.includes("/") &&
      /(?:\b\d+\s*[Gg]\/\s*\d+[Gg]\b|\/[A-Za-z]{1,3}\b)/.test(model)
    )
      warnings.push(
        "Comprueba las abreviaturas y compatibilidades de esta fila.",
      );
    const top = Math.max(0, Math.floor(start));
    result.push({
      brand: brandText || inferBrand(model),
      models: model,
      quality: qualityText,
      price,
      status,
      source,
      warnings,
      region: {
        left: 0,
        top,
        width,
        height: Math.max(1, Math.ceil(end) - top),
      },
    });
  }
  return result;
}

export async function readCapture(
  bytes: Buffer,
  status: AnnouncedState = "infer",
) {
  const geometry = await layout(bytes);
  const language = path.join(
    process.cwd(),
    "node_modules",
    "@tesseract.js-data",
    "eng",
    "4.0.0_best_int",
  );
  const worker = await createWorker(
    "eng",
    OEM.LSTM_ONLY,
    { langPath: language, cacheMethod: "none" },
    { load_system_dawg: "0", load_freq_dawg: "0" },
  );
  try {
    if (geometry.bands.length) {
      const columns: Line[][] = [];
      for (const [index, band] of geometry.bands.entries()) {
        const color = index >= geometry.bands.length - 2;
        const mode =
          geometry.rows.length && geometry.rows.length < 5
            ? PSM.SPARSE_TEXT
            : PSM.SINGLE_BLOCK;
        const adaptiveQuality =
          !geometry.rows.length && index === geometry.bands.length - 2;
        const primary = await readLines(
          worker,
          bytes,
          band,
          geometry.height,
          geometry.rows,
          mode,
          adaptiveQuality ? -1 : color ? 133 : 0,
        );
        if (index !== geometry.bands.length - 1) {
          columns.push(primary);
          continue;
        }
        const secondary = await readLines(
          worker,
          bytes,
          band,
          geometry.height,
          geometry.rows,
          mode,
          100,
        );
        columns.push(
          primary.map((line) => {
            const other = secondary.find(
              (item) => Math.abs(item.center - line.center) < 6,
            );
            const amount = priceFromText(line.text);
            const check = other && priceFromText(other.text);
            if (
              amount &&
              check &&
              amount.cents === check.cents &&
              amount.currency === check.currency
            )
              return line;
            return {
              ...(!amount && check ? other : line),
              needsPriceCheck: true,
            };
          }),
        );
      }
      if (!geometry.rows.length) {
        const qualityIndex = geometry.bands.length - 2;
        const previous = columns[qualityIndex];
        const extra = await readQualityCells(
          worker,
          bytes,
          geometry.bands[qualityIndex],
          columns.at(-1)!,
          geometry.height,
        );
        for (const line of extra) {
          const existing = previous.findIndex(
            (item) => Math.abs(item.center - line.center) < 8,
          );
          if (existing < 0) previous.push(line);
          else if (
            knownQuality.test(line.text) &&
            !knownQuality.test(previous[existing].text)
          )
            previous[existing] = { ...line, needsQualityCheck: true };
          else if (
            knownQuality.test(line.text) &&
            normalizeLabel(line.text) !==
              normalizeLabel(previous[existing].text)
          )
            previous[existing] = {
              ...previous[existing],
              needsQualityCheck: true,
            };
        }
      }
      return tableRows(geometry, columns, status);
    }
    const lines = await readLines(
      worker,
      bytes,
      { start: 0, end: geometry.width },
      geometry.height,
      [],
      PSM.AUTO,
    );
    const rows: Reading[] = [];
    const parsed = parseMessage(lines.map((line) => line.text).join("\n"));
    for (const row of parsed) {
      const line = lines.find(({ text }) => text === row.source);
      const top = Math.max(0, Math.floor(line?.top || 0) - 4);
      const end = Math.min(
        geometry.height,
        Math.ceil(line?.bottom || geometry.height) + 4,
      );
      rows.push({
        ...row,
        status: row.status === "infer" ? status : row.status,
        warnings: [...row.warnings, "Comprueba la fila con la captura."],
        region: {
          left: 0,
          top,
          width: geometry.width,
          height: Math.max(1, end - top),
        },
      });
    }
    return rows;
  } finally {
    await worker.terminate();
  }
}
