import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import {
  BotContact,
  BotConversation,
  BotInbox,
  BotOutbound,
  BotOperation,
} from "@/lib/models/BotState";
import { escapeRegex } from "@/lib/security/validation";
import { normalizePhoneNumber, validPhone } from "@/lib/whatsapp/identity";
import {
  requestProfilePhotos,
  profilePhotoMetadata,
} from "@/lib/whatsapp/profiles";
import { setAttention } from "@/lib/whatsapp/attention";
import { randomUUID } from "node:crypto";
import { getHavanaDateKey } from "@/lib/dateUtils";
import { adminPage, PaginationError } from "@/lib/security/pagination";
import mongoose from "mongoose";
export const dynamic = "force-dynamic";
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    await connect();
    const q = new URL(req.url).searchParams;
    const phone = q.get("phone");
    if (phone) {
      if (!validPhone(phone)) return json({ error: "Número inválido" }, 400);
      const before = q.get("before");
      const filter: any = { senderPhone: phone, deletedAt: { $exists: false } };
      if (before) {
        const [date, id] = before.split("|");
        if (
          !/^[a-f0-9]{24}$/i.test(id || "") ||
          !Number.isFinite(Date.parse(date))
        )
          return json({ error: "Cursor inválido" }, 400);
        const { default: mongoose } = await import("mongoose");
        filter.$or = [
          { createdAt: { $lt: new Date(date) } },
          {
            createdAt: new Date(date),
            _id: { $lt: new mongoose.Types.ObjectId(id) },
          },
        ];
      }
      const [messages, profile, conversation] = await Promise.all([
        WhatsAppLog.find(filter)
          .sort({ createdAt: -1, _id: -1 })
          .limit(51)
          .lean(),
        BotContact.findById(phone)
          .select("name alias review photoExpiresAt photo")
          .lean(),
        BotConversation.findById(phone).select("paused context").lean(),
      ]);
      const page = messages.slice(0, 50),
        oldest = page[page.length - 1];
      return json({
        messages: page.reverse(),
        hasMore: messages.length > 50,
        cursor: oldest
          ? `${new Date(oldest.createdAt!).toISOString()}|${oldest._id}`
          : null,
        profile: profile
          ? {
              name: profile.name,
              alias: profile.alias,
              review: profile.review,
              ...profilePhotoMetadata(profile),
            }
          : null,
        paused: !!conversation?.paused,
      });
    }
    const page = adminPage(q.get("page"));
    const match: any = {
      deletedAt: { $exists: false },
      direction: { $ne: "campaign" },
      senderPhone: /^\d{8,15}$/,
    };
    if (q.get("clients") === "true") match.role = "client";
    if (q.get("period") === "today")
      match.$expr = {
        $eq: [
          {
            $dateToString: {
              date: "$createdAt",
              format: "%Y-%m-%d",
              timezone: "America/Havana",
            },
          },
          getHavanaDateKey(),
        ],
      };
    const search = (q.get("search") || "").trim().slice(0, 100),
      status = q.get("status");
    const filters: any = {};
    if (search)
      filters.$or = ["_id", "profile.name", "profile.alias"].map((key) => ({
        [key]: new RegExp(escapeRegex(search), "i"),
      }));
    if (status === "human") filters["conversation.paused"] = true;
    if (status === "review" || status === "resolved")
      filters["profile.review"] = status;
    if (status === "pending")
      filters["latest.status"] = {
        $in: ["received", "processing", "queued", "sending", "submitted"],
      };
    if (status === "failed") filters["latest.status"] = "failed";
    const rows = await WhatsAppLog.aggregate([
      { $match: match },
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $group: {
          _id: "$senderPhone",
          latest: { $first: "$$ROOT" },
          count: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "botcontacts",
          localField: "_id",
          foreignField: "_id",
          as: "profile",
        },
      },
      { $unwind: { path: "$profile", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "botconversations",
          localField: "_id",
          foreignField: "_id",
          as: "conversation",
        },
      },
      { $unwind: { path: "$conversation", preserveNullAndEmptyArrays: true } },
      { $match: filters },
      { $sort: { "latest.createdAt": -1, _id: 1 } },
      {
        $project: {
          _id: 1,
          photoExpiresAt: "$profile.photoExpiresAt",
          hasPhoto: {
            $and: [
              { $gt: ["$profile.photoExpiresAt", new Date()] },
              { $ne: [{ $ifNull: ["$profile.photo", ""] }, ""] },
            ],
          },
          name: "$profile.name",
          alias: "$profile.alias",
          review: "$profile.review",
          paused: "$conversation.paused",
          lastAt: "$latest.createdAt",
          lastMessage: "$latest.userMessage",
          status: "$latest.status",
          count: 1,
        },
      },
      {
        $facet: {
          rows: [{ $skip: (page - 1) * 40 }, { $limit: 40 }],
          total: [{ $count: "n" }],
        },
      },
    ]);
    return json({
      rows: rows[0]?.rows || [],
      total: rows[0]?.total?.[0]?.n || 0,
      page,
    });
  } catch (error) {
    if (error instanceof PaginationError)
      return json({ error: error.message }, 400);
    return json({ error: "No se pudieron cargar las conversaciones." }, 503);
  }
}
export async function PATCH(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    const b = await req.json();
    if (!b || typeof b !== "object" || Array.isArray(b))
      return json({ error: "Solicitud inválida" }, 400);
    if (!["photos", "pause", "resume", "profile", "photo"].includes(b.action))
      return json({ error: "Acción inválida" }, 400);
    if (
      b.action === "profile" &&
      (typeof b.alias !== "string" ||
        b.alias.length > 100 ||
        !["open", "review", "resolved"].includes(b.review))
    )
      return json({ error: "Datos inválidos" }, 400);
    await connect();
    if (b.action === "photos") {
      if (
        !Array.isArray(b.phones) ||
        b.phones.length > 40 ||
        b.phones.some((p: unknown) => typeof p !== "string" || !validPhone(p))
      )
        return json({ error: "Lista de contactos inválida" }, 400);
      const phones = [...new Set<string>(b.phones)];
      const known = await WhatsAppLog.distinct("senderPhone", {
        senderPhone: { $in: phones },
        deletedAt: { $exists: false },
      });
      await requestProfilePhotos(known);
      return json({ success: true });
    }
    const phone = normalizePhoneNumber(b.phone);
    if (
      !validPhone(phone) ||
      !(await WhatsAppLog.exists({ senderPhone: phone }))
    )
      return json({ error: "Cliente no encontrado" }, 400);
    if (b.action === "pause" || b.action === "resume")
      await mongoose.connection.transaction(async () => {
        await setAttention(phone, b.action === "pause", "web-admin");
      });
    else if (b.action === "profile") {
      await mongoose.connection.transaction(async () => {
        await BotContact.updateOne(
          { _id: phone },
          { $set: { alias: b.alias.trim(), review: b.review } },
          { upsert: true },
        );
        await BotOperation.create({
          _id: randomUUID(),
          actor: "web-admin",
          actions: [{ type: "CONTACT_PROFILE", phone }],
          after: { alias: b.alias.trim(), review: b.review },
        });
      });
    } else if (b.action === "photo") {
      await requestProfilePhotos([phone]);
    } else return json({ error: "Acción inválida" }, 400);
    return json({ success: true });
  } catch (error) {
    if (error instanceof SyntaxError)
      return json({ error: "JSON inválido" }, 400);
    return json({ error: "No se pudo guardar el cambio." }, 503);
  }
}
