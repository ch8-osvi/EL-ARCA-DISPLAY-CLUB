import mongoose from "mongoose";
import type { Snapshot } from "../snapshot";
import { createHash } from "node:crypto";

export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
type Player = {
  _id: string;
  uid: string;
  hash: string;
  rev: number;
  data?: Snapshot;
  backup?: Snapshot;
  op?: string;
  checksum?: string;
};
type Session = { _id: string; owner: string; uid: string; expires: Date };
type Limit = { _id: string; hits: number; expires: Date };
let connection: Promise<mongoose.Connection> | undefined;
export async function store() {
  const uri = process.env.TYCOON_MONGO_URI;
  if (!uri) throw Error("disabled");
  const u = new URL(uri);
  const local = u.hostname === "127.0.0.1" && !process.env.VERCEL;
  if (
    u.pathname !== "/arca_tycoon" ||
    (!local &&
      (u.protocol !== "mongodb+srv:" ||
        !u.hostname.endsWith(".mongodb.net") ||
        decodeURIComponent(u.username) !== "tycoon_player" ||
        !u.password ||
        u.search))
  )
    throw Error("isolation");
  if (!connection)
    connection = mongoose
      .createConnection(uri, {
        dbName: "arca_tycoon",
        autoIndex: false,
        autoCreate: false,
        maxPoolSize: 5,
        serverSelectionTimeoutMS: 4000,
        bufferCommands: false,
      })
      .asPromise()
      .catch(() => {
        connection = undefined;
        throw Error("offline");
      });
  const db = (await connection).db!;
  return {
    players: db.collection<Player>("players"),
    sessions: db.collection<Session>("sessions"),
    limits: db.collection<Limit>("limits"),
  };
}
export async function allowed(key: string, max: number, period = 900000) {
  const bucket = Math.floor(Date.now() / period);
  const { limits } = await store();
  const result = await limits.findOneAndUpdate(
    { _id: digest(key + ":" + bucket) },
    {
      $inc: { hits: 1 },
      $setOnInsert: { expires: new Date((bucket + 2) * period) },
    },
    { upsert: true, returnDocument: "after" },
  );
  return !!result && result.hits <= max;
}
