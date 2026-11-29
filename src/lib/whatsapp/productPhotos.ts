import { validProductImageId } from "../productImages";
import { productDisplayModel, productQuality } from "../categories";
import { roundCupPrice } from "../searchUtils";
export const wantsProductPhoto = (text: string) =>
  !/\b(?:sin\s+|no\s+(?:(?:me\s+)?(?:mandes|env[ií]es|muestres|quiero|necesito|hace\s+falta)\s+)?)(?:(?:la|las|una|unas)\s+)?(?:fotos?|im[aá]genes?|fotograf[ií]as?|foticos?)\b/i.test(
    text,
  ) && /\b(?:fotos?|im[aá]genes?|fotograf[ií]as?|foticos?)\b/i.test(text);
export function productPhotoSearch(text: string) {
  const rest = text
    .replace(
      /\b(?:fotos?|im[aá]genes?|fotograf[ií]as?|foticos?|m[aá]ndame|env[ií]ame|mu[eé]strame|puedes|mandar|enviar|mostrar|por favor)\b/gi,
      " ",
    )
    .trim();
  return /^(?:(?:y|la|las|una|unas|de|del|el|me|esa|ese|eso|quiero|necesito|su)\b|[\s¿?¡!.,])+$/i.test(
    rest,
  ) || !rest
    ? "esa"
    : rest;
}
export function photoCaption(
  product: {
    marca: string;
    modelo: string;
    calidad: string;
    categoria?: unknown;
    precio: number;
    stock: number;
  },
  rate?: number,
) {
  if (!(product.stock > 0)) return undefined;
  const label =
    `${product.marca} ${productDisplayModel(product.modelo, product.categoria)} · ${productQuality(product.calidad)}`.replace(
      /[*_`~\r\n]/g,
      " ",
    );
  const cup = roundCupPrice(product.precio, rate);
  const body = `*${label}*\n*Disponible* · *${product.precio.toLocaleString("es-CU")} USD*${Number.isFinite(cup) ? ` / *${cup.toLocaleString("es-CU")} CUP*` : ""}`;
  return body.length <= 1024 ? body : undefined;
}
export function requestedProductImage(
  products: any[],
  text: string,
  rate?: number,
) {
  products = products.filter((product) => product.stock > 0);
  if (!wantsProductPhoto(text) || products.length !== 1) return;
  const p = products[0],
    caption = photoCaption(p, rate);
  return validProductImageId(p.imageId) && caption
    ? { imageId: p.imageId, productId: p.id, caption }
    : undefined;
}
