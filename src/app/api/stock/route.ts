import { catalogProduct } from "@/lib/categories";
import { atomicResponse } from "@/lib/security/atomic-response";
import { requireAdmin } from "@/lib/security/admin";
import { NextResponse } from "next/server";
import connectToDatabase from "@/lib/mongoose";
import { Product } from "@/lib/models/Product";
import { StockHistory } from "@/lib/models/StockHistory";
import { requestFingerprint } from "@/lib/security/request-fingerprint";
import mongoose from "mongoose";

export const dynamic = "force-dynamic";

/**
 * GET /api/stock
 * - ?productId=xxx: returns stock movement history for that specific product
 * - ?type=merma: returns all waste / defective / broken product records
 * - Default: returns all products (active + hidden) with stock info
 */
async function handleGET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get("productId");
    const type = searchParams.get("type");

    // Return movement history for a specific product
    if (productId) {
      if (productId.length > 200)
        return NextResponse.json(
          { success: false, error: "Producto inválido" },
          { status: 400 },
        );
      const filter: Record<string, unknown> = { productId };
      if (searchParams.has("before")) {
        const parts = (searchParams.get("before") || "").split("|");
        const [date, id] = parts;
        if (
          parts.length !== 2 ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) ||
          !Number.isFinite(Date.parse(date)) ||
          !/^[a-f0-9]{24}$/i.test(id)
        )
          return NextResponse.json(
            { success: false, error: "Cursor inválido" },
            { status: 400 },
          );
        filter.$or = [
          { createdAt: { $lt: new Date(date) } },
          {
            createdAt: new Date(date),
            _id: { $lt: new mongoose.Types.ObjectId(id) },
          },
        ];
      }
      await connectToDatabase();
      const rows = await StockHistory.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .limit(51)
        .lean();
      const history = rows.slice(0, 50),
        oldest = history.at(-1);
      return NextResponse.json({
        success: true,
        history,
        hasMore: rows.length > 50,
        cursor: oldest
          ? `${new Date(oldest.createdAt!).toISOString()}|${oldest._id}`
          : null,
      });
    }

    await connectToDatabase();

    // Return all merma records
    if (type === "merma") {
      const mermas = await StockHistory.find({ type: "merma" })
        .sort({ createdAt: -1 })
        .lean();
      return NextResponse.json({ success: true, mermas });
    }

    // Return all products (for inventory view)
    const products = await Product.find({})
      .sort({ marca: 1, modelo: 1 })
      .lean();
    return NextResponse.json({
      success: true,
      products: products.map(catalogProduct),
    });
  } catch (err) {
    console.error("[stock GET]", err);
    return NextResponse.json(
      { success: false, error: "Error obteniendo inventario" },
      { status: 500 },
    );
  }
}

/**
 * POST /api/stock
 * body: { action: 'add', productId, qty, reason }
 * Adds stock to a product and records the movement.
 */
async function handlePOST(req: Request) {
  try {
    await connectToDatabase();
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return NextResponse.json(
        { success: false, error: "Solicitud inválida" },
        { status: 400 },
      );
    const { action, productId, qty, reason, requestId } = body;
    if (
      requestId !== undefined &&
      (typeof requestId !== "string" ||
        !/^[a-z0-9:_-]{8,100}$/i.test(requestId))
    )
      return NextResponse.json(
        { success: false, error: "Identificador de operación inválido" },
        { status: 400 },
      );

    if (action === "add") {
      const qtyNum = qty;
      if (
        typeof productId !== "string" ||
        !productId.trim() ||
        productId.length > 200 ||
        (reason !== undefined &&
          (typeof reason !== "string" || reason.length > 1000)) ||
        !Number.isSafeInteger(qtyNum) ||
        qtyNum < 1 ||
        qtyNum > 10000
      ) {
        return NextResponse.json(
          {
            success: false,
            error: "Datos inválidos: productId y qty >= 1 son requeridos",
          },
          { status: 400 },
        );
      }

      const requestHash = requestFingerprint({
        action,
        productId,
        qty,
        reason: reason || "",
      });
      if (requestId) {
        const previous = await StockHistory.findOne({ requestId });
        if (previous) {
          if (previous.requestHash !== requestHash)
            return NextResponse.json(
              {
                success: false,
                error:
                  "Este identificador ya corresponde a otra entrada. Revisa el historial.",
              },
              { status: 409 },
            );
          const currentProduct = await Product.findOne({ id: productId });
          if (!currentProduct)
            return NextResponse.json(
              {
                success: false,
                error:
                  "La entrada ya se registró, pero el producto fue eliminado. Revisa el historial.",
              },
              { status: 409 },
            );
          return NextResponse.json({
            success: true,
            replayed: true,
            product: currentProduct,
            movement: previous,
            message:
              "Entrada ya registrada; no se añadieron unidades otra vez.",
          });
        }
      }
      const product = await Product.findOne({ id: productId });
      if (!product) {
        return NextResponse.json(
          { success: false, error: "Producto no encontrado" },
          { status: 404 },
        );
      }

      const stockBefore = product.stock;
      if (!Number.isSafeInteger(stockBefore + qtyNum))
        return NextResponse.json(
          {
            success: false,
            error: "El stock resultante supera el límite permitido",
          },
          { status: 400 },
        );
      product.stock = stockBefore + qtyNum;

      await product.save();

      // Record in StockHistory
      const movement = await StockHistory.create({
        ...(requestId ? { requestId, requestHash } : {}),
        productId: product.id,
        productName: `${product.marca} ${product.modelo} (${product.calidad})`,
        type: "entrada",
        qty: qtyNum,
        stockBefore,
        stockAfter: product.stock,
        reason: reason || "Entrada manual de stock",
      });

      return NextResponse.json({
        success: true,
        message: `+${qtyNum} unidades añadidas correctamente`,
        product,
        movement,
      });
    }

    return NextResponse.json(
      { success: false, error: "Acción no válida" },
      { status: 400 },
    );
  } catch (err) {
    if (err instanceof SyntaxError)
      return NextResponse.json(
        { success: false, error: "JSON inválido" },
        { status: 400 },
      );
    console.error("[stock POST]", err);
    return NextResponse.json(
      { success: false, error: "Error ajustando stock" },
      { status: 500 },
    );
  }
}

export async function GET(req: Request, context: any) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return (handleGET as any)(req, context);
}

export async function POST(req: Request, context: any) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  return atomicResponse(() => (handlePOST as any)(req.clone(), context));
}
