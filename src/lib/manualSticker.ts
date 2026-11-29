import type { Product } from "./types";

const MANUAL_PREFIX = "sticker-manual:";

export function createManualSticker(text: string): Product {
  return {
    id: MANUAL_PREFIX + text,
    marca: "",
    modelo: text,
    calidad: "",
    precio: 0,
    stock: 0,
  };
}

export function isManualSticker(product: Product): boolean {
  return product.id.startsWith(MANUAL_PREFIX);
}
