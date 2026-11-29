import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { BotContact } from "@/lib/models/BotState";
import { validPhone } from "@/lib/whatsapp/identity";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  const phone = new URL(req.url).searchParams.get("phone") || "";
  if (!validPhone(phone)) return new Response(null, { status: 400 });
  await connect();
  const contact = await BotContact.findOne({
    _id: phone,
    photoExpiresAt: { $gt: new Date() },
  })
    .select("photo")
    .lean();
  if (!contact?.photo)
    return new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  return new Response(Buffer.from(contact.photo, "base64"), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
