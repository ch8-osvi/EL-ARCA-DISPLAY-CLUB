import connect from "@/lib/mongoose";
import mongoose, { Schema } from "mongoose";
const schema = new Schema({ _id: String, count: Number, expiresAt: Date });
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Limit =
  mongoose.models.RequestLimit || mongoose.model("RequestLimit", schema);
export async function allowRequest(
  scope: string,
  max: number,
  seconds: number,
) {
  await connect();
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const filter = { _id: scope + ":" + bucket };
  const update = {
    $inc: { count: 1 },
    $setOnInsert: { expiresAt: new Date((bucket + 2) * seconds * 1000) },
  };
  let doc;
  try {
    doc = await Limit.findOneAndUpdate(filter, update, {
      upsert: true,
      returnDocument: "after",
    });
  } catch (error) {
    // Concurrent first requests can race on the unique bucket ID.
    if ((error as { code?: number })?.code !== 11000) throw error;
    doc = await Limit.findOneAndUpdate(filter, update, {
      returnDocument: "after",
    });
  }
  return !!doc && doc.count <= max;
}
