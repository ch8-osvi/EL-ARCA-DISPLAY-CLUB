import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { ProductImage } from "@/lib/models/ProductImage";
import {
  imageStorageConfig,
  storeProductImage,
} from "@/lib/productImageStorage";
import {
  PRODUCT_IMAGE_TYPES,
  MAX_PRODUCT_IMAGE_BYTES,
} from "@/lib/productImages";
import { allowRequest } from "@/lib/security/limits";
export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  if (
    Number(req.headers.get("content-length")) >
    MAX_PRODUCT_IMAGE_BYTES + 65536
  )
    return Response.json({ error: "Imagen demasiado grande" }, { status: 413 });
  try {
    if (!imageStorageConfig())
      return Response.json(
        { error: "La subida de imágenes no está configurada" },
        { status: 503 },
      );
    if (!(await allowRequest("campaign-images", 20, 60)))
      return Response.json(
        { error: "Espera un minuto antes de subir otra imagen" },
        { status: 429 },
      );
    const form = await req.formData(),
      image = form.get("image");
    if (
      !(image instanceof File) ||
      !image.size ||
      image.size > MAX_PRODUCT_IMAGE_BYTES ||
      !PRODUCT_IMAGE_TYPES.includes(image.type as any)
    )
      return Response.json(
        { error: "Usa JPG, PNG, WebP o AVIF de hasta 3 MB" },
        { status: 400 },
      );
    await connect();
    const id = randomUUID();
    await storeProductImage(id, new Uint8Array(await image.arrayBuffer()));
    await ProductImage.updateOne(
      { _id: id },
      { $set: { purpose: "campaign" } },
    );
    return Response.json(
      { imageId: id },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      { error: "No se pudo guardar la imagen. Prueba con otra foto." },
      { status: 422 },
    );
  }
}
