import mongoose, { Schema } from "mongoose";
const schema = new Schema(
  {
    _id: String,
    hours: String,
    address: String,
    contact: String,
    warranty: String,
    delivery: String,
  },
  { timestamps: true },
);
export const BotKnowledge =
  mongoose.models.BotKnowledge || mongoose.model("BotKnowledge", schema);
