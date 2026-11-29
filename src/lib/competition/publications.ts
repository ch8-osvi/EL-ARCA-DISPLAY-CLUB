export const currencies = ["USD", "CUP"] as const;
export type Currency = (typeof currencies)[number];
export const announcedStates = [
  "infer",
  "available",
  "sold-out",
  "ask",
  "order",
] as const;
export type AnnouncedState = (typeof announcedStates)[number];
export type Availability = Exclude<AnnouncedState, "infer"> | "unlisted";
export const stateLabel: Record<Availability, string> = {
  available: "Disponible según publicación",
  "sold-out": "Agotado",
  ask: "Por consultar",
  order: "Por encargo",
  unlisted: "No listado",
};

export type Region = {
  left: number;
  top: number;
  width: number;
  height: number;
};
export type RowInput = {
  brand: string;
  models: string;
  quality: string;
  price: string;
  status: AnnouncedState;
};
export type DraftRow = RowInput & {
  id: string;
  partId: string;
  source: string;
  region?: Region;
  warnings: string[];
  reviewed: boolean;
  omitReason?: string;
  remember?: boolean;
  readModels?: string;
  targetKey?: string;
};
export type Offer = {
  key: string;
  brand: string;
  models: string;
  aliases: string[];
  quality: string;
  frame: "with" | "without" | "unknown";
  prices: Partial<Record<Currency, number>>;
  status: Availability;
  date: string;
  publicationId: string;
  rowIds: string[];
};
export type PriceChange = {
  currency: Currency;
  before: number | null;
  after: number;
  direction: "new" | "up" | "down" | "same";
};
export type Change = {
  key: string;
  before: Offer | null;
  after: Offer;
  prices: PriceChange[];
  event:
    | "new"
    | "sold-out"
    | "restocked"
    | "relisted"
    | "unlisted"
    | "status"
    | "observed";
};

export const normalizeLabel = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, " ");

export function priceFromText(value: string, defaultCurrency?: Currency) {
  const raw = normalizeLabel(value)
    .replace(/US\s*\$/g, "USD ")
    .replace(/\s*\$$/, "");
  const match = raw.match(
    /^(?:(USD|CUP)\s*)?\$?\s*(\d[\d., ]*)\s*(USD|CUP|MN|DOLARES?|PESOS?)?\s*$/,
  );
  if (!match) return null;
  const explicit = match[1] || match[3];
  const currency = ["CUP", "MN", "PESO", "PESOS"].includes(explicit)
    ? "CUP"
    : explicit
      ? "USD"
      : defaultCurrency;
  if (!currency || (match[1] && match[3] && !match[3].startsWith(match[1])))
    return null;
  const number = match[2].trim();
  let digits: string;
  let decimals = "";
  const split = number.match(/^(.*?)[.,](\d{1,2})$/);
  if (split) [, digits, decimals] = split;
  else digits = number;
  if (!/^\d+$|^\d{1,3}([,. ]\d{3})+$/.test(digits)) return null;
  const cents =
    Number(digits.replace(/\D/g, "")) * 100 + Number(decimals.padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100_000_000
    ? { cents, currency }
    : null;
}

export function modelAliases(models: string) {
  // Apply only the unambiguous pair of radio-version suffixes to the same base model.
  const expanded = models.replace(
    /([^/=;\n]+?)\s*(4G|5G)\s*\/\s*(4G|5G)\b/gi,
    (_, base: string, first: string, second: string) =>
      `${base.trim()} ${first} / ${base.trim()} ${second}`,
  );
  const aliases = expanded
    .replace(/^\s*\d+[.)]\s+/, "")
    .split(
      /\s*[=/;]\s*|\r?\n|(?<=\+)\s+(?=(?:TECN[O0]|INFINIX|ITEL|ZTE|REDMI|POCO|SAMSUNG|HUAWEI|HONOR|XIAOMI|MOTOROLA)\s)/i,
    )
    .map((value) => value.trim().replace(/^\)\s*/, ""))
    .filter(Boolean);
  const unique = new Map<string, string>();
  for (const value of aliases) unique.set(normalizeLabel(value), value);
  return [...unique.values()];
}

export function variant(quality: string) {
  const key = normalizeLabel(quality);
  const withFrame = /\bCON\s+MARCO\b|\bC\s*\/\s*M\b/;
  const withoutFrame = /\bSIN\s+MARCO\b|\bS\s*\/\s*M\b/;
  const frame = withFrame.test(key)
    ? "with"
    : withoutFrame.test(key)
      ? "without"
      : "unknown";
  return {
    frame: frame as Offer["frame"],
    qualityKey: key
      .replace(withFrame, "")
      .replace(withoutFrame, "")
      .replace(/\bIN[ -]CELL\b/g, "INCELL")
      .trim(),
  };
}

