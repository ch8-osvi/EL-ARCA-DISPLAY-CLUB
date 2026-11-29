import { requireAdmin } from "@/lib/security/admin";
import connect from "@/lib/mongoose";
import { BotInbox, BotOutbound } from "@/lib/models/BotState";
import { getWhatsAppConfig } from "@/lib/models/WhatsAppConfig";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  await connect();
  const pending = {
    status: { $in: ["queued", "processing"] },
    expiresAt: { $gt: new Date() },
  };
  const [inbound, outbound, oldest, failed, samples, cfg] = await Promise.all([
    BotInbox.countDocuments(pending),
    BotOutbound.countDocuments({
      status: { $in: ["queued", "sending", "submitted"] },
      expiresAt: { $gt: new Date() },
    }),
    BotInbox.findOne(pending).sort({ createdAt: 1 }).select("createdAt").lean(),
    BotInbox.countDocuments({ status: "failed" }),
    BotInbox.find({
      completedAt: { $exists: true },
      startedAt: { $exists: true },
    })
      .sort({ completedAt: -1 })
      .limit(200)
      .select("createdAt startedAt completedAt")
      .lean(),
    getWhatsAppConfig(),
  ]);
  const percentile = (values: number[]) =>
    values.length
      ? values.sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]
      : null;
  const delivered = await BotOutbound.find({ deliveredAt: { $exists: true } })
    .sort({ deliveredAt: -1 })
    .limit(200)
    .select("createdAt deliveredAt")
    .lean();
  return Response.json(
    {
      inbound,
      outbound,
      failed,
      oldestMs: oldest ? Date.now() - new Date(oldest.createdAt).getTime() : 0,
      processingP95: percentile(
        samples.map(
          (s) =>
            new Date(s.completedAt).getTime() - new Date(s.startedAt).getTime(),
        ),
      ),
      waitingP95: percentile(
        samples.map(
          (s) =>
            new Date(s.startedAt).getTime() - new Date(s.createdAt).getTime(),
        ),
      ),
      deliveryP95: percentile(
        delivered.map(
          (s) =>
            new Date(s.deliveredAt).getTime() - new Date(s.createdAt).getTime(),
        ),
      ),
      sampleCount: samples.length,
      bridgeConnected:
        cfg.botStatus === "online" &&
        !!cfg.lastPingAt &&
        Date.now() - cfg.lastPingAt.getTime() < 60000,
      aiConfigured: !!(
        process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY
      ),
      generatedAt: new Date(),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
