import connect from "@/lib/mongoose";

import mongoose, { Schema } from "mongoose";
import { randomUUID } from "node:crypto";
import {
  BotInbox,
  BotConversation,
  BotContact,
  BotOutbound,
} from "@/lib/models/BotState";
import {
  processWhatsAppAiMessage,
  isPhoneAuthorizedAdmin,
  isPhoneBlacklisted,
} from "./service";
import { enqueueMessage } from "./outbox";
import { normalizePhoneNumber, validPhone } from "./identity";
import { validateAudio, type VoiceAudio } from "./audio";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { interactionId, verifiedChatJid } from "./transport";
import { isHumanRequest, setAttention } from "./attention";
import { allowRequest } from "../security/limits";
import { campaignOptOut } from "./campaigns";
import { isCampaignOptOut } from "./campaignImport";
import {
  botConcurrency,
  canGroup,
  groupDeadline,
  retryDelay,
} from "./queuePolicy";
function eligibleInboxStates(now: Date) {
  return [
    { status: "queued", nextAttemptAt: { $not: { $gt: now } } },
    { status: "processing", leaseUntil: { $lt: now } },
  ];
}

/** Hint only. The scheduler still owns leases, ordering and per-phone concurrency. */
export async function hasPreparationWork(now = new Date()) {
  return Boolean(
    await BotInbox.exists({
      expiresAt: { $gt: now },
      $or: eligibleInboxStates(now),
    }),
  );
}
const lockSchema = new Schema({
  _id: String,
  until: Date,
  owner: String,
  streak: { type: Number, default: 0 },
});
const Lock =
  mongoose.models.BotConversationLock ||
  mongoose.model("BotConversationLock", lockSchema);
