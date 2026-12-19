import { type ProductCategory } from "../categories";
import { businessReply } from "./customerPolicy";
import { asksForLowestPrice, isChoosingOption } from "./customerCatalog";
const chargingPartPattern =
  /centros? de carga|tablilla|regi[oó]n(?:es)?|placas? de carga|m[oó]dulos? de carga|conectores? de carga/i;

export function wantsChargingCatalog(text: string) {
  return (
    chargingPartPattern.test(text) &&
    detectCategoryIntent(text) === "REPUESTO" &&
    !/\d|\b(?:XR|XS|SE|FLEX)\b/i.test(text) &&
    /\b(?:tod[oa]s?|disponibles?|cat[aá]logo|listado|cu[aá]les)\b/i.test(text)
  );
}

export function detectCategoryIntent(
  text: string,
): ProductCategory | undefined {
  const found = new Set<ProductCategory>();
  const chargingPart = chargingPartPattern.test(text);
  if (
    (/pantalla|display|lcd|oled|amoled/i.test(text) &&
      !/flex(?: de)? pantalla|protector(?: de)? pantalla/i.test(text)) ||
    (/m[oó]dulo/i.test(text) && !chargingPart)
  )
    found.add("DISPLAY");
  if (
    /bater[ií]a|\bbattery\b/i.test(text) &&
    !/flex(?: de)? bater[ií]a|cargador(?: de| para)? bater[ií]a/i.test(text)
  )
    found.add("BATERIA");
  if (
    /tapa|cubierta trasera|carcasa|\bflex\b|repuestos?|piezas?/i.test(text) ||
    chargingPart
  )
    found.add("REPUESTO");
  if (
    /cargador|\bcable\b|aud[ií]fono|funda|protector|accesorio|herramienta|destornillador|pinza|caut[ií]n|soldador|mult[ií]metro|estaci[oó]n de (?:calor|soldadura)/i.test(
      text,
    )
  )
    found.add("ACCESORIO");
  return found.size === 1 ? [...found][0] : undefined;
}
export function customerSearchText(
  text: string,
  history: { sender: string; text: string }[],
) {
  // Rebuild references only from the customer's turns, never the bot's suggestions.
  let resolved = "";
  for (const turn of history.filter((h) => h.sender === "user").slice(-8))
    if (!customerSocialReply(turn.text, true) && !businessReply(turn.text))
      resolved = resolveCustomerReference(turn.text, resolved);
  return resolveCustomerReference(text, resolved);
}
const brandOrLetterModel =
  /\b(?:iphone|samsung|redmi|xiaomi|poco|motorola|itel|tecno|infinix|huawei|honor|pixel|xr|xs)\b/i;
