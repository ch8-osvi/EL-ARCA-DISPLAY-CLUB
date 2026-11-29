import { randomUUID } from "node:crypto";
import { requireAdmin, sessionToken } from "@/lib/security/admin";
import { allowRequest } from "@/lib/security/limits";
import {
  imageStorageConfig,
  storeProductImage,
  ProductImageError,
} from "@/lib/productImageStorage";
import {
  MAX_PRODUCT_IMAGE_BYTES,
  PRODUCT_IMAGE_TYPES,
} from "@/lib/productImages";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function GET(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  return Response.json(
    { configured: !!imageStorageConfig() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(request: Request) {
  const denied = await requireAdmin(request);
  if (denied) return denied;
  if (
    Number(request.headers.get("content-length")) >
    MAX_PRODUCT_IMAGE_BYTES + 65536
  )
    return Response.json(
      { error: "La foto supera el tamaño permitido." },
      { status: 413 },
    );
  try {
    if (!imageStorageConfig())
      throw new ProductImageError(
        "La subida de imágenes todavía no está configurada.",
        503,
      );
    if (
      !(await allowRequest(
        `product-image:${sessionToken(request).slice(-32)}`,
        20,
        60,
      ))
    )
      return Response.json(
        { error: "Espera un minuto antes de subir otra foto." },
        { status: 429 },
      );
    const form = await request.formData();
    const image = form.get("image");
    if (image instanceof File && image.size > MAX_PRODUCT_IMAGE_BYTES)
      throw new ProductImageError("La foto supera el tamaño permitido.", 413);
    if (
      !(image instanceof File) ||
      !PRODUCT_IMAGE_TYPES.includes(
        image.type as (typeof PRODUCT_IMAGE_TYPES)[number],
      ) ||
      !image.size ||
      image.size > MAX_PRODUCT_IMAGE_BYTES
    )
      throw new ProductImageError(
        "Usa una imagen JPG, PNG, WebP o AVIF de hasta 3 MB.",
        422,
      );
    const imageId = randomUUID();
    await storeProductImage(imageId, new Uint8Array(await image.arrayBuffer()));
    return Response.json(
      { success: true, imageId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.warn("[Product image upload]", {
      name: error instanceof Error ? error.name : "unknown",
    });
    return Response.json(
      {
        error:
          error instanceof ProductImageError
            ? error.message
            : "No se pudo guardar la imagen. Revisa la conexión e inténtalo de nuevo.",
      },
      { status: error instanceof ProductImageError ? error.status : 503 },
    );
  }
}
