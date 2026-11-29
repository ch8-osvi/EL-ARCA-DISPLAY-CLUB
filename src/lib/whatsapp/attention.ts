import {
  BotConversation,
  BotOutbound,
  BotOperation,
} from "@/lib/models/BotState";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { randomUUID } from "node:crypto";
export function isHumanRequest(text: string) {
  const request = text
    .trim()
    .replace(/^[¿¡]+|[.!?]+$/g, "")
    .replace(/,?\s+por favor$/i, "");
  return /^(?:(?:quiero|quisiera|necesito|puedo)\s+)?(?:humano|persona|asesor|atenci[oó]n humana|hablar con (?:una? )?(?:persona|asesor|humano))$/i.test(
    request,
  );
}
export async function setAttention(
  phone: string,
  paused: boolean,
  actor: string,
) {
  const result = await BotConversation.findOneAndUpdate(
    { _id: phone },
    {
      $set: {
        paused,
        ...(!paused ? { expiresAt: new Date(Date.now() + 86400000) } : {}),
      },
      $inc: { attentionEpoch: 1 },
      ...(paused ? { $unset: { expiresAt: 1 } } : {}),
    },
    { upsert: true, returnDocument: "after" },
  );
  if (paused) {
    const filter = {
      to: phone,
      automatic: true,
      status: { $in: ["queued", "sending"] },
    };
    const ids = await BotOutbound.find(filter).select("_id").lean();
    await BotOutbound.updateMany(filter, {
      $set: { status: "cancelled", error: "Atención humana" },
    });
    await WhatsAppLog.updateMany(
      { outboundId: { $in: ids.map((x) => x._id) } },
      { $set: { status: "cancelled" } },
    );
  }
  await BotOperation.create({
    _id: randomUUID(),
    actor,
    actions: [{ type: paused ? "pause" : "resume", phone }],
    after: { paused, attentionEpoch: result.attentionEpoch },
  });
  return result;
}
