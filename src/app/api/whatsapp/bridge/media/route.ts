import connect from "@/lib/mongoose";
import { verifyBridge } from "@/lib/security/bridge";
import { BotOutbound } from "@/lib/models/BotState";
import { outboundImage, MediaUnavailable } from "@/lib/whatsapp/media";
import { allowCampaignSend } from "@/lib/whatsapp/campaigns";
import { BotConversation } from "@/lib/models/BotState";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function GET(req: Request) {
  if (!verifyBridge(req, "")) return new Response(null, { status: 401 });
  const token = new URL(req.url).searchParams.get("token") || "";
  if (!/^[a-f0-9-]{36}$/i.test(token))
    return new Response(null, { status: 400 });
  try {
    await connect();
    const message = await BotOutbound.findOne({
      mediaToken: token,
      provider: "bridge",
      kind: "image",
      status: "sending",
      leaseUntil: { $gt: new Date() },
      expiresAt: { $gt: new Date() },
    }).lean();
    if (!message) return new Response(null, { status: 403 });
    if (message.automatic) {
      const c = await BotConversation.findById(message.to).lean();
      if (
        c?.paused ||
        (c?.attentionEpoch || 0) !== (message.attentionEpoch || 0)
      )
        return new Response(null, { status: 403 });
    }
    if (!(await allowCampaignSend(message)))
      return new Response(null, { status: 403 });
    const bytes = await outboundImage(message);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return new Response(null, {
      status: error instanceof MediaUnavailable ? error.status : 503,
      headers: { "Cache-Control": "no-store" },
    });
  }
}
