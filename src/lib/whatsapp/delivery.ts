import { BotOutbound } from "@/lib/models/BotState";
import { WhatsAppLog } from "@/lib/models/WhatsAppLog";
import { campaignDelivery } from "./campaigns";
export type DeliveryStatus =
  | "submitted"
  | "sent"
  | "delivered"
  | "read"
  | "failed";
const higher: Record<DeliveryStatus, string[]> = {
  submitted: ["sent", "delivered", "read", "failed"],
  sent: ["delivered", "read"],
  delivered: ["read"],
  read: [],
  failed: ["sent", "delivered", "read"],
};
export async function advanceDelivery(
  id: string,
  status: DeliveryStatus,
  providerId = "",
) {
  if (!id || !Object.hasOwn(higher, status)) return null;
  const changed = await BotOutbound.findOneAndUpdate(
    {
      _id: id,
      provider: "bridge",
      status: { $nin: [status, ...higher[status]] },
    },
    {
      $set: {
        status,
        [status + "At"]: new Date(),
        ...(providerId ? { providerId: providerId.slice(0, 200) } : {}),
        deliveryLogPending: true,
        error: status === "failed" ? "El puente no pudo enviar el mensaje" : "",
      },
      ...(status !== "submitted" ? { $unset: { leaseUntil: 1 } } : {}),
    },
    { returnDocument: "after" },
  );
  // A duplicate may be repairing a previously failed local log write.
  const message =
    changed ||
    (await BotOutbound.findOne({ _id: id, provider: "bridge" }).lean());
  if (!message || !Object.hasOwn(higher, message.status)) return message;
  const committedStatus = message.status as DeliveryStatus;
  if (message)
    await WhatsAppLog.updateMany(
      {
        status: { $nin: [committedStatus, ...higher[committedStatus]] },
        $or: [
          { outboundId: id },
          { messageId: id },
          ...(id.startsWith("reply:") ? [{ messageId: id.slice(6) }] : []),
        ],
      },
      { $set: { status: committedStatus } },
    );
  if (message.origin === "campaign" && (changed || message.deliveryLogPending))
    await campaignDelivery(id, committedStatus);
  await BotOutbound.updateOne(
    { _id: id, status: committedStatus },
    { $set: { deliveryLogPending: false } },
  );
  return message;
}
