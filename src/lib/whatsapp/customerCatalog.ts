import { productDisplayModel, productQuality } from "../categories";
import { roundCupPrice } from "../searchUtils";
export type CustomerProduct = {
  id: string;
  marca: string;
  modelo: string;
  calidad: string;
  precio: number;
  stock: number;
  categoria?: unknown;
};
export function normalizeCustomerQuery(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\b(REDMI)\s*NOTE(?=\s|\d)/g, "$1 NOTE")
    .replace(/\b(REDMI|IPHONE|POCO|NOTE|GALAXY)(?=\d)/g, "$1 ")
    .replace(/\bRED\s+MI\b/g, "REDMI")
    .replace(/\bREALMI\b/g, "REALME")
    .replace(/\bRM\b/g, "REDMI")
    .replace(/\bSM[-\s]+(?=[A-Z]\d)/g, "SAMSUNG ")
    .replace(/\b(?:SAM|SM)\b/g, "SAMSUNG")
    .replace(/\b(?:IP|IPH)\b/g, "IPHONE")
    .replace(/\b([A-Z])\s+(\d{1,3})\b/g, "$1$2")
    .replace(
      /\b([A-Z]\d{1,3})\s+([A-Z])(?=\s*(?:$|[?.!,]|ORIGINAL\b|INCELL\b|OLED\b|AMOLED\b|CON\b|SIN\b))/g,
      "$1$2",
    )
    .replace(/\b(\d{1,3})\s+([ACGISE])\b/g, "$1$2")
    .replace(/\b(\d+)\s+HZ\b/g, "$1HZ");
}
const variants = /\b(?:PRO|PLUS|MAX|ULTRA|LITE|MINI|4G|5G)\b/g;
function modelRequest(text: string) {
  const normalized = normalizeCustomerQuery(text);
  const codes = [
    ...new Set(
      (normalized.match(/\b(?:[A-Z]*\d+[A-Z]*|XR|XS)\b/g) || []).filter(
        (code) => !/^\d+HZ$|^[45]G$/.test(code),
      ),
    ),
  ];
  if (/\bIPHONE\s+SE\b/.test(normalized)) codes.push("SE");
  return {
    normalized,
    codes,
    variants: [...new Set(normalized.match(variants) || [])],
  };
}
function matchingAlias(model: string, text: string) {
  const query = modelRequest(text);
  if (query.codes.length !== 1) return undefined;
  const code = query.codes[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return model.split(/\s*\/\s*/).find((part) => {
    const alias = normalizeCustomerQuery(part);
    if (!new RegExp(`(^|[^A-Z0-9])${code}($|[^A-Z0-9])`).test(alias))
      return false;
    if (/\bNOTE\b/.test(query.normalized) !== /\bNOTE\b/.test(alias))
      return false;
    const actual = [...new Set(alias.match(variants) || [])];
    return (
      actual.length === query.variants.length &&
      query.variants.every((v) => actual.includes(v))
    );
  });
}
/** Never combine a number from one compatibility alias with Pro/4G from another. */
export function filterCustomerModelVariants<T extends CustomerProduct>(
  products: T[],
  text: string,
): T[] {
  const query = modelRequest(text);
  const explicitFrame = /\bCON MARCO\b|\bC\/?M\b/.test(query.normalized);
  const withoutFrame = /\bSIN MARCO\b|\bS\/?M\b/.test(query.normalized);
  const qualities = [
    "ORIGINAL",
    "INCELL",
    "OLED",
    "AMOLED",
    "AAA",
    "EVERIZ",
    "NEXCORE",
    "120HZ",
  ].filter((q) =>
    new RegExp(`\\b${q}\\b`).test(
      query.normalized.replace(/IN[- ]CELL/g, "INCELL"),
    ),
  );
  return products.filter((product) => {
    if (
      query.codes.length === 1 &&
      matchingAlias(product.modelo, text) === undefined
    )
      return false;
    const quality = normalizeCustomerQuery(productQuality(product.calidad));
    const framed = /\bC\/?M\b|\bCON MARCO\b/.test(quality);
    if ((explicitFrame && !framed) || (withoutFrame && framed)) return false;
    return qualities.every((q) => new RegExp(`\\b${q}\\b`).test(quality));
  });
}
/** Facts for simple quotes are rendered by the server; the model handles other questions. */
export function customerCatalogReply(
  text: string,
  search: string,
  products: CustomerProduct[],
  rate?: number,
) {
  const request = modelRequest(search);
  const normalized = normalizeCustomerQuery(text);
  if (
    !products.length &&
    request.codes.length === 1 &&
    /\bIPHONE\b/.test(request.normalized) &&
    /\bBATERIAS?\b/.test(request.normalized)
  )
    return "No encontré una batería que coincida con ese modelo en el catálogo. Si quieres que el equipo lo revise, escribe HUMANO.";
  if (!products.length)
    return request.codes.length ||
      /PRECIO|TIENES|DISPON|PANTALLA|DISPLAY|BATERIA|REPUESTO|ACCESORIO|PIEZA|LIGA|PAQUETE|FLEX|TAPA|CARGA|HERRAMIENTA/.test(
        normalized,
      )
      ? "No encontré una coincidencia verificada para esa consulta. ¿Puedes confirmar el modelo exacto, su versión y la pieza que necesitas?"
      : undefined;
  products = products.filter((product) => product.stock > 0);
  if (!products.length) return "Este modelo está agotado.";
  const browse =
    request.codes.length === 0 &&
    /MODELOS|CATALOGO|OPCIONES|TIENES|DISPON|PANTALLAS|BATERIAS/.test(
      normalized,
    );
  if (request.codes.length !== 1 && !browse) return undefined;
  const retry =
    /^[?¿!¡]+$/.test(text.trim()) ||
    /^(?:DIMELO|REPITELO|OTRA VEZ)[.!?]*$/.test(normalized.trim());
  const compatible = /COMPATIB|SIRVE PARA|FUNCIONA EN/.test(normalized);
  const choosing = isChoosingOption(text);
  const cheapest = asksForLowestPrice(text) && request.codes.length === 1;
  const exactQuantity =
    /CUANT[OA]S?\s+(?:UNIDADES|PIEZAS)|CANTIDAD|STOCK EXACTO/.test(normalized);
  if (
    !retry &&
    !compatible &&
    !exactQuantity &&
    !choosing &&
    !cheapest &&
    ((!/PRECIO|CUANTO|CUESTA|TIENES|\bHAY\b|HABRA|DISPON|PANTALLA|DISPLAY|BATERIA|\bMARCO\b|ORIGINAL|INCELL|OLED|AMOLED/.test(
      normalized,
    ) &&
      normalized.trim().split(/\s+/).length > 6) ||
      /COMO |INSTAL|GARANTIA|HORARIO|DIRECCION|ENVIO|RESERV|REPAR|DIFERENCIA|SIGNIFICA|EXPLICA|QUE ES |MEJOR|RECOMIEND|CONVIEN|POR QUE|TENIA|ANTES|CUANDO|AYER|HISTOR/.test(
        normalized,
      ))
  )
    return undefined;
  const brands = [...new Set(products.map((p) => p.marca))];
  if (brands.length > 1 && !browse)
    return `Encontré coincidencias en ${brands.join(" y ")}. ¿De qué marca es el teléfono?`;
  if (exactQuantity)
    return "Hay disponibilidad para ese modelo. Para confirmar una cantidad concreta, escribe HUMANO y el equipo podrá revisarla.";
  if (compatible) {
    if (products.length !== 1) return undefined;
    return `La ficha de ${products[0].marca} en calidad ${productQuality(products[0].calidad)} indica estos modelos compatibles: ${productDisplayModel(products[0].modelo, products[0].categoria)}.`;
  }
  if (cheapest) {
    const minimum = Math.min(...products.map((product) => product.precio));
    products = products.filter((product) => product.precio === minimum);
  }
  const lines = products.slice(0, 5).map((product) => {
    const alias =
      matchingAlias(product.modelo, search) ||
      productDisplayModel(product.modelo, product.categoria);
    const model = normalizeCustomerQuery(alias).includes(
      normalizeCustomerQuery(product.marca),
    )
      ? alias
      : `${product.marca} ${alias}`;
    const price = `${product.precio.toLocaleString("es-CU", { maximumFractionDigits: 2 })} USD`;
    const cup = roundCupPrice(product.precio, rate);
    const availability =
      product.stock <= 2 ? "Disponible · bajo stock" : "Disponible";
    const label = `${model} · ${productQuality(product.calidad)}`
      .replace(/[*_`~\r\n]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return `*${label}*\n*${availability}* · *${price}*${Number.isFinite(cup) ? ` / *${cup.toLocaleString("es-CU")} CUP*` : ""}`;
  });
  const result =
    lines.length === 1
      ? lines[0]
      : lines.map((line) => `• ${line}`).join("\n\n");
  if (cheapest)
    return (
      "Al menor precio entre las opciones verificadas para ese modelo:\n" +
      result
    );
  if (choosing && products.length > 1)
    return (
      result + "\n\n¿Quieres la de menor precio o buscas una calidad concreta?"
    );
  return browse || products.length > 5
    ? `${result}\n\nEstas son hasta cinco coincidencias verificadas de una consulta parcial. Indica el modelo y la pieza para afinar la búsqueda.`
    : result;
}

export function asksForLowestPrice(text: string) {
  const query = normalizeCustomerQuery(text);
  return (
    !/\b(?:NO|NI|PERO|EXCEPTO)\b/.test(query) &&
    /\b(?:MAS (?:BARAT[AO]|ECONOMIC[AO])|MENOR PRECIO|(?:QUIERO|BUSCO|PREFIERO) AHORRAR|GASTAR LO MENOS POSIBLE)\b/.test(
      query,
    )
  );
}

/** A choice among the references just discussed, distinct from repair or installation advice. */
export function isChoosingOption(text: string) {
  return /^(?:DE (?:ESAS|ESTAS)(?: OPCIONES)?[, ]+)?[¿ ]*(?:CUAL (?:ME (?:RECOMIENDAS|CONVIENE)|ELEGIRIAS)|QUE OPCION ME RECOMIENDAS)[?!. ]*$/.test(
    normalizeCustomerQuery(text).trim(),
  );
}
