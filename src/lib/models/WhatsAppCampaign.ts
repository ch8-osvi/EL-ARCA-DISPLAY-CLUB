import mongoose, { Schema } from "mongoose";
const model = (name: string, schema: Schema) =>
  mongoose.models[name] || mongoose.model(name, schema);
const campaign = new Schema(
  {
    _id: String,
    name: String,
    text: String,
    imageId: String,
    status: { type: String, default: "draft" },
    active: { type: Boolean, default: false },
    revision: { type: Number, default: 0 },
    consentSource: String,
    consentAt: Date,
    startedAt: Date,
    nextAt: Date,
    error: String,
    actor: String,
  },
  { timestamps: true },
);
campaign.index(
  { active: 1 },
  { unique: true, partialFilterExpression: { active: true } },
);
export const WhatsAppCampaign = model("WhatsAppCampaign", campaign);
const recipient = new Schema(
  {
    _id: String,
    campaignId: { type: String, index: true },
    phone: String,
    name: String,
    status: { type: String, default: "pending" },
    reason: String,
    outboundId: String,
  },
  { timestamps: true },
);
recipient.index({ campaignId: 1, phone: 1 }, { unique: true });
recipient.index({ campaignId: 1, status: 1, createdAt: 1 });
recipient.index({ outboundId: 1 });
export const CampaignRecipient = model("CampaignRecipient", recipient);
const consent = new Schema(
  {
    _id: String,
    optedOut: { type: Boolean, default: false },
    consentAt: Date,
    source: String,
    actor: String,
    optedOutAt: Date,
  },
  { timestamps: true },
);
export const CampaignConsent = model("CampaignConsent", consent);
export const CampaignDispatchLock = model(
  "CampaignDispatchLock",
  new Schema({ _id: String, owner: String, until: Date }),
);