export function statusFromText(text: string): AnnouncedState {
  const cleaned = normalizeLabel(text);
  if (
    /\bMODELOS?\s+(?:EN\s+FALTA|AGOTADOS?)\b|\b(?:NO DISPONIBLES?|SIN STOCK|AGOTADOS?)\b/.test(
      cleaned,
    )
  )
    return "sold-out";
  if (/\bPOR (?:ENCARGO|PEDIDO)\b/.test(cleaned)) return "order";
  if (/\bPOR CONSULTAR\b|\bCONSULTAR DISPONIBILIDAD\b/.test(cleaned))
    return "ask";
  if (
    /\bDISPONIBLES?\b|\bVOLVIO A ENTRAR\b|\bREPUESTOS EN STOCK\b/.test(cleaned)
  )
    return "available";
  return "infer";
}

export function inferBrand(model: string) {
  const labels = modelAliases(model)
    .map(
      (alias) =>
        alias.match(
          /^(Samsung|Huawei|Honor|iPhone|Apple|Xiaomi|Redmi|Poco|Infinix|Tecno|Itel|ZTE|Motorola|Realme|Oppo|Vivo|Nokia)(?=\b|\d)/i,
        )?.[1],
    )
    .map((brand) => (brand ? normalizeLabel(brand) : ""));
  return labels[0] && labels.every((label) => label === labels[0])
    ? labels[0]
    : "";
}

function offerKey(brand: string, aliases: string[], quality: string) {
  const { frame, qualityKey } = variant(quality);
  return JSON.stringify([
    normalizeLabel(brand),
    aliases.map(normalizeLabel).sort(),
    qualityKey,
    frame,
  ]);
}

function matchingVariants(row: RowInput, aliases: string[], offers: Offer[]) {
  const brand = normalizeLabel(row.brand);
  const modelKeys = new Set(aliases.map(normalizeLabel));
  const { frame, qualityKey } = variant(row.quality);
  return offers.filter((offer) => {
    const existing = variant(offer.quality);
    return (
      (!brand ||
        !offer.brand ||
        normalizeLabel(offer.brand) === brand ||
        offer.aliases.some(
          (model) => normalizeLabel(inferBrand(model)) === brand,
        )) &&
      (!qualityKey || existing.qualityKey === qualityKey) &&
      (frame === "unknown" || frame === existing.frame) &&
      offer.aliases.some((model) => modelKeys.has(normalizeLabel(model)))
    );
  });
}

