// Only disposable, loopback MongoDB. Never accept a database URL from the environment.
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
const bin = resolve(".vercel/local-mongod.exe");
const db = await MongoMemoryServer.create({
  instance: { ip: "127.0.0.1", dbName: "arca_tycoon" },
  binary: {
    version: "8.0.12",
    ...(existsSync(bin) ? { systemBinary: bin } : {}),
  },
});
const uri = db.getUri("arca_tycoon");
if (!uri.startsWith("mongodb://127.0.0.1:")) throw Error("loopback only");
const c = await mongoose.createConnection(uri).asPromise();
for (const name of ["limits", "sessions"])
  await c
    .collection(name)
    .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
await c.collection("sessions").createIndex({ uid: 1 });
await c.close();
let child;
const port = "3525";
async function start() {
  child = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", port],
    {
      windowsHide: true,
      stdio: ["ignore", "inherit", "inherit"],
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        TEMP: process.env.TEMP,
        HOME: process.env.HOME,
        NODE_ENV: "production",
        NEXT_TELEMETRY_DISABLED: "1",
        TYCOON_MONGO_URI: uri,
      },
    },
  );
  for (let n = 0; n < 80; n++) {
    if (child.exitCode !== null) throw Error("server");
    try {
      if ((await fetch("http://localhost:" + port + "/tycoon")).ok) {
        console.log("LAB READY");
        return;
      }
    } catch {}
    await sleep(500);
  }
  throw Error("not ready");
}
async function end() {
  if (child && child.exitCode === null) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
}
try {
  await start();
  for await (const line of process.stdin) {
    if (String(line).trim() === "restart") {
      await end();
      await start();
    }
    if (String(line).trim() === "stop") break;
  }
} finally {
  await end();
  await db.stop();
}
