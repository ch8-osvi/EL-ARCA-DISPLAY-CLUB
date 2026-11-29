import { productDisplayModel, productQuality } from "../categories";
import type { Action } from "./contracts";
const money = (n: number) =>
  n.toLocaleString("es-CU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const titles: Record<string, string> = {
  CREAR_ORDEN: "Venta propuesta",
  VENTA_RAPIDA: "Venta propuesta",
  ACTUALIZAR_PRECIO: "Cambio de precio",
  AJUSTAR_STOCK: "Ajuste de stock",
  ACTUALIZAR_CALIDAD: "Cambio de calidad",
  MARCAR_PAGADA: "Marcar orden PAGADA",
  MARCAR_PENDIENTE: "Marcar orden PENDIENTE",
  ANULAR_ORDEN: "Anular orden",
  ACTUALIZAR_TASA_CAMBIO: "Cambio de tasa",
  AGREGAR_PRODUCTO: "Agregar producto",
  AGREGAR_LOTE: "Agregar productos",
  OCULTAR_PRODUCTO: "Ocultar producto",
  OCULTAR_LOTE: "Ocultar productos",
  MODIFICAR_PRODUCTO: "Modificar producto",
  FUSIONAR_PRODUCTOS: "Fusionar productos",
};
const labels: Record<string, string> = {
  clientName: "Cliente",
  cliente: "Cliente",
  queryProducto: "Producto",
  modeloProducto: "Producto",
  queryPrincipal: "Producto principal",
  querySecundario: "Producto secundario",
  orderNumber: "Orden",
  nuevoPrecioUSD: "Nuevo precio USD",
  nuevoPrecio: "Nuevo precio USD",
  precio: "Precio USD",
  cantidadAgregada: "Variación de stock",
  cantidad: "Cantidad",
  stock: "Stock",
  nuevaCalidad: "Nueva calidad",
  calidad: "Calidad",
  marca: "Marca",
  modelo: "Modelo",
  nuevaMarca: "Nueva marca",
  nuevoModelo: "Nuevo modelo",
  motivo: "Motivo",
  notes: "Observaciones",
  moneda: "Moneda",
  currency: "Moneda",
  nuevaTasa: "Nueva tasa CUP por USD",
  categoria: "Categoría",
  pagado: "Estado",
  paid: "Estado",
};
export function proposalText(
  actions: Action[],
  products: any[],
  rate?: number,
) {
  const describe = (id: string) => {
    const p = products.find((x) => x.id === id);
    return p
      ? `${p.marca} ${productDisplayModel(p.modelo, p.categoria)} · ${productQuality(p.calidad)} (ref. ${p.id})`
      : id;
  };
  return actions
    .map((a, index) => {
      const p = a.payload;
      const heading = `*${index + 1}. ${titles[a.type] || "Operación propuesta"}*`;
      if (["CREAR_ORDEN", "VENTA_RAPIDA"].includes(a.type)) {
        const items =
          a.type === "CREAR_ORDEN"
            ? p.items
            : [{ productQuery: p.modeloProducto, qty: p.cantidad }];
        let total = 0;
        const lines = items.map((item: any, i: number) => {
          const product = products.find((x) => x.id === item.productQuery);
          if (!product)
            throw new Error(
              "Falta información de un producto de la propuesta.",
            );
          const price = item.precioOverride ?? product.precio;
          const subtotal = Math.round(price * item.qty * 100) / 100;
          total += subtotal;
          return `${i + 1}) ${describe(item.productQuery)}\n${item.qty} × ${money(price)} USD = ${money(subtotal)} USD`;
        });
        return `${heading}\nCliente: ${p.clientName || p.cliente}\nMoneda: ${p.currency || p.moneda} · Estado: ${(p.paid ?? p.pagado) ? "PAGADO" : "PENDIENTE"}\n\n${lines.join("\n\n")}\n\n*Total: ${money(total)} USD*${rate ? `\nEquivalente: ${money(total * rate)} CUP · Tasa: ${rate}` : ""}${p.notes ? `\nObservaciones: ${p.notes}` : ""}`;
      }
      const lines = Object.entries(p).map(([key, value]) => {
        if (key === "productos")
          return (value as any[])
            .map(
              (row, i) =>
                `${i + 1}) ${Object.entries(row)
                  .map(([k, v]) => `${labels[k] || k}: ${v}`)
                  .join(" · ")}`,
            )
            .join("\n");
        if (key === "queries")
          return (value as string[])
            .map((id, i) => `${i + 1}) ${describe(id)}`)
            .join("\n");
        const isProduct =
          /^(queryProducto|modeloProducto|queryPrincipal|querySecundario)$/.test(
            key,
          );
        return `${labels[key] || key}: ${isProduct ? describe(String(value)) : typeof value === "boolean" ? (value ? "PAGADO" : "PENDIENTE") : String(value)}`;
      });
      const old = products.find((x) => x.id === p.queryProducto);
      return `${heading}\n${lines.join("\n")}${old ? `\nAntes: ${money(old.precio)} USD · stock ${old.stock} · ${productQuality(old.calidad)}` : ""}`;
    })
    .join("\n\n");
}
/** Split only at complete lines; never silently remove proposal rows. */
export function proposalParts(text: string, size = 3200) {
  const parts: string[] = [];
  let part = "";
  const blocks = text
    .split("\n\n")
    .flatMap((block) => (block.length > size ? block.split("\n") : [block]));
  for (const block of blocks) {
    if (block.length > size)
      throw new Error(
        "Una sección de la propuesta es demasiado extensa. Divide el lote.",
      );
    if (part && part.length + block.length + 2 > size) {
      parts.push(part);
      part = "";
    }
    part += (part ? "\n\n" : "") + block;
  }
  if (part) parts.push(part);
  return parts.length > 1
    ? parts.map((p, i) => `*Parte ${i + 1}/${parts.length}*\n${p}`).join("\n\n")
    : text;
}
