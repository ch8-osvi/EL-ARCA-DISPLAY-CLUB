import mongoose, { Schema, Document, Model } from "mongoose";

export interface IStockHistory extends Document {
  requestId?: string;
  requestHash?: string;
  productId: string;
  productName: string;
  type: "entrada" | "salida" | "merma" | "retirado";
  qty: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdAt: Date;
}

const StockHistorySchema = new Schema<IStockHistory>(
  {
    requestId: { type: String, unique: true, sparse: true },
    requestHash: String,
    productId: { type: String, required: true, index: true },
    productName: { type: String, required: true },
    type: {
      type: String,
      enum: ["entrada", "salida", "merma", "retirado"],
      required: true,
    },
    qty: { type: Number, required: true, min: 1 },
    stockBefore: { type: Number, required: true, min: 0 },
    stockAfter: { type: Number, required: true, min: 0 },
    reason: { type: String, default: "" },
  },
  { timestamps: true },
);

StockHistorySchema.index({ productId: 1, createdAt: -1, _id: -1 });
export const StockHistory: Model<IStockHistory> =
  mongoose.models.StockHistory ||
  mongoose.model<IStockHistory>("StockHistory", StockHistorySchema);
