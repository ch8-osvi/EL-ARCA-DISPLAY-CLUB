import { MAX_PRODUCT_IMAGE_BYTES, PRODUCT_IMAGE_TYPES } from "./productImages";
/** Resize locally before upload, keeping mobile bandwidth and the server body small. */
export async function prepareProductImage(file: File): Promise<Blob> {
  if (
    !PRODUCT_IMAGE_TYPES.includes(
      file.type as (typeof PRODUCT_IMAGE_TYPES)[number],
    ) ||
    !file.size ||
    file.size > 20 * 1024 * 1024
  )
    throw new Error(
      "Selecciona una foto JPG, PNG, WebP o AVIF de hasta 20 MB.",
    );
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const ratio = Math.min(
      1,
      1200 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No se pudo preparar la imagen.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.84),
    );
    if (!blob || blob.size > MAX_PRODUCT_IMAGE_BYTES)
      throw new Error("La foto es demasiado grande. Selecciona otra imagen.");
    return blob;
  } catch (error) {
    throw new Error(
      error instanceof Error && error.message.includes("foto")
        ? error.message
        : "No se pudo abrir la foto. Prueba con una imagen JPG, PNG o WebP.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
