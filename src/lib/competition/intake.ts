import {
  inferBrand,
  normalizeLabel,
  statusFromText,
  type AnnouncedState,
  type Region,
  type RowInput,
} from "./publications";

export type Reading = RowInput & {
  source: string;
  warnings: string[];
  region?: Region;
};

const qualityPattern =
  /\b(?:ORIGINAL|IN[\s-]?CELL|OLED|AMOLED|IPS|TFT|LCD|AAA|SERVICE\s+PACK)\b(?:\s*(?:[CS]\s*\/\s*M\b|(?:CON|SIN)\s+MARCO\b))?/gi;
const currencyPattern = "USD|CU[Pp]|MN|D[ÓO]LARES?|PESOS?";
const amount = "\\d+(?:[.,]\\d{3})*(?:[.,]\\d{1,2})?";
const explicitPrice = new RegExp(
  `(?:US\\s*\\$|USD\\s*|CUP\\s*|\\$\\s*)${amount}(?:\\s*(?:${currencyPattern})\\b)?|\\b${amount}\\s*(?:(?:${currencyPattern})\\b|\\$)`,
  "gi",
);
const otherPart =
  /^(?:BATER[IÍ]AS?|TAPAS?|FLEX(?:ES)?|FUNDAS?|CARGADORES?|ACCESORIOS|CONECTORES)\b/i;

function cleanChatLine(raw: string) {
  return raw
    .replace(/^\s*\[[^\]]*\d[^\]]*\]\s*[^:]{0,70}:\s*/, "")
    .replace(
      /^\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[ap]\.\s*m\.)?\s*-\s*[^:]{1,70}:\s*/i,
      "",
    )
    .replace(/^[\s*•▶►✅❌🔴🟢⚠️📌📱🔥-]+/u, "")
    .replace(/[\s*_]+$/g, "")
    .trim();
}

function headingStatus(line: string): AnnouncedState {
  const cleaned = normalizeLabel(line)
    .replace(/[^A-Z\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return /^(?:AVISO )?(?:MODELOS? (?:EN FALTA|AGOTADOS?|DISPONIBLES?)|AGOTADOS?|DISPONIBLES?|LISTA DE MODELOS DISPONIBLES|NUEVA LISTA|LISTADO DE PRECIOS)$/.test(
    cleaned,
  )
    ? statusFromText(cleaned) === "infer"
      ? "available"
      : statusFromText(cleaned)
    : "infer";
}

export function attachmentStatus(text: string): AnnouncedState {
  const headings = new Set(
    text
      .split(/\r?\n/)
      .map((line) => headingStatus(cleanChatLine(line)))
      .filter((status) => status !== "infer"),
  );
  return headings.size === 1 ? [...headings][0] : "infer";
}

export function parseMessage(text: string, attached = false): Reading[] {
  const rows: Reading[] = [];
  let status: AnnouncedState = "infer";
  let brand = "";
  let headingQuality = "";
  let headingCurrency = "";
  let displaySection = true;
  for (const source of text.split(/\r?\n/)) {
    const line = cleanChatLine(source);
    if (!line) continue;
    const splitHeading = line.match(/^(.*?):\s*(.+)$/);
    const scoped = headingStatus(splitHeading?.[1] || line);
    if (scoped !== "infer") {
      status = scoped;
      headingQuality = "";
      if (!splitHeading) continue;
    }
    const body = scoped !== "infer" && splitHeading ? splitHeading[2] : line;
    if (/^(?:DISPLAYS?|PANTALLAS?)\s*:?$/i.test(body)) {
      displaySection = true;
      continue;
    }
    if (
      otherPart.test(body) &&
      (!body.includes(":") || body.endsWith(":")) &&
      !/\d/.test(body)
    ) {
      displaySection = false;
      continue;
    }
    const brandHeading = body.replace(/:$/, "");
    const brandName = inferBrand(brandHeading);
    if (brandName && normalizeLabel(brandHeading) === brandName) {
      brand = brandHeading;
      headingQuality = "";
      continue;
    }
    if (/^(?:PRECIOS? (?:EN )?)?(?:USD|CUP)\s*:?$/i.test(body)) {
      headingCurrency = body.match(/USD|CUP/i)![0].toUpperCase();
      continue;
    }
    const qualities = [...body.matchAll(qualityPattern)];
    const quality = qualities[0]?.[0] || headingQuality;
    if (
      qualities.length === 1 &&
      normalizeLabel(body.replace(/:$/, "")) === normalizeLabel(quality)
    ) {
      headingQuality = quality;
      continue;
    }
    if (
      /^(?:MARCA\s+)?MODELO\s+CALIDAD\s+PRECIO\b/i.test(body) ||
      /^(?:<multimedia omitido>|imagen adjunta|foto adjunta|imagen|foto)$/i.test(
        body,
      )
    )
      continue;

    const cells = body.split(/\t+|\s*\|\s*/).map((cell) => cell.trim());
    const listedBrand = cells.length >= 4 ? cells[cells.length - 4] : "";
    const explicit = [...body.matchAll(explicitPrice)];
    const rowStatus = statusFromText(body);
    const plainPrice =
      !explicit.length && (quality || /\s[-–—:]\s/.test(body))
        ? body.match(/(?:\s[-–—:]\s*|\s)(\d+(?:[.,]\d{1,2})?)\s*$/)
        : null;
    const rawPrice =
      cells.length >= 3 && /\d/.test(cells.at(-1) || "")
        ? cells.at(-1)!
        : explicit[0]?.[0] || plainPrice?.[1] || "";
    let models = cells.length >= 3 ? cells[cells.length - 3] : body;
    if (cells.length < 3) {
      if (rawPrice)
        models = models
          .slice(0, explicit[0]?.index ?? plainPrice?.index)
          .trim();
      models = models
        .replace(qualityPattern, "")
        .replace(
          /\b(?:AGOTADOS?|EN FALTA|SIN STOCK|NO DISPONIBLES?|POR CONSULTAR|CONSULTAR DISPONIBILIDAD|POR ENCARGO|POR PEDIDO|VOLVI[ÓO] A ENTRAR|REPUESTOS EN STOCK|DISPONIBLES?)\b/gi,
          "",
        )
        .replace(/^[\s:;–—=|-]+|[\s:;–—=|-]+$/g, "")
        .trim();
    }
    const warnings: string[] = [];
    if (!displaySection || otherPart.test(body))
      warnings.push("Comprueba que esta fila corresponda a un display.");
    if (!rawPrice && rowStatus === "infer" && status === "infer")
      warnings.push("Revisa si esta línea es una oferta o un comentario.");
    if (explicit.length > 1 || qualities.length > 1)
      warnings.push(
        "Hay varios precios o calidades en una línea. Comprueba si son ofertas distintas.",
      );
    if (!models && !rawPrice && !quality) continue;
    if (
      attached &&
      /^\s*(?:\S+\s+){0,3}(?:adjunt[oa]s?|capturas?|fotos?|im[aá]genes?)\s*[.:]?$/i.test(
        body,
      ) &&
      !rawPrice
    )
      continue;
    const state =
      rowStatus !== "infer"
        ? rowStatus
        : status === "available" && !rawPrice
          ? "infer"
          : status;
    const price =
      plainPrice && headingCurrency
        ? `${rawPrice} ${headingCurrency}`
        : rawPrice;
    rows.push({
      brand: listedBrand || inferBrand(models) || brand,
      models,
      quality: cells.length >= 3 ? cells[cells.length - 2] : quality,
      price,
      status: state,
      source: source.trim(),
      warnings,
    });
  }
  return rows;
}
