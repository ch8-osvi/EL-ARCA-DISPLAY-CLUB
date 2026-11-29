import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import sharp from "sharp";
import { ProductImage } from "./models/ProductImage";
export class ProductImageError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export function imageStorageConfig() {
  const accessKeyId =
    process.env.S3_ACCESS_KEY || process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey =
    process.env.S3_SECRET_ACCESS_KEY || process.env.AWS_SECRET_ACCESS_KEY;
  const bucket = process.env.S3_BUCKET;
  const region = process.env.S3_REGION || "us-east-2";
  return accessKeyId && secretAccessKey && bucket
    ? { bucket, region, credentials: { accessKeyId, secretAccessKey } }
    : null;
}
function storage() {
  const config = imageStorageConfig();
  if (!config)
    throw new ProductImageError(
      "La subida de imágenes todavía no está configurada.",
      503,
    );
  return {
    bucket: config.bucket,
    client: new S3Client({
      region: config.region,
      credentials: config.credentials,
      maxAttempts: 2,
    }),
  };
}
export function processedImageKey(id: string, size: "thumb" | "image") {
  return `product-images/ready/${id}/${size}.webp`;
}
export async function optimizeProductImage(bytes: Uint8Array) {
  try {
    const input = Buffer.from(bytes);
    const jpeg = input.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
    const png = input
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const webp =
      input.toString("ascii", 0, 4) === "RIFF" &&
      input.toString("ascii", 8, 12) === "WEBP";
    const avif =
      input.toString("ascii", 4, 8) === "ftyp" &&
      /avif|avis/.test(input.toString("ascii", 8, 32));
    if (!jpeg && !png && !webp && !avif)
      throw new Error("Unsupported image signature");
    // Decode/re-encode, auto-orient and strip metadata. Never trust a filename or MIME.
    const source = sharp(bytes, {
      limitInputPixels: 25_000_000,
      failOn: "error",
      animated: false,
    });
    const metadata = await source.metadata();
    if (
      !metadata.format ||
      !["jpeg", "png", "webp", "avif", "heif"].includes(metadata.format) ||
      (metadata.pages || 1) > 1
    )
      throw new Error("Unsupported image");
    const full = await source
      .rotate()
      .resize({
        width: 1200,
        height: 1200,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 82, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    const thumb = await sharp(full.data)
      .resize({
        width: 144,
        height: 144,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 76 })
      .toBuffer();
    return {
      full: full.data,
      thumb,
      width: full.info.width,
      height: full.info.height,
    };
  } catch {
    throw new ProductImageError(
      "No se pudo leer la foto. Prueba con otra imagen JPG, PNG o WebP.",
      422,
    );
  }
}
export async function storeProductImage(id: string, bytes: Uint8Array) {
  const { bucket, client } = storage();
  const optimized = await optimizeProductImage(bytes);
  await Promise.all(
    (["thumb", "image"] as const).map((size) =>
      client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: processedImageKey(id, size),
          Body: size === "thumb" ? optimized.thumb : optimized.full,
          ContentType: "image/webp",
          CacheControl: "public, max-age=31536000, immutable",
        }),
        { abortSignal: AbortSignal.timeout(15000) },
      ),
    ),
  );
  await ProductImage.create({
    _id: id,
    width: optimized.width,
    height: optimized.height,
  });
}
export async function readProductImage(id: string, size: "thumb" | "image") {
  const { bucket, client } = storage();
  return client.send(
    new GetObjectCommand({ Bucket: bucket, Key: processedImageKey(id, size) }),
    { abortSignal: AbortSignal.timeout(10000) },
  );
}
