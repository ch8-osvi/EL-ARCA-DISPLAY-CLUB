import { requireAdmin } from "@/lib/security/admin";
import { cashCloseSnapshot, cashCloseText } from "@/lib/cashClose";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    const snapshot = await cashCloseSnapshot();
    return Response.json(
      { success: true, snapshot, text: cashCloseText(snapshot) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { success: false, error: "No se pudo consultar el cierre de caja." },
      { status: 503 },
    );
  }
}