export async function receiveMessage(
  id: string,
  phone: string,
  text: string,
  provider = "bridge",
  audioInput?: VoiceAudio,
  replyChatJid?: string,
  metadata?: { name?: string; receivedAt?: number },
) {
  const audio = validateAudio(audioInput);
  await connect();
  const canonical = normalizePhoneNumber(phone);
  if (
    !validPhone(canonical) ||
    !id ||
    id.length > 200 ||
    typeof text !== "string" ||
    text.length > 20000
  )
    throw new Error("Mensaje inválido");
  const key = provider + ":" + canonical + ":" + id;
  const existing = await BotInbox.findById(key).select("status").lean();
  if (existing && existing.status !== "receiving") return key;
  const admin = await isPhoneAuthorizedAdmin(canonical);
  const human =
    !admin && isHumanRequest(text) && !(await isPhoneBlacklisted(canonical));
  const optOut = isCampaignOptOut(text);
  if (!admin && !human && !optOut && !existing) {
    const oldest = await BotInbox.findOne({
      status: { $in: ["queued", "processing"] },
    })
      .sort({ createdAt: 1 })
      .select("createdAt")
      .lean();
    if (
      oldest &&
      new Date(oldest.createdAt).getTime() < Date.now() - 300000 &&
      (await BotInbox.countDocuments({
        status: { $in: ["queued", "processing"] },
      })) >= 100
    )
      throw new Error(
        "Acumulación temporal; el puente conserva la entrada para reintentar",
      );
  }
  // Persisted entries are retried by the bridge if admission temporarily closes.
  if (
    (await BotInbox.countDocuments({
      status: { $in: ["receiving", "queued", "processing"] },
    })) >= (admin ? 1200 : 1000) &&
    !existing &&
    !human &&
    !optOut
  )
    throw new Error("Cola temporalmente llena");
  const chatJid =
    provider === "bridge"
      ? verifiedChatJid(canonical, replyChatJid)
      : undefined;
  const now = new Date();
  const timestamp = Number(metadata?.receivedAt);
  const receivedAt =
    Number.isFinite(timestamp) &&
    timestamp > Date.now() - 7 * 86400000 &&
    timestamp <= Date.now() + 60000
      ? new Date(timestamp)
      : now;
  await BotInbox.updateOne(
    { _id: key },
    {
      $setOnInsert: {
        phone: canonical,
        ...(chatJid ? { chatJid } : {}),
        text: text.trim(),
        ...(audio ? { audio } : {}),
        provider,
        role: admin ? "admin" : "client",
        receivedAt,
        status: "receiving",
        nextAttemptAt: new Date(
          Date.now() + (canGroup(text, admin, audio) ? 2000 : 0),
        ),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    },
    { upsert: true },
  );
  await BotContact.updateOne(
    { _id: canonical },
    {
      $set: {
        lastSeenAt: now,
        ...(typeof metadata?.name === "string" && metadata.name.trim()
          ? {
              name: metadata.name.replace(/[\u0000-\u001f]/g, "").slice(0, 100),
            }
          : {}),
      },
    },
    { upsert: true },
  );
  await WhatsAppLog.updateOne(
    { _id: interactionId(key) },
    {
      $setOnInsert: {
        messageId: key,
        senderPhone: canonical,
        role: admin ? "admin" : "client",
        userMessage: text.trim() || "[Mensaje no textual]",
        botReply: "Pendiente de procesar…",
        status: "received",
        direction: "inbound",
        timestamp: receivedAt,
        expiresAt: new Date(Date.now() + 90 * 86400000),
      },
    },
    { upsert: true },
  );
  if (optOut) {
    await campaignOptOut(canonical);
    const reply =
      "No recibirás más campañas de novedades. Puedes seguir consultando productos o escribir HUMANO para hablar con el equipo.";
    await enqueueMessage(canonical, reply, "reply:" + key, provider, chatJid);
    await BotInbox.updateOne(
      { _id: key },
      { $set: { status: "completed", completedAt: now } },
    );
    await WhatsAppLog.updateOne(
      { messageId: key },
      {
        $set: {
          botReply: reply,
          actionExecuted: "BAJA_CAMPANAS",
          outboundId: "reply:" + key,
          status: "queued",
        },
      },
    );
  } else if (human) {
    await mongoose.connection.transaction(async () => {
      const pending = await BotInbox.findById(key).select("status").lean();
      if (pending?.status !== "receiving") return;
      const conversation = await BotConversation.findById(canonical)
        .select("paused")
        .lean();
      if (!conversation?.paused)
        await setAttention(canonical, true, "client:" + canonical);
      const reply = conversation?.paused
        ? "La atención automática ya está pausada. Puedes dejar aquí los detalles de tu consulta para el equipo."
        : "Tu solicitud de atención humana quedó registrada. Puedes dejar aquí los detalles de tu consulta para el equipo.";
      const out = await enqueueMessage(
        canonical,
        reply,
        "reply:" + key,
        provider,
        chatJid,
      );
      await WhatsAppLog.updateOne(
        { messageId: key },
        {
          $set: {
            botReply: reply,
            actionExecuted: "ATENCION_HUMANA",
            outboundId: out,
            status: "queued",
          },
        },
      );
      await BotInbox.updateOne(
        { _id: key },
        { $set: { status: "completed", completedAt: now } },
      );
    });
  }
  await BotInbox.updateOne(
    { _id: key, status: "receiving" },
    { $set: { status: "queued" } },
  );
  return key;
}
async function claim() {
  const owner = randomUUID(),
    now = new Date();
  let gate;
  try {
    gate = await Lock.findOneAndUpdate(
      {
        _id: "scheduler",
        $or: [{ until: { $lte: now } }, { until: { $exists: false } }],
      },
      { $set: { owner, until: new Date(Date.now() + 10000) } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (e: any) {
    if (e.code === 11000) return null;
    throw e;
  }
  try {
    if (
      (await Lock.countDocuments({
        _id: { $ne: "scheduler" },
        until: { $gt: now },
      })) >= botConcurrency()
    )
      return null;
    const busy = await Lock.find({
      _id: { $ne: "scheduler" },
      until: { $gt: now },
    })
      .select("_id")
      .lean();
    const rows = await BotInbox.aggregate([
      {
        $match: {
          status: { $in: ["queued", "processing"] },
          phone: { $nin: busy.map((x) => x._id) },
          expiresAt: { $gt: now },
        },
      },
      { $sort: { receivedAt: 1, createdAt: 1, _id: 1 } },
      { $group: { _id: "$phone", message: { $first: "$$ROOT" } } },
      { $replaceRoot: { newRoot: "$message" } },
      {
        $match: {
          $or: eligibleInboxStates(now),
        },
      },
      {
        $addFields: {
          priority: {
            $cond: [
              { $eq: ["$role", "admin"] },
              gate.streak >= 3 ? 1 : 0,
              gate.streak >= 3 ? 0 : 1,
            ],
          },
        },
      },
      { $sort: { priority: 1, createdAt: 1, _id: 1 } },
      { $limit: 200 },
    ]);
    const client = rows.find((r: any) => r.role !== "admin");
    const msg =
      gate.streak >= 3 && client
        ? client
        : rows.find((r: any) => r.role === "admin") || client;
    if (!msg) return null;
    if (!msg.role) {
      msg.role = (await isPhoneAuthorizedAdmin(msg.phone)) ? "admin" : "client";
      await BotInbox.updateOne({ _id: msg._id }, { $set: { role: msg.role } });
    }
    if ((msg.attempts || 0) >= 5) {
      await BotInbox.updateOne(
        { _id: msg._id },
        { $set: { status: "failed", error: "Máximo de reintentos" } },
      );
      return null;
    }
    if (msg.status === "processing" && msg.role === "admin") {
      await BotInbox.updateOne(
        { _id: msg._id },
        {
          $set: {
            status: "failed",
            error:
              "Ejecución administrativa interrumpida; revisar antes de reenviar",
          },
        },
      );
      await WhatsAppLog.updateOne(
        { messageId: msg._id },
        {
          $set: {
            status: "failed",
            botReply:
              "Operación interrumpida. Revisa el resultado antes de volver a solicitarla.",
          },
        },
      );
      return null;
    }
    let messages = [msg];
    if (
      msg.status === "queued" &&
      canGroup(msg.text || "", msg.role === "admin", msg.audio)
    ) {
      const following = await BotInbox.find({
        phone: msg.phone,
        status: "queued",
        provider: msg.provider,
      })
        .sort({ receivedAt: 1, createdAt: 1, _id: 1 })
        .limit(5)
        .lean();
      messages = [];
      for (const row of following) {
        if (
          !canGroup(row.text || "", row.role === "admin", row.audio) ||
          new Date(row.receivedAt || row.createdAt).getTime() -
            new Date(msg.receivedAt || msg.createdAt).getTime() >
            5000
        )
          break;
        messages.push(row);
      }
      if (!messages.length) messages = [msg];
      const first = new Date(msg.receivedAt || msg.createdAt).getTime();
      const last = new Date(
        messages[messages.length - 1].receivedAt ||
          messages[messages.length - 1].createdAt,
      ).getTime();
      const due = groupDeadline(first, last);
      if (Date.now() < due && messages.length < 5) {
        await BotInbox.updateOne(
          { _id: msg._id },
          { $set: { nextAttemptAt: new Date(due) } },
        );
        return null;
      }
    }
    try {
      await Lock.findOneAndUpdate(
        {
          _id: msg.phone,
          $or: [{ until: { $lte: now } }, { until: { $exists: false } }],
        },
        { $set: { owner, until: new Date(Date.now() + 120000) } },
        { upsert: true },
      );
    } catch (e: any) {
      if (e.code === 11000) return null;
      throw e;
    }
    const ids = messages.map((m: any) => m._id);
    await BotInbox.updateMany(
      { _id: { $in: ids } },
      {
        $set: {
          status: "processing",
          owner,
          startedAt: now,
          leaseUntil: new Date(Date.now() + 120000),
        },
        $inc: { attempts: 1 },
      },
    );
    await Lock.updateOne(
      { _id: "scheduler", owner },
      { $set: { streak: msg.role === "admin" ? (gate.streak || 0) + 1 : 0 } },
    );
    return { msg, messages, ids, owner };
  } finally {
    await Lock.updateOne(
      { _id: "scheduler", owner },
      { $unset: { owner: 1 }, $set: { until: new Date(0) } },
    );
  }
}
export async function processNextMessage() {
  await connect();
  const job = await claim();
  if (!job) return false;
  const { msg, messages, ids, owner } = job;
  const conversation = await BotConversation.findById(msg.phone).lean();
  const epoch = conversation?.attentionEpoch || 0;
  const owns = async () =>
    !!(await Lock.exists({
      _id: msg.phone,
      owner,
      until: { $gt: new Date() },
    }));
  const canPublish = async () => {
    if (!(await owns())) return false;
    const c = await BotConversation.findById(msg.phone)
      .select("paused attentionEpoch")
      .lean();
    return !c?.paused && (c?.attentionEpoch || 0) === epoch;
  };
  const timer = setInterval(() => {
    void Lock.updateOne(
      { _id: msg.phone, owner, until: { $gt: new Date() } },
      { $set: { until: new Date(Date.now() + 120000) } },
    ).catch(() => {});
  }, 25000);
  timer.unref();
  try {
    if (
      msg.role !== "admin" &&
      Date.now() - new Date(msg.createdAt).getTime() > 30000 &&
      (await canPublish()) &&
      (await allowRequest("wait-notice:" + msg.phone, 1, 300))
    ) {
      const noticeId =
        "wait:" + msg.phone + ":" + Math.floor(Date.now() / 300000);
      const notice =
        "Tu consulta sigue en proceso. Te responderé por este chat; no necesitas reenviarla.";
      await enqueueMessage(
        msg.phone,
        notice,
        noticeId,
        msg.provider,
        msg.chatJid,
        { automatic: true, attentionEpoch: epoch },
      );
      await WhatsAppLog.updateOne(
        { _id: interactionId(noticeId) },
        {
          $setOnInsert: {
            messageId: noticeId,
            outboundId: noticeId,
            senderPhone: msg.phone,
            role: "client",
            userMessage: "Aviso de espera",
            botReply: notice,
            status: "queued",
            direction: "notice",
            timestamp: new Date(),
            expiresAt: new Date(Date.now() + 90 * 86400000),
          },
        },
        { upsert: true },
      );
    }
    await WhatsAppLog.updateMany(
      { messageId: { $in: ids } },
      { $set: { status: "processing" } },
    );
    let image: { imageId: string; productId: string } | undefined;
    const reply = await processWhatsAppAiMessage(
      messages.map((m: any) => m.text || "[Mensaje no textual]").join("\n"),
      msg.phone,
      {
        requestId: msg._id,
        audio: msg.audio,
        canPublish,
        onImage:
          msg.provider === "bridge"
            ? (value) => {
                image = value;
              }
            : undefined,
      },
    );
    if (!(await owns())) return false;
    const publish = reply && (await canPublish());
    if (publish) {
      await enqueueMessage(
        msg.phone,
        reply,
        "reply:" + msg._id,
        msg.provider,
        msg.chatJid,
        {
          automatic: true,
          attentionEpoch: epoch,
          ...(image
            ? {
                kind: "image" as const,
                imageId: image.imageId,
                productId: image.productId,
              }
            : {}),
        },
      );
      await BotOutbound.updateOne(
        { _id: "reply:" + msg._id },
        { $set: { automatic: true, attentionEpoch: epoch } },
      );
      if (!(await canPublish()))
        await BotOutbound.updateOne(
          { _id: "reply:" + msg._id, status: "queued" },
          { $set: { status: "cancelled" } },
        );
    }
    if (msg.audio) {
      const log = await WhatsAppLog.findOne({ messageId: msg._id })
        .select("userMessage")
        .lean();
      if (log)
        await WhatsAppLog.updateOne(
          { messageId: msg._id },
          { $set: { audioTranscript: log.userMessage } },
        );
    }
    await WhatsAppLog.bulkWrite(
      messages.map((m: any) => ({
        updateOne: {
          filter: { messageId: m._id },
          update: { $set: { userMessage: m.text || "[Mensaje no textual]" } },
        },
      })),
    );
    await WhatsAppLog.updateMany(
      { messageId: { $in: ids } },
      {
        $set: {
          replyAt: new Date(),
          status: publish ? "queued" : "not_replied",
          ...(publish
            ? { outboundId: "reply:" + msg._id, botReply: reply }
            : {
                botReply:
                  "Sin respuesta automática (atención humana o consulta limitada)",
              }),
          groupedInto: msg._id,
          ...(image ? { imageId: image.imageId } : {}),
        },
      },
    );
    await BotInbox.updateMany(
      { _id: { $in: ids }, owner },
      {
        $set: {
          status: "completed",
          completedAt: new Date(),
          reply: reply || "",
          groupedInto: msg._id,
        },
        $unset: { leaseUntil: 1, owner: 1, error: 1, audio: 1 },
      },
    );
    return true;
  } catch {
    if (await owns()) {
      const attempt = (msg.attempts || 0) + 1;
      const failed = attempt >= 5 || msg.role === "admin";
      await BotInbox.updateMany(
        { _id: { $in: ids }, owner },
        {
          $set: {
            status: failed ? "failed" : "queued",
            nextAttemptAt: new Date(Date.now() + retryDelay(attempt)),
            error: failed
              ? "Requiere revisión antes de reintentar"
              : "Reintento pendiente",
          },
          $unset: { owner: 1, leaseUntil: 1 },
        },
      );
      await WhatsAppLog.updateMany(
        { messageId: { $in: ids } },
        {
          $set: {
            status: failed ? "failed" : "received",
            botReply: failed
              ? "No se pudo completar. Requiere revisión."
              : "Reintento pendiente…",
          },
        },
      );
    }
    return false;
  } finally {
    clearInterval(timer);
    await Lock.deleteOne({ _id: msg.phone, owner });
  }
}
