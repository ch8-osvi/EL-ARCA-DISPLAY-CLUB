import { requireAdmin } from "@/lib/security/admin";
import { allowRequest } from "@/lib/security/limits";
import { enqueueMessage } from "@/lib/whatsapp/outbox";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { normalizePhoneNumber, validPhone } from "@/lib/whatsapp/identity";
import { formatWhatsAppText } from "@/lib/whatsapp/format";
import { setAttention } from "@/lib/whatsapp/attention";
import { atomicResponse } from "@/lib/security/atomic-response";
import { BotOutbound } from "@/lib/models/BotState";
import { requestFingerprint } from "@/lib/security/request-fingerprint";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    if (!(await allowRequest("manual-send", 30, 60)))
      return Response.json(
        { error: "Límite de envíos temporal" },
        { status: 429 },
      );
    const b = await req.json();
    if (
      !b ||
      typeof b !== "object" ||
      Array.isArray(b) ||
      !validPhone(normalizePhoneNumber(b.to)) ||
      typeof b.text !== "string" ||
      !b.text.trim() ||
      b.text.length > 20000 ||
      (b.requestId !== undefined &&
        (typeof b.requestId !== "string" ||
          !/^[a-zA-Z0-9-]{10,100}$/.test(b.requestId))) ||
      (b.takeAttention !== undefined && typeof b.takeAttention !== "boolean")
    )
      return Response.json({ error: "Mensaje inválido" }, { status: 400 });
    return atomicResponse(async () => {
      const requestId = b.requestId ? "manual:" + b.requestId : undefined;
      const requestHash = requestFingerprint({
        to: normalizePhoneNumber(b.to),
        text: formatWhatsAppText(b.text.trim()),
        provider: process.env.WHATSAPP_PROVIDER || "bridge",
        takeAttention: b.takeAttention === true,
      });
      const previous = requestId
        ? await BotOutbound.findById(requestId).lean()
        : null;
      if (
        previous &&
        ((previous.manualRequestHash &&
          previous.manualRequestHash !== requestHash) ||
          previous.to !== normalizePhoneNumber(b.to) ||
          previous.text !== formatWhatsAppText(b.text.trim()) ||
          previous.provider !== (process.env.WHATSAPP_PROVIDER || "bridge"))
      )
        return Response.json(
          {
            error:
              "Este identificador corresponde a otro mensaje. Revisa la conversación antes de reenviar.",
          },
          { status: 409 },
        );
      if (previous)
        return Response.json({
          success: true,
          id: requestId,
          status: previous.status,
          message:
            "Esta solicitud ya estaba registrada. Consulta su estado en la conversación.",
        });
      if (b.takeAttention === true)
        await setAttention(normalizePhoneNumber(b.to), true, "web-admin");
      const id = await enqueueMessage(b.to, b.text, requestId);
      await BotOutbound.updateOne(
        { _id: id },
        { $set: { manualRequestHash: requestHash } },
      );
      await WhatsAppLog.updateOne(
        { messageId: id },
        {
          $setOnInsert: {
            senderPhone: normalizePhoneNumber(b.to),
            role: "admin",
            direction: "manual",
            userMessage: "Respuesta del equipo",
            botReply: formatWhatsAppText(b.text.trim()),
            actionExecuted: "RESPUESTA_MANUAL",
            status: "queued",
            timestamp: new Date(),
            expiresAt: new Date(Date.now() + 90 * 86400000),
          },
        },
        { upsert: true },
      );
      return Response.json(
        {
          success: true,
          status: "queued",
          id,
          message:
            "Mensaje en cola. La PC lo enviará cuando el bot esté conectado.",
        },
        { status: 202 },
      );
    });
  } catch (error) {
    if (error instanceof SyntaxError)
      return Response.json({ error: "JSON inválido" }, { status: 400 });
    return Response.json(
      { error: "No se pudo poner el mensaje en cola" },
      { status: 503 },
    );
  }
}
