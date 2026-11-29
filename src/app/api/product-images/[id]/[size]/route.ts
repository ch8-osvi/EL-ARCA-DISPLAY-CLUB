import connect from "@/lib/mongoose";
import { Product } from "@/lib/models/Product";
import { ProductImage } from "@/lib/models/ProductImage";
import { requireAdmin } from "@/lib/security/admin";
import { validProductImageId } from "@/lib/productImages";
import { readProductImage } from "@/lib/productImageStorage";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; size: string }> },
) {
  const { id, size } = await params;
  const notFound = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  if (!validProductImageId(id) || (size !== "thumb" && size !== "image"))
    return notFound();
  try {
    await connect();
    const isPublic = !!(await Product.exists({ imageId: id, isHidden: false }));
    if (!isPublic && (await requireAdmin(request))) return notFound();
    if (!(await ProductImage.exists({ _id: id }))) return notFound();
    const image = await readProductImage(id, size);
    if (!image.Body) return notFound();
    return new Response(
      image.Body.transformToWebStream() as ReadableStream<Uint8Array>,
      {
        headers: {
          "Content-Type": "image/webp",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
          "Cache-Control": isPublic
            ? "public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400"
            : "private, no-store",
          ...(image.ETag ? { ETag: image.ETag } : {}),
        },
      },
    );
  } catch {
    return new Response(null, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
