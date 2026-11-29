export const NEW_ARRIVAL_DAYS = 14;
export const LOW_STOCK_THRESHOLD = 2;

/** One public status per product: top seller, then new arrival, then low stock. */
export function getProductBadges(
  product: {
    stock: number;
    isTopSeller?: boolean;
    createdAt?: string | Date;
  },
  now = Date.now(),
) {
  const available = Number.isSafeInteger(product.stock) && product.stock > 0;
  const created = product.createdAt
    ? new Date(product.createdAt).getTime()
    : NaN;
  const age = now - created;
  const isTopSeller = available && product.isTopSeller === true;
  const isNewArrival =
    available &&
    !isTopSeller &&
    Number.isFinite(age) &&
    age >= 0 &&
    age < NEW_ARRIVAL_DAYS * 86400000;
  return {
    isTopSeller,
    isLowStock:
      available &&
      !isTopSeller &&
      !isNewArrival &&
      product.stock <= LOW_STOCK_THRESHOLD,
    isNewArrival,
  };
}

/** Shared quality colors for public cards, tables, inventory and POS. */
export function getQualityBadgeClass(quality: string) {
  const q = quality.toUpperCase();
  if (q.includes("C/M") || q.includes("MARCO")) return "badge-cm";
  if (q.includes("ORIGINAL")) return "badge-original";
  if (q.includes("INCELL")) return "badge-incell";
  if (q.includes("OLED") || /\bNEXCORE\b/.test(q)) return "badge-oled";
  return "badge-other";
}
