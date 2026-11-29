export const businessFields = {
  hours: "Horario",
  address: "Dirección",
  contact: "Contacto",
  warranty: "Garantía",
  delivery: "Entrega y envíos",
};
/** Customer-facing invitations cannot introduce a reservation feature we do not have. */
export function withoutReservationOffers(text: string) {
  const clean = text
    .split(/(?<=[.!?])\s+|\n+/)
    .filter((sentence) => {
      if (!/\b(?:reserv\w*|apart\w*)\b/i.test(sentence)) return true;
      return /\bno\s+(?:se\s+)?(?:pued\w*|podemos|es\s+posible|ofrec\w*|realiz\w*|reserv\w*|apart\w*)\b|reservas?\s+no\s+(?:est[aá]n|se|disponibles|habilitad)/i.test(
        sentence,
      );
    })
    .join("\n")
    .trim();
  return (
    clean ||
    "Las reservas no están habilitadas por este chat. Puedo ayudarte con productos, precios y disponibilidad."
  );
}
export function businessReply(text: string, info: Record<string, string> = {}) {
  const n = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (
    /\b(?:reservame|reservar|reserva|comprar|quiero comprar|hazme (?:una )?orden|hacer (?:un )?pedido|aparta|apartame)\b/.test(
      n,
    )
  )
    return "Por WhatsApp puedo orientarte sobre productos, precios y disponibilidad. Las órdenes y reservas no se realizan por este chat. Escribe HUMANO para consultar con el equipo.";
  if (
    /\b(?:antes|ayer|historico|tenia|costaba|cuando habia)\b/.test(n) &&
    /precio|cuanto|cost|val|habia/.test(n)
  )
    return "No dispongo de un historial de precios verificado para responder eso. Puedo consultar el precio actual del producto o puedes escribir HUMANO para revisarlo con el equipo.";
  const keys = new Set<string>();
  if (/horario|a que hora|cuando abren|cuando cierran/.test(n))
    keys.add("hours");
  if (
    /\b(?:direccion|ubicacion|donde (?:estan|queda|se encuentran)|(?:su|tu|el|del|al) local)\b/.test(
      n,
    )
  )
    keys.add("address");
  if (/garantia/.test(n)) keys.add("warranty");
  if (/domicilio|envio|entrega/.test(n)) keys.add("delivery");
  if (
    /\b(?:contacto|(?:telefono|numero) (?:de contacto|de (?:la tienda|ustedes)|del (?:local|negocio)))\b/.test(
      n,
    )
  )
    keys.add("contact");
  if (!keys.size) return;
  return [...keys]
    .map(
      (k) =>
        `${businessFields[k as keyof typeof businessFields]}: ${info[k]?.trim() || "sin información confirmada; escribe HUMANO para consultarlo con el equipo."}`,
    )
    .join("\n\n");
}
export function splitCustomerQueries(text: string) {
  const pieces = text
    .split(
      /\s*[,;\n]\s*|\s+y\s+(?=(?:de\s+)?(?:[a-z]*\d|iphone|samsung|redmi|xiaomi|motorola|poco|honor|huawei))/i,
    )
    .filter(Boolean);
  if (pieces.length < 2 || pieces.length > 8) return [];
  const withModel = pieces.filter(
    (p) =>
      /\b(?:[a-z]+\s*\d+[a-z]*|\d+[a-z]+|XR|XS)\b/i.test(p) &&
      !/^(?:x?\s*\d+\s*(?:unidades?|piezas?|uds?))$/i.test(p.trim()),
  );
  if (withModel.length < 2) return [];
  const piecePattern =
    /pantallas?|display|bater[ií]as?|tapas?|flex|centros? de carga/i;
  const category =
    pieces[0].match(piecePattern)?.[0] ||
    withModel[0].match(piecePattern)?.[0] ||
    "";
  const brand =
    withModel[0].match(
      /samsung|iphone|xiaomi|redmi|motorola|poco|huawei|honor/i,
    )?.[0] || "";
  return withModel.map((p) =>
    `${piecePattern.test(p) ? "" : category} ${/samsung|iphone|xiaomi|redmi|motorola|poco|huawei|honor/i.test(p) ? "" : brand} ${p}`.trim(),
  );
}
export function customerContext(text: string, resolved: string) {
  return {
    query: resolved.slice(0, 700),
    lastRequest: text.slice(0, 500),
    category: resolved.match(
      /pantalla|display|bater[ií]a|tapa|flex|accesorio|herramienta/i,
    )?.[0],
    models: resolved.match(/\b(?:[a-z]*\d+[a-z]*|XR|XS)\b/gi) || [],
    variants: resolved.match(/\b(?:pro|max|plus|ultra|lite|4g|5g)\b/gi) || [],
    qualities:
      resolved.match(
        /\b(?:original|incell|in-cell|oled|amoled|aaa|everiz|nexcore)\b/gi,
      ) || [],
    frame: /con marco|c\/m/i.test(resolved)
      ? "with"
      : /sin marco|s\/m/i.test(resolved)
        ? "without"
        : undefined,
    pendingClarification: !/\d|\bXR\b|\bXS\b/i.test(resolved)
      ? "model"
      : undefined,
    quantities: [
      ...text.matchAll(
        /\b(?:x\s*(\d{1,3})|(\d{1,3})\s*(?:unidades|piezas))\b/gi,
      ),
    ].map((m) => Number(m[1] || m[2])),
    updatedAt: new Date(),
  };
}
