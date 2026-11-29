import { WhatsAppLog } from "@/lib/models/WhatsAppLog";

export type ProviderDeliveryStatus = "sent" | "delivered" | "read" | "failed";
const protectedStates: Record<ProviderDeliveryStatus, string[]> = {
  sent: ["sent", "delivered", "read"],
  delivered: ["delivered", "read"],
  read: ["read"],
  failed: ["failed", "delivered", "read"],
};

/** Repeated receipts can repair a stale log without lowering a later delivery state. */
export async function syncProviderDeliveryLog(
  id: string,
  status: ProviderDeliveryStatus,
) {
  if (!id || !Object.hasOwn(protectedStates, status)) return;
  await WhatsAppLog.updateMany(
    {
      status: { $nin: protectedStates[status] },
      $or: [
        { outboundId: id },
        { messageId: id },
        ...(id.startsWith("reply:") ? [{ messageId: id.slice(6) }] : []),
      ],
    },
    { $set: { status } },
  );
}
