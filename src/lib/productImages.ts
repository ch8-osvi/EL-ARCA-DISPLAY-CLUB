/** Only server-issued identifiers are accepted; no arbitrary external image URLs. */
export const PRODUCT_IMAGE_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const MAX_PRODUCT_IMAGE_BYTES = 3 * 1024 * 1024;
export const PRODUCT_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;
export function validProductImageId(value: unknown): value is string {
  return typeof value === "string" && PRODUCT_IMAGE_ID.test(value);
}
export function productImageUrl(
  id: unknown,
  size: "thumb" | "image" = "thumb",
) {
  return validProductImageId(id)
    ? `/api/product-images/${id}/${size}`
    : undefined;
}
export function validateProductImageReference(value: unknown) {
  if (value !== null && !validProductImageId(value))
    throw new Error("Imagen de producto inválida");
}
