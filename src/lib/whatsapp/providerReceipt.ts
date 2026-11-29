import { BotOutbound } from "@/lib/models/BotState";
import { syncProviderDeliveryLog } from "./deliveryLog";

/** Provider webhooks can arrive late or be repeated; delivered/read never regress. */
export async function applyMetaReceipt(id: unknown, status: unknown) {
  if (
    typeof id !== "string" ||
    !id.trim() ||
    id.length > 300 ||
    typeof status !== "string" ||
    !["sent", "delivered", "read", "failed"].includes(status)
  )
    return;
  const protectedStates =
    status === "failed"
      ? ["failed", "delivered", "read"]
      : status === "delivered"
        ? ["delivered", "read"]
        : status === "sent"
          ? ["sent", "delivered", "read"]
          : ["read"];
  await BotOutbound.updateOne(
    { provider: "meta", providerId: id, status: { $nin: protectedStates } },
    { $set: { status, [status + "At"]: new Date(), deliveryLogPending: true } },
  );
  // Read the committed state even for a duplicate or late event: a previous
  // attempt may have saved the outbound record but failed while updating logs.
  const message = await BotOutbound.findOne({
    provider: "meta",
    providerId: id,
  })
    .select("_id status")
    .lean();
  if (
    message &&
    ["sent", "delivered", "read", "failed"].includes(message.status)
  ) {
    await syncProviderDeliveryLog(message._id, message.status);
    await BotOutbound.updateOne(
      { _id: message._id, status: message.status },
      { $set: { deliveryLogPending: false } },
    );
  }
}
