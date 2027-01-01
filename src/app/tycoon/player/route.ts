import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { validate } from "../snapshot";
import { store, digest, allowed } from "./store";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const cookie = "__Host-tycoon25";
const age = 14 * 86400;
const options = {
  secure: true,
  httpOnly: true,
  sameSite: "strict" as const,
  path: "/",
};
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
};
const send = (status: number, body: object = {}) =>
  NextResponse.json(body, { status, headers });
const auth = z.strictObject({
  action: z.enum(["signup", "login"]),
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{4,24}$/),
  password: z.string().min(12).max(128),
});
const save = z.strictObject({
  action: z.literal("save"),
  rev: z.number().int().nonnegative(),
  op: z.uuid(),
  data: z.unknown(),
});
const random = () => randomBytes(32).toString("hex");
const config = { memoryCost: 19456, timeCost: 2, parallelism: 1 };
async function serve(req: NextRequest) {
  const token = req.cookies.get(cookie)?.value;
  const read = req.method === "GET";
  if (
    req.headers.get("x-tycoon") !== "25" ||
    (!read &&
      (req.headers.get("origin") !== req.nextUrl.origin ||
        req.headers.get("content-type") !== "application/json"))
  )
    return send(403);
  if (!process.env.TYCOON_MONGO_URI)
    return send(read ? 401 : 503, { unavailable: true });
  if (read && !token) return send(401);
  let body;
  if (!read) {
    if (Number(req.headers.get("content-length")) > 65536) return send(413);
    const stream = req.body?.getReader();
    if (!stream) return send(400);
    let raw = Buffer.alloc(0);
    for (;;) {
      const r = await stream.read();
      if (r.done) break;
      if (raw.length + r.value.length > 65536) {
        await stream.cancel();
        return send(413);
      }
      raw = Buffer.concat([raw, r.value]);
    }
    try {
      body = JSON.parse(raw.toString());
    } catch {
      return send(400);
    }
  }
  const { players, sessions } = await store();
  const key = digest(token || "");
  if (body?.action === "signup" || body?.action === "login") {
    const input = auth.parse(body);
    const id = digest(input.name);
    const ip = process.env.VERCEL
      ? req.headers.get("x-vercel-forwarded-for") || "shared"
      : "local";
    if (
      !(await allowed("ip:" + ip, 40)) ||
      !(await allowed("account:" + id, 10))
    )
      return send(429);
    let p;
    if (input.action === "signup") {
      p = {
        _id: id,
        uid: random(),
        hash: await hash(input.password, config),
        rev: 0,
      };
      try {
        await players.insertOne(p);
      } catch (e) {
        if ((e as { code?: number }).code === 11000) return send(409);
        throw e;
      }
    } else {
      p = await players.findOne({ _id: id });
      if (!p) {
        await hash(input.password, config);
        return send(401);
      }
      if (!(await verify(p.hash, input.password))) return send(401);
    }
    const fresh = random();
    await sessions.insertOne({
      _id: digest(fresh),
      owner: id,
      uid: p.uid,
      expires: new Date(Date.now() + age * 1000),
    });
    if (token) await sessions.deleteOne({ _id: key });
    const res = send(200, {
      uid: p.uid,
      rev: p.rev,
      data: p.data,
      backup: p.backup,
    });
    res.cookies.set(cookie, fresh, { ...options, maxAge: age });
    return res;
  }
  if (!token) return send(401);
  const session = await sessions.findOne({
    _id: key,
    expires: { $gt: new Date() },
  });
  if (!session) return send(401);
  if (
    req.headers.get("x-player-view") &&
    req.headers.get("x-player-view") !== session.uid
  )
    return send(403);
  if (!read && req.headers.get("x-player-view") !== session.uid)
    return send(403);
  const who = { _id: session.owner, uid: session.uid };
  if (!(await allowed("session:" + session.uid, 90, 60000))) return send(429);
  const p = await players.findOne(who);
  if (!p) return send(401);
  if (read)
    return send(200, {
      uid: p.uid,
      rev: p.rev,
      data: p.data,
      backup: p.backup,
      op: p.op,
    });
  if (body?.action === "logout" || body?.action === "delete") {
    if (body.action === "delete") {
      z.strictObject({
        action: z.literal("delete"),
        password: z.string().min(12).max(128),
      }).parse(body);
      if (!(await allowed("delete:" + p.uid, 5))) return send(429);
      if (!(await verify(p.hash, body.password))) return send(403);
      await players.deleteOne(who);
      await sessions.deleteMany({ uid: p.uid });
    } else await sessions.deleteOne({ _id: key });
    const res = send(200);
    res.cookies.set(cookie, "", { ...options, maxAge: 0 });
    return res;
  }
  const { rev, op, data } = save.parse(body);
  let value;
  try {
    value = validate(data);
  } catch {
    return send(422);
  }
  const checksum = digest(JSON.stringify(value));
  if (p.op === op && p.checksum === checksum) return send(200, { rev: p.rev });
  if (p.rev !== rev) return send(409);
  const update = await players.updateOne(
    { ...who, rev },
    {
      $inc: { rev: 1 },
      $set: {
        op,
        checksum,
        data: { ...value, at: Date.now() },
        ...(p.data ? { backup: p.data } : {}),
      },
    },
  );
  return update.modifiedCount ? send(200, { rev: rev + 1 }) : send(409);
}
async function handle(req: NextRequest) {
  try {
    return await serve(req);
  } catch (e) {
    return send(e instanceof z.ZodError ? 400 : 503);
  }
}
export { handle as GET, handle as POST };