export function evaluatePublication({
  rows,
  previous,
  date,
  publicationId,
  complete,
  historical,
  currency,
}: {
  rows: DraftRow[];
  previous: Offer[];
  date: string;
  publicationId: string;
  complete: boolean;
  historical: boolean;
  currency?: Currency;
}) {
  const prior = new Map(previous.map((offer) => [offer.key, offer]));
  const candidates = new Map<
    string,
    { offer: Offer; applied: Partial<Record<Currency, number>> }
  >();
  const issues: Record<string, string[]> = {};
  const targets: Record<string, Offer[]> = {};
  const observed = new Set<string>();
  let protectAbsences = false;

  for (const row of rows) {
    const aliases = modelAliases(row.models);
    const key = offerKey(row.brand, aliases, row.quality);
    const price = row.price ? priceFromText(row.price, currency) : null;
    const status =
      row.status === "infer" ? (price ? "available" : null) : row.status;
    const evidenceIssue = !row.reviewed ? row.warnings : [];
    const variants = matchingVariants(row, aliases, previous);
    const statusNotice =
      status === "sold-out" ||
      status === "ask" ||
      status === "order" ||
      (row.status === "available" && !row.quality);
    const chosen =
      statusNotice && row.targetKey
        ? variants.find((offer) => offer.key === row.targetKey)
        : undefined;
    const uncertainTarget =
      variants.length > 1 ||
      (variants.length === 1 && !!row.brand && !variants[0].brand);
    const ambiguous = statusNotice && uncertainTarget && !chosen;
    if (statusNotice && uncertainTarget) targets[row.id] = variants;
    const before =
      chosen ||
      prior.get(key) ||
      (statusNotice && variants.length === 1 ? variants[0] : undefined);
    const warnings = [...evidenceIssue];
    if (!aliases.length) warnings.push("Falta el modelo o código.");
    if (!row.brand && !before && !row.reviewed)
      warnings.push("Confirma la marca publicada o deja indicado que falta.");
    if (row.price && !price)
      warnings.push("Confirma el importe exacto y su moneda USD o CUP.");
    if (!status) warnings.push("Indica el precio o el estado publicado.");
    if (ambiguous) {
      warnings.push("Selecciona la variante a la que se refiere el aviso.");
    }
    if (row.omitReason || warnings.length || !status) {
      for (const match of variants) observed.add(match.key);
      if (before) observed.add(before.key);
      if (!aliases.length || (row.omitReason && !before && !variants.length))
        protectAbsences = true;
      if (!row.omitReason) issues[row.id] = [...new Set(warnings)];
      continue;
    }

    const resolvedKey = before?.key || key;
    observed.add(resolvedKey);
    const current = candidates.get(resolvedKey);
    if (current) {
      const conflict =
        price &&
        current.applied[price.currency] !== undefined &&
        current.applied[price.currency] !== price.cents;
      if (conflict || current.offer.status !== status) {
        const message = conflict
          ? "Esta oferta tiene dos precios en la misma moneda."
          : "La publicación incluye dos estados para la misma oferta.";
        for (const id of [...current.offer.rowIds, row.id])
          issues[id] = [message];
      }
      current.offer.rowIds.push(row.id);
      if (price) {
        current.applied[price.currency] = price.cents;
        current.offer.prices[price.currency] = price.cents;
      }
      continue;
    }
    candidates.set(resolvedKey, {
      applied: price ? { [price.currency]: price.cents } : {},
      offer: {
        key: resolvedKey,
        brand: before ? before.brand : row.brand,
        models: before?.models || row.models,
        aliases: before?.aliases || aliases,
        quality: before ? before.quality : row.quality,
        frame: before?.frame || variant(row.quality).frame,
        prices: {
          ...before?.prices,
          ...(price ? { [price.currency]: price.cents } : {}),
        },
        status,
        date,
        publicationId,
        rowIds: [row.id],
      },
    });
  }

  const changes: Change[] = [];
  for (const { offer, applied } of candidates.values()) {
    if (offer.rowIds.some((id) => issues[id])) continue;
    const before = prior.get(offer.key) || null;
    const prices: PriceChange[] = [];
    for (const currency of currencies) {
      const after = applied[currency];
      if (after === undefined) continue;
      const old = before?.prices[currency] ?? null;
      const direction =
        historical || old === null
          ? "new"
          : old === after
            ? "same"
            : after > old
              ? "up"
              : "down";
      prices.push({
        currency,
        before: historical ? null : old,
        after,
        direction,
      });
    }
    const event = !before
      ? "new"
      : before.status === "sold-out" && offer.status === "available"
        ? "restocked"
        : before.status === "unlisted" && offer.status === "available"
          ? "relisted"
          : before.status !== offer.status && offer.status === "sold-out"
            ? "sold-out"
            : before.status !== offer.status
              ? "status"
              : "observed";
    changes.push({
      key: offer.key,
      before: historical ? null : before,
      after: offer,
      prices,
      event: historical ? "observed" : event,
    });
  }
  if (
    complete &&
    !historical &&
    !protectAbsences &&
    !Object.keys(issues).length
  ) {
    for (const before of previous) {
      if (observed.has(before.key) || before.status === "unlisted") continue;
      changes.push({
        key: before.key,
        before,
        after: {
          ...before,
          status: "unlisted",
          date,
          publicationId,
          rowIds: [],
        },
        prices: [],
        event: "unlisted",
      });
    }
  }
  return { changes, issues, targets, protectAbsences, historical };
}

export function comparableVariant(
  offer: Offer,
  query: string,
  currency: Currency,
) {
  const target = normalizeLabel(query);
  const matches = offer.aliases.filter((model) =>
    normalizeLabel(model).includes(target),
  );
  const exact = matches.find((model) => normalizeLabel(model) === target);
  const model = exact || (matches.length === 1 ? matches[0] : null);
  const { frame, qualityKey } = variant(offer.quality);
  const brand =
    model && ((!offer.brand.includes(",") && offer.brand) || inferBrand(model));
  return model &&
    brand &&
    qualityKey &&
    frame !== "unknown" &&
    offer.prices[currency] !== undefined
    ? JSON.stringify([
        normalizeLabel(brand),
        normalizeLabel(model),
        qualityKey,
        frame,
        currency,
      ])
    : null;
}
