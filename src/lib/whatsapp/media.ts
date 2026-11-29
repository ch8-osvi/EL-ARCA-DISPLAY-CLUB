import sharp from "sharp";
import { BotOutbound } from "../models/BotState";
import { Product } from "../models/Product";
import { ProductImage } from "../models/ProductImage";
import { readProductImage } from "../productImageStorage";
import { WhatsAppLog } from "../models/WhatsAppLog";
export const mediaEnabled = () =>
  process.env.WHATSAPP_MEDIA_ENABLED !== "false";
export class MediaUnavailable extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function outboundImage(message: any) {
  if (!mediaEnabled()) throw new MediaUnavailable(410, "Imágenes desactivadas");
  if (
    !message?.imageId ||
    !(await ProductImage.exists({ _id: message.imageId }))
  )
    throw new MediaUnavailable(404, "Imagen no disponible");
  if (message.origin === "service") {
    const product = await Product.findOne({
      id: message.productId,
      isHidden: false,
    })
      .select("imageId")
      .lean();
    if (!product) throw new MediaUnavailable(403, "Referencia no pública");
    if (product.imageId !== message.imageId)
      throw new MediaUnavailable(410, "Imagen retirada de la referencia");
  }
  let object;
  try {
    object = await readProductImage(message.imageId, "image");
  } catch (e: any) {
    if (e.$metadata?.httpStatusCode === 404 || e.name === "NoSuchKey")
      throw new MediaUnavailable(404, "Imagen no disponible");
    throw e;
  }
  if (!object.Body || Number(object.ContentLength) > 3 * 1024 * 1024)
    throw new MediaUnavailable(422, "Imagen inválida");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of object.Body as any) {
    size += chunk.length;
    if (size > 3 * 1024 * 1024)
      throw new MediaUnavailable(422, "Imagen demasiado grande");
    chunks.push(Buffer.from(chunk));
  }
  try {
    const bytes = await sharp(Buffer.concat(chunks), {
      limitInputPixels: 25000000,
    })
      .rotate()
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85 })
      .toBuffer();
    if (bytes.length > 3 * 1024 * 1024) throw new Error();
    return bytes;
  } catch {
    throw new MediaUnavailable(422, "No se pudo preparar la imagen");
  }
}
export async function fallbackPhoto(id: string) {
  const message = await BotOutbound.findOne({
    _id: id,
    status: "sending",
    origin: "service",
    kind: "image",
  }).lean();
  if (!message) return false;
  await BotOutbound.updateOne(
    { _id: id, status: "sending", origin: "service" },
    { $set: { kind: "text" }, $unset: { imageId: 1, mediaToken: 1 } },
  );
  await WhatsAppLog.updateMany({ outboundId: id }, { $unset: { imageId: 1 } });
  return true;
}