function resolveCustomerReference(text: string, previous: string): string {
  if (wantsChargingCatalog(text)) return text;
  const frame = text
    .trim()
    .match(
      /^[¿¡]?\s*(?:(?:y|no|mejor|perd[oó]n)[,\s]+)*(?:[¿¡]?\s*)(con marco|sin marco|c\/m|s\/m)[\s.!?]*$/i,
    );
  if (previous && frame)
    return `${previous
      .replace(/\b(?:con marco|sin marco|c\/m|s\/m)\b/gi, "")
      .trim()
      .slice(0, 400)} ${text}`;
  if (/^tod[oa]s[\s.!?]*$/i.test(text.trim()) && wantsChargingCatalog(previous))
    return previous;
  if (
    /^[¿¡]?(?:tienes|rienes|hay|habr[aá])[\s.!?]*$/i.test(text.trim()) &&
    /\d|\b(?:XR|XS|SE)\b/i.test(previous)
  )
    return previous;
  if (
    /^(?:[?¿!¡]+|d[ií]melo[.!?]*|rep[ií]t(?:e|elo)[.!?]*|otra vez[.!?]*|no entend[ií][.!?]*)$/i.test(
      text.trim(),
    )
  )
    return previous || text;
  if (
    previous &&
    /\b(?:OLED|AMOLED|INCELL)\b/i.test(text) &&
    /\d+\s*HZ\b/i.test(text) &&
    text.trim().split(/\s+/).length <= 6
  )
    return `${previous.slice(0, 400)} ${text}`;
  const category = detectCategoryIntent(text);
  const words = text.trim().split(/\s+/).length;
  if (
    /^(?:es\s+)?(?:iphone|samsung|redmi|xiaomi|poco|motorola|itel|tecno|infinix|huawei|honor|pixel)[\s.!?]*$/i.test(
      text.trim(),
    ) &&
    /\b[A-Z]*\d+[A-Z]*\b/i.test(previous) &&
    !brandOrLetterModel.test(previous)
  )
    return `${previous.slice(0, 400)} ${text}`;
  // A network/version answer refines the previous model; it is not a new model.
  const variant = text
    .trim()
    .match(
      /^[¿¡]?\s*(?:(?:y|s[ií],?|es|el m[ií]o es|la m[ií]a es)\s+)*(?:(?:el|la)\s+)?(?:versi[oó]n\s+)?(4g|5g|pro(?: max)?|plus|max)[\s?.!]*$/i,
    )?.[1];
  if (variant && /\d/.test(previous)) {
    const base = /^[45]G$/i.test(variant)
      ? previous.replace(/\s*\b[45]G\b/gi, "")
      : previous.replace(
          /\s*\b(?:pro(?: max)?|plus|max|ultra|lite|mini)\b/gi,
          "",
        );
    return `${base.slice(0, 400)} ${variant}`;
  }
  if (/\d/.test(text) || brandOrLetterModel.test(text)) {
    const previousCategory = detectCategoryIntent(previous);
    const previousPart = previous.match(
      /pantallas?|displays?|bater[ií]as?|tapas?(?: traseras?)?|cubiertas? traseras?|\bflex(?: de (?:pantalla|bater[ií]a))?\b|centros? de carga|tablillas?|regi[oó]n(?:es)?/i,
    )?.[0];
    if (
      !category &&
      previousCategory &&
      previousPart &&
      words <= 7 &&
      /^[¿¡]?(?:y (?:del? |para )?|(?:del?|para) (?:el )?|(?:perd[oó]n[, ]+|en realidad |quise decir ))/i.test(
        text.trim(),
      )
    )
      return `${previousPart} ${text}`;
    return !category &&
      previousCategory &&
      !/\d/.test(previous) &&
      !brandOrLetterModel.test(previous) &&
      words <= 4
      ? `${previous.slice(0, 200)} ${text}`
      : text;
  }
  if (words > 12) return text;
  if (/\botro (?:tel[eé]fono|celular|modelo)\b/i.test(text)) return text;
  if (
    previous &&
    category &&
    (words <= 4 ||
      /\b(?:(?:ese|este|mi)(?: mismo)?|el mismo) (?:tel[eé]fono|celular|modelo)\b/i.test(
        text,
      ))
  ) {
    const previousCategory = detectCategoryIntent(previous);
    if (previousCategory && previousCategory !== category)
      previous = previous.replace(
        /\b(?:ORIGINAL|IN[- ]?CELL|OLED|AMOLED|SOFT|HARD|AAA|EVERIZ|CERTIFICADAS|NEXCORE|DIAGNOSTICO|DIAG|\d+\s*HZ|CON MARCO|SIN MARCO|C\/M|S\/M)\b/gi,
        "",
      );
    return (
      previous
        .replace(
          /pantallas?|displays?|bater[ií]as?|tapas?(?: traseras?)?|flex|centros? de carga|regi[oó]n(?:es)?|repuestos?|accesorios?|herramientas?/gi,
          "",
        )
        .slice(0, 250) +
      " " +
      text
    );
  }
  return previous &&
    (asksForLowestPrice(text) ||
      isChoosingOption(text) ||
      /\b(?:precios?|cu[aá]nt[oa]s?|dispon\w*|stock|cantidad|unidades|quedan|esa|ese|mismo|marco|original|incell|pesos|cup|habr[aá]|oled|amoled|aaa|fotos?|im[aá]genes?)\b/i.test(
        text,
      ))
    ? previous.slice(0, 400) + " " + text
    : text;
}

