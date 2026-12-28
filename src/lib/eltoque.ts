import mongoose, { Schema } from "mongoose";
import dbConnect from "@/lib/mongoose";
import {
  ELTOQUE_REFRESH_MS,
  ELTOQUE_STALE_MS,
  parseElToqueResponse,
  parseHistory,
  dayKey,
} from "@/lib/eltoqueValidation";

const schema = new Schema({
  _id: String,
  rate: Number,
  version: String,
  calculation: String,
  failures: Number,
  history: [{ date: String, rate: Number, _id: false }],
  providerDate: String,
  fetchedAt: Date,
  periodFrom: Date,
  periodTo: Date,
  nextAttemptAt: Date,
  lastError: String,
});
const State =
  mongoose.models.ElToqueApiState || mongoose.model("ElToqueApiState", schema);

async function cached(_id: string) {
  await dbConnect();
  const now = new Date();
  const previous = (await State.findById(_id).lean()) as any;
  // Only one instance may bypass the old cache on the first V2 read.
  const migrate =
    _id === "usd-cup" &&
    previous?.fetchedAt &&
    !previous.version &&
    previous.failures == null;
  if (!migrate && previous?.nextAttemptAt > now) return previous;
  if (!previous?.nextAttemptAt)
    try {
      await State.updateOne(
        { _id },
        { $setOnInsert: { nextAttemptAt: new Date(0) } },
        { upsert: true },
      );
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
  // Atomic lease limits retries across server instances, including provider failures.
  const lease = await State.findOneAndUpdate(
    migrate
      ? { _id, failures: { $exists: false }, version: { $exists: false } }
      : { _id, nextAttemptAt: { $lte: now } },
    {
      $set: {
        ...(migrate ? { failures: 0 } : {}),
        nextAttemptAt: new Date(now.getTime() + 300000),
      },
    },
    { returnDocument: "after" },
  ).lean();
  if (lease) {
    try {
      if (!process.env.ELTOQUE_API_TOKEN) throw new Error("API no configurada");

      const historical = _id === "usd-history";
      const request = (path: string) =>
        fetch("https://tasas.eltoque.com/" + path, {
          headers: { Authorization: "Bearer " + process.env.ELTOQUE_API_TOKEN },
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
      let response = await request(
        historical
          ? "v2/historico?moneda=USD&desde=" +
              dayKey(now, 91) +
              "&hasta=" +
              dayKey(now)
          : "v2/tasas",
      );
      let version = "v2";
      if (!historical && response.status === 404) {
        version = "v1";
        response = await request("v1/trmi");
      }
      if (!response.ok) throw Error("Proveedor no disponible");
      const body = await response.json();
      const parsed = historical
        ? parseHistory(body, now)
        : parseElToqueResponse(body, now, version);
      if (
        "rate" in parsed &&
        previous?.rate &&
        Math.abs(parsed.rate - previous.rate) > previous.rate * 0.2
      )
        throw Error("Variación anómala");
      await State.updateOne(
        { _id, nextAttemptAt: (lease as any).nextAttemptAt },
        {
          $set: {
            ...parsed,
            fetchedAt: now,
            failures: 0,
            lastError: null,
            nextAttemptAt: new Date(now.getTime() + ELTOQUE_REFRESH_MS),
          },
        },
      );
    } catch {
      await State.updateOne(
        { _id, nextAttemptAt: (lease as any).nextAttemptAt },
        {
          $set: {
            failures: (previous?.failures || 0) + 1,
            nextAttemptAt: new Date(
              +now +
                Math.min(
                  ELTOQUE_REFRESH_MS,
                  300000 * 2 ** (previous?.failures || 0),
                ),
            ),
            lastError:
              "No se pudo verificar la API de elTOQUE. Se conserva la última referencia válida.",
          },
        },
      );
    }
  }
  return (await State.findById(_id).lean()) as any;
}
export async function getElToqueHistory(): Promise<
  { date: string; rate: number }[]
> {
  const state = await cached("usd-history");
  return state?.lastError ? [] : state?.history || [];
}
export async function getElToqueRate() {
  const state = await cached("usd-cup");
  const ageMs = state?.fetchedAt
    ? Math.max(0, Date.now() - new Date(state.fetchedAt).getTime())
    : null;
  return {
    success: Number.isFinite(state?.rate) && state.rate >= 1,
    rate: state?.rate ?? null,
    version: state?.version ?? null,
    calculation: state?.calculation ?? null,
    source: "eltoque_api",
    updatedAt: state?.fetchedAt ?? null,
    providerDate: state?.providerDate ?? null,
    periodFrom: state?.periodFrom ?? null,
    periodTo: state?.periodTo ?? null,
    stale:
      !state?.version ||
      !state.periodTo ||
      Date.now() - Number(state.periodTo) >= ELTOQUE_STALE_MS ||
      ageMs === null ||
      ageMs >= ELTOQUE_STALE_MS,
    ageMs,
    warning: state?.lastError ?? null,
  };
}
