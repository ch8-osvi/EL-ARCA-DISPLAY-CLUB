import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { MutationReceipt } from "@/lib/models/MutationReceipt";
import { Product } from "@/lib/models/Product";
import { Sale } from "@/lib/models/Sale";
import { StockHistory } from "@/lib/models/StockHistory";

export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const params = new URL(req.url).searchParams;
  const requestId = params.get("requestId") || "";
  const kind = params.get("kind");
  if (
    !/^[a-z0-9:_-]{8,100}$/i.test(requestId) ||
    !["product-add", "stock", "sale", "refund"].includes(kind || "")
  )
    return Response.json(
      { success: false, error: "Consulta de operación inválida" },
      { status: 400 },
    );
  try {
    await connect();
    let result: Record<string, unknown> | null = null;
    if (kind === "product-add") {
      const receipt = await MutationReceipt.findById(
        "product-add:" + requestId,
      ).lean();
      if (receipt)
        result = {
          entityId: receipt.entityId,
          product: await Product.findOne({ id: receipt.entityId }).lean(),
        };
    } else if (kind === "stock") {
      const movement = await StockHistory.findOne({ requestId }).lean();
      if (movement)
        result = {
          movement,
          product: await Product.findOne({ id: movement.productId }).lean(),
        };
    } else {
      const sale = await Sale.findOne(
        kind === "sale" ? { requestId } : { "refunds.requestId": requestId },
      ).lean();
      if (sale) result = { sale };
    }
    return Response.json(
      {
        success: true,
        found: !!result,
        state: result ? "committed" : "unconfirmed",
        ...result,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return Response.json(
      {
        success: false,
        error:
          "No se pudo comprobar el resultado. Conserva la operación e inténtalo de nuevo.",
      },
      { status: 503 },
    );
  }
}
