import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  _id: { type: String, required: true },
  width: { type: Number, required: true },
  height: { type: Number, required: true },
  purpose: { type: String, default: "product" },
  createdAt: { type: Date, default: Date.now },
});
export const ProductImage =
  mongoose.models.ProductImage || mongoose.model("ProductImage", schema);
