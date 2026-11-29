import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { BotKnowledge } from "@/lib/models/BotKnowledge";
import { BotOperation } from "@/lib/models/BotState";
import { businessFields } from "@/lib/whatsapp/customerPolicy";
import { randomUUID } from "node:crypto";
import { atomicResponse } from "@/lib/security/atomic-response";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  await connect();
  return Response.json((await BotKnowledge.findById("business").lean()) || {}, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function PUT(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    const b = await req.json(),
      values: Record<string, string> = {};
    if (!b || typeof b !== "object" || Array.isArray(b))
      return Response.json({ error: "Solicitud inválida" }, { status: 400 });
    for (const key of Object.keys(businessFields)) {
      if (typeof b[key] !== "string" || b[key].length > 1200)
        return Response.json(
          { error: "Cada campo debe ser texto de hasta 1200 caracteres." },
          { status: 400 },
        );
      values[key] = b[key].trim();
    }
    return atomicResponse(async () => {
      await connect();
      const before = await BotKnowledge.findById("business").lean();
      await BotKnowledge.updateOne(
        { _id: "business" },
        { $set: values },
        { upsert: true },
      );
      await BotOperation.create({
        _id: randomUUID(),
        actor: "web-admin",
        actions: [{ type: "BUSINESS_KNOWLEDGE" }],
        before,
        after: values,
      });
      return Response.json({ success: true });
    });
  } catch (error) {
    if (error instanceof SyntaxError)
      return Response.json({ error: "JSON inválido" }, { status: 400 });
    return Response.json(
      { error: "No se pudo guardar la información." },
      { status: 503 },
    );
  }
}
