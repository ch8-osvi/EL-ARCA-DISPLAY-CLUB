import {
  catalogProduct,
  productCategory,
  productDisplayModel,
} from "./categories";
import { validProductImageId } from "./productImages";
import type { Product } from "./types";
export function safeStorageGet(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function safeStorageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
/** Cached JSON is untrusted and must never crash the catalog during a network failure. */
export function readCatalogCache(
  raw: string | null,
  includeEmpty = false,
): Product[] {
  try {
    const rows = JSON.parse(raw || "[]");
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, 10000).flatMap((p): Product[] => {
      if (
        !p ||
        typeof p !== "object" ||
        ["id", "marca", "modelo", "calidad"].some(
          (key) =>
            typeof p[key] !== "string" ||
            !p[key].trim() ||
            p[key].length > (key === "modelo" ? 2000 : 200),
        ) ||
        !Number.isFinite(p.precio) ||
        p.precio < 0 ||
        !Number.isSafeInteger(p.stock) ||
        p.stock < 0 ||
        (!includeEmpty && p.stock === 0) ||
        p.isHidden
      )
        return [];
      try {
        const categoria = productCategory(p.categoria);
        return [
          catalogProduct({
            id: p.id,
            marca: p.marca,
            modelo: productDisplayModel(p.modelo, p.categoria),
            calidad: p.calidad,
            categoria,
            precio: p.precio,
            stock: p.stock,
            ...(validProductImageId(p.imageId) ? { imageId: p.imageId } : {}),
            ...(typeof p.createdAt === "string"
              ? { createdAt: p.createdAt }
              : {}),
            ...(typeof p.updatedAt === "string"
              ? { updatedAt: p.updatedAt }
              : {}),
            isTopSeller: p.isTopSeller === true,
            salesCount:
              Number.isSafeInteger(p.salesCount) && p.salesCount >= 0
                ? p.salesCount
                : 0,
          }),
        ];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
}
