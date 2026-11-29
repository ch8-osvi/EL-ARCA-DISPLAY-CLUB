import mongoose, { Schema } from "mongoose";
const model = (name: string, schema: Schema) =>
  mongoose.models[name] || mongoose.model(name, schema);
const inbox = new Schema(
  {
    _id: String,
    phone: String,
    chatJid: String,
    text: String,
    audio: Schema.Types.Mixed,
    provider: String,
    reply: String,
    status: String,
    attempts: { type: Number, default: 0 },
    leaseUntil: Date,
    expiresAt: Date,
    error: String,
    role: String,
    receivedAt: Date,
    nextAttemptAt: Date,
    owner: String,
    groupedInto: String,
    startedAt: Date,
    completedAt: Date,
  },
  { timestamps: true },
);
inbox.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
inbox.index({ phone: 1, provider: 1, createdAt: -1 });
inbox.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
export const BotInbox = model("BotInbox", inbox);
const outbound = new Schema(
  {
    _id: String,
    to: String,
    chatJid: String,
    text: String,
    provider: { type: String, default: "bridge" },
    manualRequestHash: String,
    status: { type: String, default: "queued" },
    leaseUntil: Date,
    attempts: { type: Number, default: 0 },
    error: String,
    providerId: String,
    deliveryLogPending: Boolean,
    kind: { type: String, default: "text" },
    origin: { type: String, default: "service" },
    imageId: String,
    productId: String,
    campaignId: String,
    mediaToken: { type: String, index: true },
    expiresAt: Date,
    automatic: Boolean,
    attentionEpoch: Number,
    sentAt: Date,
    deliveredAt: Date,
    readAt: Date,
  },
  { timestamps: true },
);
outbound.index({ status: 1, createdAt: 1 });
outbound.index({ provider: 1, providerId: 1 });
outbound.index({ provider: 1, deliveryLogPending: 1, updatedAt: 1 });
outbound.index({ campaignId: 1, origin: 1, status: 1 });
outbound.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const BotOutbound = model("BotOutbound", outbound);
const conversation = new Schema(
  {
    _id: String,
    paused: { type: Boolean, default: false },
    turns: [{ sender: String, text: String, time: Date }],
    quotedUSD: Number,
    quotedProductId: String,
    context: Schema.Types.Mixed,
    attentionEpoch: { type: Number, default: 0 },
    expiresAt: Date,
  },
  { timestamps: true },
);
conversation.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const BotConversation = model("BotConversation", conversation);
const contact = new Schema(
  {
    _id: String,
    name: String,
    alias: String,
    review: {
      type: String,
      enum: ["open", "review", "resolved"],
      default: "open",
    },
    lastSeenAt: Date,
    photo: String,
    photoExpiresAt: Date,
    photoRequestedAt: Date,
    photoLeaseUntil: Date,
    photoOwner: String,
  },
  { timestamps: true },
);
contact.index({ lastSeenAt: -1 });
contact.index({ photoExpiresAt: 1 });
export const BotContact = model("BotContact", contact);
const pending = new Schema(
  {
    _id: String,
    actor: String,
    actions: Schema.Types.Mixed,
    snapshot: Schema.Types.Mixed,
    rateSnapshot: Number,
    preview: String,
    expiresAt: Date,
    status: { type: String, default: "pending" },
  },
  { timestamps: true },
);
pending.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const BotPending = model("BotPending", pending);
export const BotOperation = model(
  "BotOperation",
  new Schema(
    {
      _id: String,
      actor: String,
      actions: Schema.Types.Mixed,
      results: [String],
      before: Schema.Types.Mixed,
      after: Schema.Types.Mixed,
    },
    { timestamps: true },
  ),
);
