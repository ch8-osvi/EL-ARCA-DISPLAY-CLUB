import { randomUUID } from "node:crypto";
import connect from "@/lib/mongoose";
import { BotOutbound, BotInbox } from "@/lib/models/BotState";
import { normalizePhoneNumber, validPhone } from "./identity";
import { formatWhatsAppText } from "./format";
import { verifiedChatJid } from "./transport";
import { validProductImageId } from "../productImages";
export type OutboundPolicy = {
  automatic?: boolean;
  attentionEpoch?: number;
  kind?: "text" | "image";
  origin?: "service" | "campaign" | "test";
  imageId?: string;
  productId?: string;
  campaignId?: string;
};
export async function enqueueMessage(
  to: string,
  text: string,
  id: string = randomUUID(),
  provider = process.env.WHATSAPP_PROVIDER || "bridge",
  replyChatJid?: string,
  policy?: OutboundPolicy,
) {
  await connect();
  const phone = normalizePhoneNumber(to);
  if (
    !validPhone(phone) ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 20000
  )
    throw new Error("Destinatario o mensaje inválido");
  if (
    policy?.kind === "image" &&
    (!validProductImageId(policy.imageId) ||
      text.length > 1024 ||
      provider !== "bridge")
  )
    throw new Error("Imagen, pie o proveedor no compatible");
  const previous =
    provider === "bridge" && !replyChatJid
      ? await BotInbox.findOne({ phone, provider, chatJid: { $exists: true } })
          .sort({ createdAt: -1 })
          .select("chatJid")
          .lean()
      : null;
  const chatJid =
    provider === "bridge"
      ? verifiedChatJid(phone, replyChatJid || previous?.chatJid)
      : undefined;
  await BotOutbound.updateOne(
    { _id: id },
    {
      $setOnInsert: {
        to: phone,
        text: formatWhatsAppText(text.trim()),
        ...(chatJid ? { chatJid } : {}),
        provider,
        ...(policy || {}),
        ...(policy?.kind === "image" ? { mediaToken: randomUUID() } : {}),
        status: "queued",
        attempts: 0,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    },
    { upsert: true },
  );
  return id;
}
