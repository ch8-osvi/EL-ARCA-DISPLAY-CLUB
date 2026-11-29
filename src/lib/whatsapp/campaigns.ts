import { randomUUID } from "node:crypto";
import {
  WhatsAppCampaign as Campaign,
  CampaignRecipient,
  CampaignConsent,
  CampaignDispatchLock,
} from "../models/WhatsAppCampaign";
import {
  BotInbox,
  BotOutbound,
  BotConversation,
  BotOperation,
} from "../models/BotState";
import { WhatsAppLog } from "../models/WhatsAppLog";
import { ProductImage } from "../models/ProductImage";
import { getWhatsAppConfig } from "../models/WhatsAppConfig";
import { enqueueMessage } from "./outbox";
import { interactionId } from "./transport";
import { normalizePhoneNumber, validPhone } from "./identity";
import { validProductImageId } from "../productImages";
import { importCampaignContacts } from "./campaignImport";
export const campaignEnabled = () =>
  process.env.WHATSAPP_CAMPAIGNS_ENABLED !== "false";
export class CampaignError extends Error {}
export async function exclusions(phones: string[]) {
  const cfg = await getWhatsAppConfig();
  const consents = await CampaignConsent.find({ _id: { $in: phones } }).lean();
  const paused = await BotConversation.find({
    _id: { $in: phones },
    paused: true,
  })
    .select("_id")
    .lean();
  return new Map(
    phones.map((phone) => {
      const consent = consents.find((c) => c._id === phone);
      return [
        phone,
        phone === normalizePhoneNumber(cfg.botPhone)
          ? "Número del propio bot"
          : cfg.blacklistedPhones.some((p) => normalizePhoneNumber(p) === phone)
            ? "Contacto bloqueado"
            : consent?.optedOut
              ? "Baja de novedades"
              : !consent?.consentAt
                ? "Sin autorización registrada"
                : paused.some((p) => p._id === phone)
                  ? "En atención humana"
                  : "",
      ];
    }),
  );
}
export async function campaignAudit(
  type: string,
  campaignId: string,
  after: unknown,
) {
  await BotOperation.create({
    _id: randomUUID(),
    actor: "web-admin",
    actions: [{ type, campaignId }],
    after,
  });
}
export async function exclusion(phone: string, test = false) {
  const cfg = await getWhatsAppConfig();
  if (phone === normalizePhoneNumber(cfg.botPhone))
    return "Número del propio bot";
  if (cfg.blacklistedPhones.some((p) => normalizePhoneNumber(p) === phone))
    return "Contacto bloqueado";
  if (test) return "";
  const [consent, conversation] = await Promise.all([
    CampaignConsent.findById(phone).lean(),
    BotConversation.findById(phone).select("paused").lean(),
  ]);
  return consent?.optedOut
    ? "Baja de novedades"
    : !consent?.consentAt
      ? "Sin autorización registrada"
      : conversation?.paused
        ? "En atención humana"
        : "";
}
export async function campaignOptOut(phone: string) {
  await CampaignConsent.updateOne(
    { _id: phone },
    { $set: { optedOut: true, optedOutAt: new Date() } },
    { upsert: true },
  );
  await CampaignRecipient.updateMany(
    { phone, status: { $in: ["pending", "queued", "sending"] } },
    { $set: { status: "excluded", reason: "Baja de novedades" } },
  );
  const rows = await BotOutbound.find({
    to: phone,
    origin: "campaign",
    status: { $in: ["queued", "sending"] },
  })
    .select("_id")
    .lean();
  await BotOutbound.updateMany(
    { _id: { $in: rows.map((r) => r._id) } },
    { $set: { status: "cancelled", error: "Baja de novedades" } },
  );
  await WhatsAppLog.updateMany(
    { outboundId: { $in: rows.map((r) => r._id) } },
    { $set: { status: "cancelled" } },
  );
}
export async function campaignDetail(id: string) {
  const [campaign, recipients] = await Promise.all([
    Campaign.findById(id).lean(),
    CampaignRecipient.find({ campaignId: id }).sort({ createdAt: 1 }).lean(),
  ]);
  if (!campaign) throw new CampaignError("Campaña no encontrada");
  const tests = await BotOutbound.find({ campaignId: id, origin: "test" })
    .select("_id status kind createdAt error")
    .sort({ createdAt: -1 })
    .limit(10)
    .lean();
  return { campaign, recipients, tests };
}
export async function saveCampaign(id: string, b: any) {
  const current = await Campaign.findById(id).lean();
  if (!current || current.status !== "draft" || b.revision !== current.revision)
    throw new CampaignError(
      "El borrador cambió o ya fue iniciado. Recarga la campaña.",
    );
  if (
    typeof b.name !== "string" ||
    !b.name.trim() ||
    b.name.length > 100 ||
    typeof b.text !== "string" ||
    b.text.length > (b.imageId ? 1024 : 4000)
  )
    throw new CampaignError("Nombre o mensaje inválido");
  if (
    b.imageId &&
    (!validProductImageId(b.imageId) ||
      !(await ProductImage.exists({
        _id: b.imageId,
        purpose: { $in: ["campaign", "test"] },
      })))
  )
    throw new CampaignError("Imagen de campaña inválida");
  if (b.contactsText !== undefined) {
    if (
      b.consentConfirmed !== true ||
      typeof b.consentSource !== "string" ||
      !b.consentSource.trim() ||
      b.consentSource.length > 300
    )
      throw new CampaignError(
        "Confirma y registra la autorización de los contactos",
      );
    let parsed;
    try {
      parsed = importCampaignContacts(b.contactsText, b.country || "53");
    } catch (error) {
      throw new CampaignError((error as Error).message);
    }
    if (parsed.overLimit || parsed.rejected.length || !parsed.contacts.length)
      throw new CampaignError(
        "Corrige los números inválidos; máximo 100 destinatarios únicos",
      );
    await CampaignRecipient.deleteMany({ campaignId: id });
    const optedOut = await CampaignConsent.find({
      _id: { $in: parsed.contacts.map((c) => c.phone) },
      optedOut: true,
    })
      .select("_id")
      .lean();
    const accepted = parsed.contacts.filter(
      (c) => !optedOut.some((p) => p._id === c.phone),
    );
    if (accepted.length)
      await CampaignConsent.bulkWrite(
        accepted.map((c) => ({
          updateOne: {
            filter: { _id: c.phone },
            update: {
              $set: {
                consentAt: new Date(),
                source: b.consentSource.trim(),
                actor: "web-admin",
              },
            },
            upsert: true,
          },
        })),
      );
    const reasons = await exclusions(parsed.contacts.map((c) => c.phone));
    await CampaignRecipient.insertMany(
      parsed.contacts.map((row) => {
        const reason = reasons.get(row.phone) || "";
        return {
          _id: id + ":" + row.phone,
          campaignId: id,
          phone: row.phone,
          name: row.name,
          status: reason ? "excluded" : "pending",
          reason,
        };
      }),
    );
  }
  const result = await Campaign.findOneAndUpdate(
    { _id: id, status: "draft", revision: b.revision },
    {
      $set: {
        name: b.name.trim(),
        text: b.text.trim(),
        ...(b.imageId ? { imageId: b.imageId } : {}),
        ...(b.contactsText !== undefined
          ? { consentSource: b.consentSource.trim(), consentAt: new Date() }
          : {}),
      },
      ...(!b.imageId ? { $unset: { imageId: 1 } } : {}),
      $inc: { revision: 1 },
    },
    { returnDocument: "after" },
  );
  if (!result)
    throw new CampaignError("El borrador cambió. Vuelve a cargarlo.");
  await campaignAudit("CAMPAIGN_EDIT", id, { revision: result.revision });
  return result;
}
export async function campaignAction(id: string, b: any) {
  const current = await Campaign.findById(id).lean();
  if (!current) throw new CampaignError("Campaña no encontrada");
  const cfg = await getWhatsAppConfig();
  if (b.action === "clone") {
    const next = randomUUID();
    await Campaign.create({
      _id: next,
      name: (current.name + " · copia").slice(0, 100),
      text: current.text,
      imageId: current.imageId,
    });
    const rows = await CampaignRecipient.find({ campaignId: id }).lean();
    if (rows.length)
      await CampaignRecipient.insertMany(
        rows.map((r) => ({
          _id: next + ":" + r.phone,
          campaignId: next,
          phone: r.phone,
          name: r.name,
          status: "pending",
        })),
      );
    await Campaign.updateOne(
      { _id: next },
      {
        $set: {
          consentSource: current.consentSource,
          consentAt: current.consentAt,
        },
      },
    );
    return { id: next };
  }
  if (b.action === "restore_consent") {
    const phone = normalizePhoneNumber(b.phone);
    if (
      !validPhone(phone) ||
      b.confirm !== true ||
      typeof b.source !== "string" ||
      !b.source.trim() ||
      b.source.length > 300
    )
      throw new CampaignError("Registra la nueva autorización explícita");
    if (!(await CampaignRecipient.exists({ campaignId: id, phone })))
      throw new CampaignError("Contacto ajeno a esta campaña");
    await CampaignConsent.updateOne(
      { _id: phone },
      {
        $set: {
          optedOut: false,
          consentAt: new Date(),
          source: b.source.trim(),
          actor: "web-admin",
        },
        $unset: { optedOutAt: 1 },
      },
      { upsert: true },
    );
    await campaignAudit("CAMPAIGN_CONSENT_RESTORED", id, {
      phone,
      source: b.source.trim(),
    });
    return { success: true };
  }
  if (b.action === "skip_failed") {
    if (current.status !== "paused" || b.confirm !== true)
      throw new CampaignError(
        "Revisa y confirma la omisión en una campaña pausada",
      );
    const phone = normalizePhoneNumber(b.phone);
    await CampaignRecipient.updateOne(
      { campaignId: id, phone, status: { $in: ["failed", "uncertain"] } },
      {
        $set: {
          status: "excluded",
          reason: "Revisado y omitido por administrador; sin reenvío",
        },
      },
    );
    await campaignAudit("CAMPAIGN_SKIP_REVIEWED", id, { phone });
    return { success: true };
  }
  if (["start", "resume", "test"].includes(b.action)) {
    if ((process.env.WHATSAPP_PROVIDER || "bridge") !== "bridge")
      throw new CampaignError(
        "Las campañas de esta versión requieren el puente actual",
      );
    if (current.imageId && process.env.WHATSAPP_MEDIA_ENABLED === "false")
      throw new CampaignError("El envío de imágenes está desactivado");
    if (
      !campaignEnabled() ||
      cfg.botStatus !== "online" ||
      !cfg.lastPingAt ||
      Date.now() - cfg.lastPingAt.getTime() > 60000 ||
      Number(cfg.bridgeProtocol) < 3
    )
      throw new CampaignError(
        "Conecta el puente con soporte de imágenes y campañas (protocolo 3)",
      );
    if (
      !current.text?.trim() ||
      current.text.length > (current.imageId ? 1024 : 4000)
    )
      throw new CampaignError("Completa un mensaje válido");
    if (b.revision !== current.revision)
      throw new CampaignError("El contenido cambió; vuelve a revisarlo");
  }
  if (b.action === "test") {
    const owner = normalizePhoneNumber(process.env.ADMIN_PHONE_NUMBER || "");
    if (!validPhone(owner) || (await exclusion(owner, true)))
      throw new CampaignError(
        "El propietario no está configurado, está bloqueado o coincide con el bot. No se eligió otro destinatario.",
      );
    const key = `campaign-test:${id}:${current.revision}`;
    await enqueueMessage(owner, current.text, key, "bridge", undefined, {
      origin: "test",
      kind: current.imageId ? "image" : "text",
      imageId: current.imageId,
      campaignId: id,
    });
    await WhatsAppLog.updateOne(
      { messageId: key },
      {
        $setOnInsert: {
          senderPhone: owner,
          role: "admin",
          direction: "campaign",
          userMessage: "Prueba al propietario",
          botReply: current.text,
          messageId: key,
          outboundId: key,
          campaignId: id,
          imageId: current.imageId,
          status: "queued",
          expiresAt: new Date(Date.now() + 90 * 86400000),
        },
      },
      { upsert: true },
    );
    await campaignAudit("CAMPAIGN_OWNER_TEST", id, { outboundId: key });
    return { id: key };
  }
  if (b.action === "start") {
    if (b.confirm !== true)
      throw new CampaignError("Confirma el contenido y los destinatarios");
    if (current.status !== "draft")
      return { success: true, status: current.status };
    const rows = await CampaignRecipient.find({ campaignId: id }).lean();
    if (!rows.length || rows.length > 100 || !current.consentAt)
      throw new CampaignError(
        "Guarda hasta 100 contactos autorizados antes de iniciar",
      );
    const reasons = await exclusions(rows.map((r) => r.phone));
    let eligible = 0;
    await CampaignRecipient.bulkWrite(
      rows.map((row) => {
        const reason = reasons.get(row.phone) || "";
        if (!reason) eligible++;
        return {
          updateOne: {
            filter: { _id: row._id },
            update: {
              $set: { status: reason ? "excluded" : "pending", reason },
            },
          },
        };
      }),
    );
    if (!eligible) throw new CampaignError("No hay destinatarios elegibles");
    if (await Campaign.exists({ _id: { $ne: id }, active: true }))
      throw new CampaignError("Ya hay otra campaña activa o pausada");
    try {
      await Campaign.updateOne(
        { _id: id, status: "draft" },
        {
          $set: {
            status: "running",
            active: true,
            startedAt: new Date(),
            nextAt: new Date(),
            error: "",
          },
        },
      );
    } catch (e: any) {
      if (e.code === 11000)
        throw new CampaignError("Ya hay otra campaña activa o pausada");
      throw e;
    }
  } else if (b.action === "pause") {
    await Campaign.updateOne(
      { _id: id, status: "running" },
      { $set: { status: "paused" } },
    );
  } else if (b.action === "resume") {
    if (current.status !== "paused")
      throw new CampaignError("La campaña no está pausada");
    if (
      await CampaignRecipient.exists({
        campaignId: id,
        status: { $in: ["uncertain", "failed"] },
      })
    )
      throw new CampaignError(
        "Revisa los fallos o estados inciertos antes de reanudar; no se reenviarán automáticamente",
      );
    await Campaign.updateOne(
      { _id: id, status: "paused" },
      {
        $set: {
          status: "running",
          nextAt: new Date(Date.now() + 10000),
          error: "",
        },
      },
    );
  } else if (b.action === "cancel") {
    await Campaign.updateOne(
      { _id: id },
      { $set: { status: "cancelled", active: false } },
    );
    await CampaignRecipient.updateMany(
      { campaignId: id, status: { $in: ["pending", "queued", "sending"] } },
      { $set: { status: "cancelled", reason: "Cancelado por administrador" } },
    );
    await BotOutbound.updateMany(
      {
        campaignId: id,
        origin: "campaign",
        status: { $in: ["queued", "sending"] },
      },
      { $set: { status: "cancelled" } },
    );
    await WhatsAppLog.updateMany(
      {
        campaignId: id,
        direction: "campaign",
        status: { $in: ["queued", "sending"] },
      },
      { $set: { status: "cancelled" } },
    );
  } else throw new CampaignError("Acción desconocida");
  await campaignAudit("CAMPAIGN_" + String(b.action).toUpperCase(), id, {
    status: b.action,
  });
  return { success: true };
}
export async function campaignDelivery(id: string, status: string) {
  const protectedStates: Record<string, string[]> = {
    submitted: ["submitted", "sent", "delivered", "read", "failed"],
    sent: ["sent", "delivered", "read"],
    delivered: ["delivered", "read"],
    read: ["read"],
    failed: ["failed", "delivered", "read"],
  };
  const row = await CampaignRecipient.findOneAndUpdate(
    {
      outboundId: id,
      ...(protectedStates[status]
        ? { status: { $nin: protectedStates[status] } }
        : {}),
    },
    { $set: { status } },
    { returnDocument: "after" },
  ).lean();
  if (row && ["failed", "uncertain"].includes(status))
    await Campaign.updateOne(
      { _id: row.campaignId, active: true },
      {
        $set: {
          status: "paused",
          error: "Entrega fallida o incierta. Revisa antes de continuar.",
        },
      },
    );
  if (row && ["submitted", "sent"].includes(status))
    await Campaign.updateOne(
      { _id: row.campaignId, active: true },
      { $set: { nextAt: new Date(Date.now() + 10000) } },
    );
}
export async function allowCampaignSend(message: any) {
  if (message.origin !== "campaign") return true;
  const campaign = await Campaign.findById(message.campaignId).lean();
  if (!campaignEnabled() || campaign?.status !== "running") {
    await BotOutbound.updateOne(
      { _id: message._id, status: "sending" },
      {
        $set: {
          status: campaign?.status === "cancelled" ? "cancelled" : "queued",
        },
        $unset: { leaseUntil: 1 },
        $inc: { attempts: -1 },
      },
    );
    return false;
  }
  if (
    (await BotInbox.exists({
      status: { $in: ["receiving", "queued", "processing"] },
      expiresAt: { $gt: new Date() },
    })) ||
    (await BotOutbound.exists({
      origin: { $ne: "campaign" },
      status: { $in: ["queued", "sending", "submitted"] },
      expiresAt: { $gt: new Date() },
    }))
  ) {
    await BotOutbound.updateOne(
      { _id: message._id, status: "sending" },
      {
        $set: { status: "queued" },
        $unset: { leaseUntil: 1 },
        $inc: { attempts: -1 },
      },
    );
    await CampaignRecipient.updateOne(
      { outboundId: message._id },
      { $set: { status: "queued" } },
    );
    return false;
  }
  const reason = await exclusion(message.to);
  if (reason) {
    await BotOutbound.updateOne(
      { _id: message._id },
      { $set: { status: "cancelled", error: reason } },
    );
    await CampaignRecipient.updateOne(
      { outboundId: message._id },
      { $set: { status: "excluded", reason } },
    );
    return false;
  }
  return true;
}
export async function claimCampaignMessage() {
  if (!campaignEnabled()) return null;
  const owner = randomUUID();
  let lock;
  try {
    lock = await CampaignDispatchLock.findOneAndUpdate(
      {
        _id: "sender",
        $or: [{ until: { $lt: new Date() } }, { until: { $exists: false } }],
      },
      { $set: { owner, until: new Date(Date.now() + 20000) } },
      { upsert: true, returnDocument: "after" },
    );
  } catch (e: any) {
    if (e.code === 11000) return null;
    throw e;
  }
  try {
    if (!lock) return null;
    if (
      (await BotInbox.exists({
        status: { $in: ["receiving", "queued", "processing"] },
        expiresAt: { $gt: new Date() },
      })) ||
      (await BotOutbound.exists({
        origin: { $ne: "campaign" },
        status: { $in: ["queued", "sending", "submitted"] },
        expiresAt: { $gt: new Date() },
      }))
    )
      return null;
    const campaign = await Campaign.findOne({
      active: true,
      status: "running",
    }).lean();
    if (!campaign) return null;
    const uncertain = await BotOutbound.findOne({
      campaignId: campaign._id,
      origin: "campaign",
      status: { $in: ["sending", "submitted"] },
      leaseUntil: { $lte: new Date() },
    }).lean();
    if (uncertain) {
      await BotOutbound.updateOne(
        { _id: uncertain._id },
        {
          $set: {
            status: "uncertain",
            error: "Confirmación de envío no recibida",
          },
        },
      );
      await campaignDelivery(uncertain._id, "uncertain");
      return null;
    }
    if (
      await BotOutbound.exists({
        campaignId: campaign._id,
        origin: "campaign",
        status: { $in: ["sending", "submitted"] },
      })
    )
      return null;
    if (campaign.nextAt && campaign.nextAt > new Date()) return null;
    let message = await BotOutbound.findOne({
      campaignId: campaign._id,
      origin: "campaign",
      status: "queued",
    }).lean();
    if (!message) {
      const recipient = await CampaignRecipient.findOne({
        campaignId: campaign._id,
        status: "pending",
      })
        .sort({ createdAt: 1 })
        .lean();
      if (!recipient) {
        await Campaign.updateOne(
          { _id: campaign._id },
          { $set: { status: "completed", active: false } },
        );
        return null;
      }
      const reason = await exclusion(recipient.phone);
      if (reason) {
        await CampaignRecipient.updateOne(
          { _id: recipient._id },
          { $set: { status: "excluded", reason } },
        );
        return null;
      }
      const id = `campaign:${campaign._id}:${recipient.phone}`;
      await enqueueMessage(
        recipient.phone,
        campaign.text,
        id,
        "bridge",
        undefined,
        {
          origin: "campaign",
          kind: campaign.imageId ? "image" : "text",
          imageId: campaign.imageId,
          campaignId: campaign._id,
        },
      );
      const saved = await BotOutbound.findById(id).select("status").lean();
      await CampaignRecipient.updateOne(
        { _id: recipient._id },
        { $set: { status: saved?.status || "queued", outboundId: id } },
      );
      await WhatsAppLog.updateOne(
        { messageId: id },
        {
          $setOnInsert: {
            messageId: id,
            outboundId: id,
            senderPhone: recipient.phone,
            role: "admin",
            direction: "campaign",
            userMessage: "Campaña del negocio",
            botReply: campaign.text,
            imageId: campaign.imageId,
            campaignId: campaign._id,
            status: "queued",
            expiresAt: new Date(Date.now() + 90 * 86400000),
          },
        },
        { upsert: true },
      );
      message = await BotOutbound.findById(id).lean();
    }
    if (!message) return null;
    if (message.status !== "queued") return null;
    if (message.expiresAt <= new Date()) {
      await BotOutbound.updateOne(
        { _id: message._id },
        { $set: { status: "failed", error: "Trabajo caducado" } },
      );
      await campaignDelivery(message._id, "failed");
      return null;
    }
    await CampaignRecipient.updateOne(
      { campaignId: campaign._id, phone: message.to },
      { $set: { outboundId: message._id, status: "queued" } },
    );
    const claimed = await BotOutbound.findOneAndUpdate(
      { _id: message._id, status: "queued" },
      {
        $set: { status: "sending", leaseUntil: new Date(Date.now() + 90000) },
        $inc: { attempts: 1 },
      },
      { returnDocument: "after" },
    ).lean();
    if (claimed) {
      await Campaign.updateOne(
        { _id: campaign._id },
        { $set: { nextAt: new Date(Date.now() + 10000) } },
      );
      await CampaignRecipient.updateOne(
        { outboundId: claimed._id },
        { $set: { status: "sending" } },
      );
    }
    return claimed;
  } finally {
    await CampaignDispatchLock.deleteOne({ _id: "sender", owner });
  }
}
