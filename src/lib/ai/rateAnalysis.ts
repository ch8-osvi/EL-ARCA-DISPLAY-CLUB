import { getElToqueHistory, getElToqueRate } from "@/lib/eltoque";
import { dayKey } from "@/lib/eltoqueValidation";
import { Product } from "@/lib/models/Product";
import { roundCupPrice } from "@/lib/searchUtils";

function change(before: number, after: number) {
  const delta = after - before;
  return (
    (delta > 0 ? "+" : "") +
    delta.toFixed(2) +
    " CUP (" +
    ((100 * delta) / before).toFixed(2) +
    " %)"
  );
}

export async function rateAnalysis(message: string, active?: number | null) {
  const q = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (!/\b(tasa|dolar|el\s*toque)\b/.test(q)) return null;
  const impact =
    /catalogo|precios/.test(q) && /impact|ajust|cambi|afect|simul|vari/.test(q);
  const period = q.match(/\b(\d+)\s*dias?\b/);
  const days = period
    ? Number(period[1])
    : /trimestre|tres meses|3 meses/.test(q)
      ? 90
      : /\bmes\b/.test(q)
        ? 30
        : /semana/.test(q)
          ? 7
          : undefined;
  if (!impact && days === undefined && !/el\s*toque|diferencia|compar/.test(q))
    return null;
  try {
    if (!impact && days !== undefined) {
      if (![7, 30, 90].includes(days)) return "Puedo comparar 7, 30 o 90 días.";
      const rows = await getElToqueHistory();
      const end = rows[rows.length - 1];
      const start =
        end &&
        rows.find(
          (r) => r.date === dayKey(new Date(end.date + "T12:00:00Z"), days),
        );
      if (!start || end.date < dayKey(new Date(), 1))
        return "Faltan datos para comparar " + days + " días de elTOQUE.";
      return (
        "USD en elTOQUE, " +
        days +
        " días. Del " +
        start.date +
        " (" +
        start.rate +
        " CUP) al " +
        end.date +
        " (" +
        end.rate +
        " CUP), variación de " +
        change(start.rate, end.rate) +
        "."
      );
    }
    const ref = await getElToqueRate();
    if (!ref.success || ref.stale || ref.warning)
      return "No hay una referencia de elTOQUE verificada y vigente. La tasa activa se mantiene.";
    const summary =
      "elTOQUE " + ref.rate + " CUP/USD (" + ref.providerDate + "). ";
    if (!active) return summary + "No hay tasa activa para comparar.";
    const comparison =
      summary +
      "Tasa activa " +
      active +
      " CUP/USD. Diferencia al usar elTOQUE " +
      change(active, ref.rate) +
      ".";
    if (!impact) return comparison;
    const products = await Product.find({ isHidden: false, stock: { $gt: 0 } })
      .select("precio -_id")
      .lean();
    let up = 0,
      down = 0,
      total = 0;
    for (const p of products) {
      const delta =
        roundCupPrice(p.precio, ref.rate) - roundCupPrice(p.precio, active);
      if (delta > 0) up++;
      if (delta < 0) down++;
      total += delta;
    }
    return (
      comparison +
      " Simulación sin aplicar cambios. De " +
      products.length +
      " productos visibles con stock, " +
      up +
      " subirían y " +
      down +
      " bajarían. Cambio medio por producto tras redondear a centenas: " +
      (total / (products.length || 1)).toFixed(2) +
      " CUP."
    );
  } catch {
    return "No pude verificar los datos de la tasa. No se aplicaron cambios.";
  }
}