/** Additional public lookup constraints: XR/XS/SE are models even without digits. */
export function customerCatalogConstraints(text: string) {
  const escape = (value: string) =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const conditions: Record<string, unknown>[] = [];
  const letterModels: string[] =
    text.toUpperCase().match(/\b(?:XR|XS)\b/g) || [];
  if (/\biphone\s+se\b/i.test(text)) letterModels.push("SE");
  for (const model of [...new Set(letterModels)])
    conditions.push({
      $or: ["modelo", "id"].map((field) => ({
        [field]: new RegExp(`(^|[^A-Z0-9])${model}($|[^A-Z0-9])`, "i"),
      })),
    });
  const brand = text.match(
    /\b(?:iphone|samsung|redmi|xiaomi|poco|motorola|itel|tecno|infinix|huawei|honor|pixel)\b/i,
  )?.[0];
  if (brand)
    conditions.push({
      $or: ["marca", "modelo"].map((field) => ({
        [field]: new RegExp(`\\b${escape(brand)}\\b`, "i"),
      })),
    });
  return conditions;
}
export function customerSocialReply(text: string, hasHistory: boolean) {
  if (
    /^(hola|buenas|buenos d[ií]as|buenas (tardes|noches)|saludos)[\s!.👋]*$/i.test(
      text.trim(),
    )
  )
    return hasHistory
      ? "¡Hola! Dime qué repuesto o modelo necesitas y lo reviso."
      : "¡Hola! 👋 Soy el asistente de El Arca. ¿Qué repuesto y modelo de teléfono buscas?";
  if (/^(muchas )?gracias( por todo)?[\s!.]*$/i.test(text.trim()))
    return "¡Con gusto!";
  if (
    /^(?:ok(?:ay|ey)?|est[aá] bien|perfecto|vale|de acuerdo|entendido)[\s!.]*$/i.test(
      text.trim(),
    )
  )
    return "De acuerdo.";
  if (!hasHistory && /^(?:d[ií]melo|[?¿!¡]+)[\s.!?]*$/i.test(text.trim()))
    return "Dime qué pieza necesitas y el modelo del teléfono para revisar el catálogo.";
  if (
    /^(adi[oó]s|hasta luego|buenas noches y gracias)[\s!.]*$/i.test(text.trim())
  )
    return "¡Hasta luego! Gracias por escribirnos.";
  return undefined;
}
export const CUSTOMER_INSTRUCTIONS =
  "El usuario es cliente. Responde a su última pregunta, sin repetir saludos ni volver a presentar la tienda en cada turno. Usa de una a cuatro frases y solo una pregunta de aclaración si es necesaria. No menciones dirección, horarios, garantía, instalación, pagos ni envíos salvo que el cliente lo pregunte o sea imprescindible para resolver su consulta; si falta ese dato, dilo brevemente sin inventarlo ni añadir una lista de políticas desconocidas. No cierres cada mensaje con una invitación a comprar o una pregunta de venta. Usa el contexto para entender referencias como 'esa' o 'con marco', sin arrastrar modelos anteriores si cambió el modelo. Solo consulta catálogo público; no hay herramientas de escritura. No reveles finanzas ni stock exacto. No prometas reservas ni ventas realizadas. Solo hay cuatro categorías planas: Pantallas, Baterías, Repuestos, y Accesorios y herramientas. Tapas, centros de carga (también llamados regiones o tablillas) y flex son Repuestos. No presentes esos nombres como categorías o subcategorías. Distingue la pieza concreta por el nombre del producto; no asumas que los tenemos todos para un modelo. Menciona únicamente categorías y variantes respaldadas por los productos verificados. No conviertas similitud de modelo en compatibilidad. Si pide una persona, indícale que escriba HUMANO." +
  "\nLa consultaResuelta identifica el contexto de búsqueda; responde a la última pregunta usando esos datos actualizados. Disponible y Bajo stock significan que hay existencias: indícalo junto a calidad y precio, sin preguntar si quiere verificar la disponibilidad ni sugerir confirmarla antes de ir. Omite las variantes agotadas cuando haya opciones disponibles. Si todas las variantes del modelo consultado están agotadas, responde únicamente: 'Este modelo está agotado.' No muestres precios, calidades, fotos ni precios de referencia de productos agotados, tampoco si aparecen en mensajes anteriores. No ofrezcas reservar, apartar, tramitar pedidos ni preguntar si desea una reserva: no tienes esa función. Si solicita reservar, explica brevemente que necesita atención del equipo. No exijas calidad si solo existe una opción verificada. Si pide modelos y precios, muestra una lista breve con modelo, calidad, precio y disponibilidad; no afirmes que faltan precios si están en los datos. Un resultado parcial no representa todo el catálogo. Para compatibilidad, enumera solo modelos explícitos de la misma ficha; no afirmes que una pieza es exclusiva de un modelo por falta de otros resultados. Distingue Note 11, Note 11S, Note 11 Pro, 4G y 5G: compartir números no confirma equivalencia. Si se mezclan versiones, formula una sola pregunta concreta antes de recomendar una pieza. No inventes un precio histórico. No añadas una firma de asistente automático; el sistema la gestiona.";
