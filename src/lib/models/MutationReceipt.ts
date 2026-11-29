import mongoose, { Schema } from "mongoose";

// Kept with the business history: expiry would make an old retry unsafe.
const schema = new Schema(
  {
    _id: String,
    kind: { type: String, required: true },
    requestHash: { type: String, required: true },
    entityId: { type: String, required: true },
  },
  { timestamps: true },
);

export const MutationReceipt =
  mongoose.models.MutationReceipt || mongoose.model("MutationReceipt", schema);
