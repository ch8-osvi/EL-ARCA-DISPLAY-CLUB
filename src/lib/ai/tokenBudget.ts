import mongoose, { Schema } from "mongoose";
import { randomUUID } from "node:crypto";
import connect from "../mongoose";
import { WhatsAppLog } from "../models/WhatsAppLog";
const schema = new Schema({
  _id: String,
  cutover: Date,
  owner: String,
  until: Date,
  entries: [{ _id: String, tokens: Number, expiresAt: Date }],
});
const Budget =
  mongoose.models.BotTokenBudget || mongoose.model("BotTokenBudget", schema);
/** Reservations and completed usage share one atomic document; old logs are counted only before cutover. */
export async function reserveTokens(tokens: number) {
  await connect();
  const owner = randomUUID(),
    now = new Date();
  let budget;
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      budget = await Budget.findOneAndUpdate(
        {
          _id: "global",
          $or: [{ until: { $lte: new Date() } }, { until: { $exists: false } }],
        },
        {
          $set: { owner, until: new Date(Date.now() + 15000) },
          $setOnInsert: { cutover: now, entries: [] },
        },
        { upsert: true, returnDocument: "after" },
      );
      break;
    } catch (error: any) {
      if (error.code !== 11000) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  if (!budget) throw new Error("Presupuesto IA ocupado; vuelve a intentarlo.");
  try {
    const since = new Date(Date.now() - 86400000);
    const old = await WhatsAppLog.aggregate([
      { $match: { createdAt: { $gte: since, $lt: budget.cutover } } },
      { $group: { _id: null, tokens: { $sum: "$tokens" } } },
    ]);
    const entries = (budget.entries || []).filter(
      (e: any) => e.expiresAt > now,
    );
    const limit = Number(process.env.BOT_DAILY_TOKEN_LIMIT) || 200000;
    if (
      (old[0]?.tokens || 0) +
        entries.reduce((n: number, e: any) => n + e.tokens, 0) +
        tokens >
      limit
    )
      throw new Error(
        "Se alcanzó el presupuesto diario de IA. Solicita atención humana.",
      );
    entries.push({
      _id: owner,
      tokens,
      expiresAt: new Date(Date.now() + 86400000),
    });
    await Budget.updateOne(
      { _id: "global", owner },
      { $pull: { entries: { expiresAt: { $lte: now } } } },
    );
    const saved = await Budget.updateOne(
      { _id: "global", owner, until: { $gt: new Date() } },
      {
        $push: { entries: entries[entries.length - 1] },
        $unset: { owner: 1, until: 1 },
      },
    );
    if (!saved.matchedCount)
      throw new Error("No se pudo reservar el presupuesto IA.");
    return async (actual: number) => {
      await Budget.updateOne(
        { _id: "global", "entries._id": owner },
        { $set: { "entries.$.tokens": Math.max(0, Math.ceil(actual)) } },
      );
    };
  } finally {
    await Budget.updateOne(
      { _id: "global", owner },
      { $unset: { owner: 1, until: 1 } },
    );
  }
}
