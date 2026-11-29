import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import {
  WhatsAppCampaign as Campaign,
  CampaignRecipient,
  CampaignConsent,
  CampaignDispatchLock,
} from "@/lib/models/WhatsAppCampaign";
import {
  campaignAction,
  campaignDetail,
  saveCampaign,
  campaignAudit,
  CampaignError,
  exclusions,
} from "@/lib/whatsapp/campaigns";
import { importCampaignContacts } from "@/lib/whatsapp/campaignImport";
import { getWhatsAppConfig } from "@/lib/models/WhatsAppConfig";
import { normalizePhoneNumber, validPhone } from "@/lib/whatsapp/identity";
import { adminPage, PaginationError } from "@/lib/security/pagination";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    await connect();
    const q = new URL(req.url).searchParams;
    const cfg = await getWhatsAppConfig();
    const owner = normalizePhoneNumber(process.env.ADMIN_PHONE_NUMBER || "");
    const info = {
      connected:
        cfg.botStatus === "online" &&
        !!cfg.lastPingAt &&
        Date.now() - cfg.lastPingAt.getTime() < 60000,
      protocol: cfg.bridgeProtocol || 1,
      ownerAvailable:
        validPhone(owner) && owner !== normalizePhoneNumber(cfg.botPhone),
      ownerMasked: owner ? "+…" + owner.slice(-4) : "Sin configurar",
      enabled: process.env.WHATSAPP_CAMPAIGNS_ENABLED !== "false",
      mediaEnabled: process.env.WHATSAPP_MEDIA_ENABLED !== "false",
    };
    if (q.get("id")) {
      if (!/^[a-f0-9-]{36}$/i.test(q.get("id")!))
        return json({ error: "Referencia inválida" }, 400);
      return json({ ...(await campaignDetail(q.get("id")!)), service: info });
    }
    const page = adminPage(q.get("page"));
    const [rows, total] = await Promise.all([
      Campaign.find({})
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 25)
        .limit(25)
        .lean(),
      Campaign.countDocuments(),
    ]);
    const progress = await CampaignRecipient.aggregate([
      { $match: { campaignId: { $in: rows.map((r) => r._id) } } },
      {
        $group: {
          _id: "$campaignId",
          total: { $sum: 1 },
          done: {
            $sum: {
              $cond: [
                {
                  $in: [
                    "$status",
                    [
                      "submitted",
                      "sent",
                      "delivered",
                      "read",
                      "excluded",
                      "failed",
                      "uncertain",
                      "cancelled",
                    ],
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]);
    return json({
      rows: rows.map((row) => ({
        ...row,
        progress: progress.find((p) => p._id === row._id) || {
          total: 0,
          done: 0,
        },
      })),
      total,
      page,
      service: info,
    });
  } catch (error) {
    if (error instanceof PaginationError)
      return json({ error: error.message }, 400);
    return json(
      {
        error:
          error instanceof CampaignError
            ? error.message
            : "No se pudieron cargar las campañas.",
      },
      503,
    );
  }
}
export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  if (Number(req.headers.get("content-length")) > 1200000)
    return json({ error: "Solicitud demasiado grande" }, 413);
  try {
    const b = await req.json();
    await connect();
    await Promise.all([
      Campaign.init(),
      CampaignRecipient.init(),
      CampaignConsent.init(),
      CampaignDispatchLock.init(),
    ]);
    if (b.action === "preview") {
      let parsed;
      try {
        parsed = importCampaignContacts(b.text, b.country || "53");
      } catch (e) {
        return json({ error: (e as Error).message }, 400);
      }
      const reasons = await exclusions(parsed.contacts.map((r) => r.phone));
      return json({
        ...parsed,
        contacts: parsed.contacts.map((r) => ({
          ...r,
          reason:
            reasons.get(r.phone) === "Sin autorización registrada"
              ? ""
              : reasons.get(r.phone) || "",
        })),
      });
    }
    // A separate transaction lock keeps campaign edits from blocking POS/inventory mutations.
    await CampaignDispatchLock.updateOne(
      { _id: "admin" },
      { $setOnInsert: { owner: "initial" } },
      { upsert: true },
    );
    const result = await mongoose.connection.transaction(async () => {
      await CampaignDispatchLock.updateOne(
        { _id: "admin" },
        { $set: { owner: randomUUID() } },
      );
      if (b.action === "create") {
        const id = randomUUID();
        await Campaign.create({
          _id: id,
          name: "Anuncio del asistente",
          text: "Hola, somos *El Arca Display Club*. Ya puedes consultar *precios, calidades y disponibilidad* con nuestro asistente automático. Escribe *HUMANO* si prefieres al equipo. Si no deseas recibir novedades, responde *BAJA*.",
        });
        await campaignAudit("CAMPAIGN_CREATE", id, {});
        return { id };
      }
      if (typeof b.id !== "string" || !/^[a-f0-9-]{36}$/i.test(b.id))
        throw new CampaignError("Campaña inválida");
      if (b.action === "save") return { campaign: await saveCampaign(b.id, b) };
      return campaignAction(b.id, b);
    });
    return json(result);
  } catch (error) {
    return json(
      {
        error:
          error instanceof CampaignError
            ? error.message
            : "No se guardó la operación. Revisa los datos y vuelve a intentarlo.",
      },
      409,
    );
  }
}
