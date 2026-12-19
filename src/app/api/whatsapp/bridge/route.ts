import connect from "@/lib/mongoose";
import { verifyBridge } from "@/lib/security/bridge";
import { BotOutbound, BotConversation } from "@/lib/models/BotState";
import { claimProfile, saveProfile } from "@/lib/whatsapp/profiles";
import { botConcurrency } from "@/lib/whatsapp/queuePolicy";
import { getWhatsAppConfig } from "@/lib/models/WhatsAppConfig";
import { normalizePhoneNumber, validPhone } from "@/lib/whatsapp/identity";
import { hasPreparationWork, processNextMessage } from "@/lib/whatsapp/inbox";
import { dispatchProviderMessages } from "@/lib/whatsapp/providers";
import { advanceDelivery, type DeliveryStatus } from "@/lib/whatsapp/delivery";
import { formatWhatsAppText } from "@/lib/whatsapp/format";
import {
  claimCampaignMessage,
  allowCampaignSend,
  campaignDelivery,
} from "@/lib/whatsapp/campaigns";
import { fallbackPhoto } from "@/lib/whatsapp/media";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { Product } from "@/lib/models/Product";
import { ProductImage } from "@/lib/models/ProductImage";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > 128000 || !verifyBridge(req, raw))
    return Response.json({ error: "No autorizado" }, { status: 401 });
  try {
    const body = JSON.parse(raw);
    await connect();
    const config = await getWhatsAppConfig();
    if (body.action === "media_fallback" && typeof body.id === "string")
      return Response.json({ success: await fallbackPhoto(body.id) });
    if (
      body.action === "delivery_failure" &&
      typeof body.id === "string" &&
      body.id.length <= 300
    ) {
      const message = await BotOutbound.findOne({
        _id: body.id,
        status: "sending",
      }).lean();
      if (message) {
        const status = body.attempted ? "uncertain" : "failed";
        await BotOutbound.updateOne(
          { _id: message._id, status: "sending" },
          {
            $set: {
              status,
              error: body.attempted
                ? "Entrega incierta; revisar antes de reenviar"
                : "No se pudo preparar o enviar el mensaje",
            },
            $unset: { leaseUntil: 1 },
          },
        );
        await WhatsAppLog.updateMany(
          { outboundId: message._id },
          { $set: { status } },
        );
        if (message.origin === "campaign")
          await campaignDelivery(message._id, status);
      }
      return Response.json({ success: true });
    }
    if (body.action === "profile_result") {
      if (!validPhone(body.phone) || typeof body.owner !== "string")
        return Response.json({ error: "Perfil inválido" }, { status: 400 });
      await saveProfile(body.phone, body.owner, body.data);
      return Response.json({ success: true });
    }
    if (body.action === "profile_pull")
      return Response.json({ profile: await claimProfile() });
    if (body.action === "authorize_send") {
      const message =
        typeof body.id === "string"
          ? await BotOutbound.findById(body.id).lean()
          : null;
      if (
        !message ||
        message.status !== "sending" ||
        message.expiresAt <= new Date() ||
        !message.leaseUntil ||
        message.leaseUntil <= new Date()
      )
        return Response.json({ allow: false });
      if (
        message.kind === "image" &&
        process.env.WHATSAPP_MEDIA_ENABLED === "false"
      ) {
        await BotOutbound.updateOne(
          { _id: message._id, status: "sending" },
          {
            $set: {
              status: "queued",
              leaseUntil: new Date(Date.now() + 60000),
            },
            $inc: { attempts: -1 },
          },
        );
        if (message.origin === "campaign")
          await campaignDelivery(message._id, "queued");
        return Response.json({ allow: false });
      }
      if (!(await allowCampaignSend(message)))
        return Response.json({ allow: false });
      if (
        message.productId &&
        (!(await Product.exists({
          id: message.productId,
          isHidden: false,
          ...(message.kind === "image" ? { imageId: message.imageId } : {}),
        })) ||
          (message.kind === "image" &&
            !(await ProductImage.exists({ _id: message.imageId }))))
      ) {
        await BotOutbound.updateOne(
          { _id: message._id, status: "sending" },
          { $set: { status: "cancelled" } },
        );
        await WhatsAppLog.updateMany(
          { outboundId: message._id },
          { $set: { status: "cancelled" } },
        );
        return Response.json({ allow: false });
      }
      if (message.automatic) {
        const c = await BotConversation.findById(message.to).lean();
        if (
          c?.paused ||
          (c?.attentionEpoch || 0) !== (message.attentionEpoch || 0)
        ) {
          await BotOutbound.updateOne(
            { _id: message._id, status: "sending" },
            { $set: { status: "cancelled" } },
          );
          return Response.json({ allow: false });
        }
      }
      return Response.json({ allow: true });
    }
    if (body.action === "process") {
      const processed =
        (await hasPreparationWork()) && (await processNextMessage());
      await dispatchProviderMessages();
      return Response.json({ success: true, processed });
    }
    let processed = false;
    if (body.action === "heartbeat" || body.action === "work") {
      const phone = normalizePhoneNumber(body.phone);
      if (body.connected && !validPhone(phone))
        return Response.json({ error: "Teléfono inválido" }, { status: 400 });
      config.botStatus = body.connected ? "online" : "offline";
      config.lastPingAt = new Date();
      if (body.action === "work")
        config.bridgeProtocol = Number(body.protocol) || 1;
      if (body.connected) config.botPhone = phone;
      await config.save();
      if (body.action === "heartbeat") return Response.json({ success: true });
      if (
        (Number(body.protocol) || 1) < 2 &&
        (body.connected ||
          (process.env.WHATSAPP_PROVIDER &&
            process.env.WHATSAPP_PROVIDER !== "bridge"))
      ) {
        const ready = await BotOutbound.exists({
          provider: "bridge",
          status: { $in: ["queued", "sending", "submitted"] },
          attempts: { $lt: 5 },
          expiresAt: { $gt: new Date() },
          $or: [
            { leaseUntil: { $exists: false } },
            { leaseUntil: { $lte: new Date() } },
          ],
        });
        if (!ready) processed = await processNextMessage();
      }
      await dispatchProviderMessages();
    }
    if (body.action === "pull" || body.action === "work") {
      const wantsHint =
        body.action === "work" &&
        body.connected &&
        Array.isArray(body.capabilities) &&
        body.capabilities.includes("preparation-hint");
      const preparationPending = wantsHint
        ? await hasPreparationWork()
        : undefined;
      const messages = [];
      for (let i = 0; i < 5; i++) {
        const message = await BotOutbound.findOneAndUpdate(
          {
            provider: "bridge",
            origin: { $ne: "campaign" },
            status: { $in: ["queued", "sending", "submitted"] },
            attempts: { $lt: 5 },
            expiresAt: { $gt: new Date() },
            $and: [
              {
                $or: [
                  { leaseUntil: { $exists: false } },
                  { leaseUntil: { $lte: new Date() } },
                ],
              },
              ...(Number(body.protocol) >= 3
                ? []
                : [{ $or: [{ kind: "text" }, { kind: { $exists: false } }] }]),
            ],
          },
          {
            $set: {
              status: "sending",
              leaseUntil: new Date(Date.now() + 90000),
            },
            $inc: { attempts: 1 },
          },
          { returnDocument: "after", sort: { createdAt: 1 } },
        ).lean();
        if (!message) break;
        messages.push({
          id: message._id,
          to: message.to,
          chatJid: message.chatJid,
          text: formatWhatsAppText(message.text),
          kind: message.kind || "text",
          origin: message.origin || "service",
          mediaToken: message.mediaToken,
        });
      }
      if (!messages.length && body.connected && Number(body.protocol) >= 3) {
        const message = await claimCampaignMessage();
        if (message)
          messages.push({
            id: message._id,
            to: message.to,
            chatJid: message.chatJid,
            text: formatWhatsAppText(message.text),
            kind: message.kind || "text",
            origin: message.origin,
            mediaToken: message.mediaToken,
          });
      }
      await BotOutbound.updateMany(
        {
          status: { $in: ["sending", "submitted"] },
          origin: { $ne: "campaign" },
          attempts: { $gte: 5 },
          leaseUntil: { $lt: new Date() },
        },
        {
          $set: {
            status: "failed",
            error: "Sin confirmación del puente después de 5 intentos",
          },
        },
      );
      return Response.json({
        messages,
        processed,
        preparationPending,
        protocol: Number(body.protocol) >= 3 ? 3 : 2,
        concurrency: botConcurrency(),
      });
    }
    if (
      ["ack", "receipt"].includes(body.action) &&
      typeof body.id === "string" &&
      body.id.length <= 300
    ) {
      if (
        body.action === "receipt" &&
        !["sent", "delivered", "read"].includes(body.status)
      )
        return Response.json({ error: "Estado inválido" }, { status: 400 });
      const status: DeliveryStatus =
        body.action === "receipt"
          ? body.status
          : body.success === true
            ? body.status === "submitted"
              ? "submitted"
              : "sent"
            : "failed";
      await advanceDelivery(body.id, status, String(body.providerId || ""));
      return Response.json({ success: true });
    }
    return Response.json({ error: "Acción inválida" }, { status: 400 });
  } catch {
    return Response.json(
      { error: "Error de comunicación con el puente" },
      { status: 500 },
    );
  }
}
