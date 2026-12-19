"use strict";
const path = require("node:path"),
  fs = require("node:fs/promises");
const { randomBytes, createHash } = require("node:crypto");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });
require("dotenv").config({
  path: path.join(__dirname, "../.env.local"),
  quiet: true,
});
const express = require("express"),
  QRCode = require("qrcode"),
  pino = require("pino");
const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  normalizeMessageContent,
  generateMessageIDV2,
  makeCacheableSignalKeyStore,
} = require("@whiskeysockets/baileys");
const { authStore } = require("./auth-store");
const { messageStore } = require("./message-store");
const { scanPage } = require("./scan-page");
const { recoverableSignalError } = require("./errors");
const { sendQueuedText } = require("./send-text");
const incomingChats = require("./chat-receiver").chatReceiver();
const { transientConnectionError, reconnectScheduler } = require("./reconnect");
const { signedHeaders, equalSecret, extractText } = require("./security");
const PORT = Number(process.env.PORT || 7860),
  HOST = "127.0.0.1";
const SECRET = process.env.BRIDGE_SECRET || process.env.WHATSAPP_BRIDGE_SECRET;
const SCAN_KEY = process.env.SCAN_ACCESS_KEY;
const WEBHOOK =
  process.env.VERCEL_WEBHOOK_URL ||
  "https://elarca-displayclub.vercel.app/api/whatsapp/webhook";
if (!SECRET || SECRET.length < 32 || !SCAN_KEY || SCAN_KEY.length < 8)
  throw new Error(
    "Configura BRIDGE_SECRET (32+ caracteres) y SCAN_ACCESS_KEY (8+). Consulta README.",
  );
if (
  new URL(WEBHOOK).protocol !== "https:" &&
  !["localhost", "127.0.0.1"].includes(new URL(WEBHOOK).hostname)
)
  throw new Error("El webhook remoto debe usar HTTPS");
const cloudUrl = WEBHOOK.replace(/\/webhook$/, "/bridge");
const AUTH = path.join(__dirname, "auth_session"),
  SPOOL = path.join(__dirname, "spool");
const retryMessages = messageStore(path.join(__dirname, "message-cache"));
const uiSession = randomBytes(32).toString("hex");
const ACTIVE_POLL_MS = 500,
  IDLE_POLL_MAX_MS = 30000,
  ERROR_POLL_MAX_MS = 60000;
let nextPoll = ACTIVE_POLL_MS,
  workTimer = null;
let wakeRequested = false,
  flushingReceipts = false;
const seenReceipts = new Set();
let protocol = 1,
  preparationLimit = 2,
  preparing = 0,
  profiling = false,
  nextProfileCheck = 0;
function wakeWorker() {
  nextPoll = ACTIVE_POLL_MS;
  if (working) {
    wakeRequested = true;
    return;
  }
  clearTimeout(workTimer);
  if (!stopping) workTimer = setTimeout(worker, 0).unref();
}
const lidToPhone = new Map();
let flushAuth = async () => {};
let sock = null,
  connected = false,
  phone = "",
  qr = "",
  stopping = false,
  loggedOut = false,
  reconnecting = false,
  working = false,
  submitting = false,
  lastError = "",
  lastHeartbeat = 0;
const reconnect = reconnectScheduler({
  connect: start,
  stopped: () => stopping || loggedOut,
  onError: fatal,
});
const app = express();
app.disable("x-powered-by");
app.use(express.urlencoded({ extended: false, limit: "2kb" }));
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "same-origin");
  res.set("X-Content-Type-Options", "nosniff");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
  );
  if (
    req.headers.origin &&
    req.headers.origin !== "http://127.0.0.1:" + PORT &&
    req.headers.origin !== "http://localhost:" + PORT
  )
    return res.sendStatus(403);
  next();
});
app.get(["/", "/health", "/ping"], (req, res) =>
  res.json({
    service: "El Arca local bridge",
    connected,
    busy: working || submitting,
    protocol,
    preparing,
    preparationLimit,
    lastError: lastError ? "Se requiere revisión del registro local" : "",
    time: new Date().toISOString(),
  }),
);
let attempts = [];
app.post("/scan/login", (req, res) => {
  attempts = attempts.filter((t) => Date.now() - t < 900000);
  if (attempts.length >= 8)
    return res.status(429).send(
      scanPage({
        error:
          "Demasiados intentos. Espera 15 minutos antes de volver a entrar.",
      }),
    );
  attempts.push(Date.now());
  if (!equalSecret(req.body.key, SCAN_KEY))
    return res.status(401).send(
      scanPage({
        error:
          "Contraseña incorrecta. Comprueba la clave e inténtalo de nuevo.",
      }),
    );
  attempts = [];
  res.cookie("bridge_ui", uiSession, {
    httpOnly: true,
    sameSite: "strict",
    maxAge: 3600000,
  });
  res.redirect("/scan");
});
app.get("/scan", async (req, res) => {
  const authorized = (req.headers.cookie || "")
    .split(";")
    .some((c) => equalSecret(c.trim(), "bridge_ui=" + uiSession));
  res.send(
    scanPage({
      authorized,
      connected,
      phone,
      qrImage: authorized && qr ? await QRCode.toDataURL(qr) : "",
    }),
  );
});
app.post("/control/shutdown", (req, res) => {
  if (!equalSecret(req.headers["x-bridge-control"], SECRET))
    return res.sendStatus(401);
  res.json({ stopping: true });
  setTimeout(() => void shutdown(), 50).unref();
});
// All outbound requests go through the authenticated cloud queue. No public /send or logout endpoint.
async function cloud(action) {
  const raw = JSON.stringify(action);
  const r = await fetch(cloudUrl, {
    method: "POST",
    headers: signedHeaders(raw, SECRET),
    body: raw,
    signal: AbortSignal.timeout(55000),
  });
  if (!r.ok) throw new Error("Cloud HTTP " + r.status);
  return r.json();
}
async function save(file, data) {
  const tmp = file + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(data), { mode: 0o600 });
  await fs.rename(tmp, file);
}
async function flushIncoming() {
  if (submitting) return;
  submitting = true;
  try {
    const files = await Promise.all(
      (await fs.readdir(SPOOL))
        .filter((n) => n.startsWith("in-") && n.endsWith(".json"))
        .map(async (file) => ({
          file,
          stat: await fs.stat(path.join(SPOOL, file)),
        })),
    );
    files.sort(
      (a, b) => a.stat.mtimeMs - b.stat.mtimeMs || a.file.localeCompare(b.file),
    );
    const blocked = new Set();
    for (const { file } of files.slice(0, 20)) {
      const target = path.join(SPOOL, file);
      const event = JSON.parse(await fs.readFile(target, "utf8"));
      if (blocked.has(event.senderPhone)) continue;
      const raw = JSON.stringify(event);
      const r = await fetch(WEBHOOK, {
        method: "POST",
        headers: signedHeaders(raw, SECRET),
        body: raw,
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) {
        console.warn("[Entrada pendiente] HTTP", r.status);
        blocked.add(event.senderPhone);
        continue;
      }
      await fs.unlink(target);
      wakeWorker();
    }
  } finally {
    submitting = false;
  }
}
async function flushReceipts() {
  if (flushingReceipts) return;
  flushingReceipts = true;
  try {
    for (const file of (await fs.readdir(SPOOL)).filter(
      (n) => n.startsWith("receipt-") && n.endsWith(".json"),
    )) {
      const target = path.join(SPOOL, file);
      await cloud(JSON.parse(await fs.readFile(target, "utf8")));
      await fs.unlink(target);
    }
  } finally {
    flushingReceipts = false;
  }
}
async function captureReceipt(key, status) {
  const stage =
    status >= 4
      ? "read"
      : status === 3
        ? "delivered"
        : status === 2
          ? "sent"
          : null;
  if (!stage || !key?.id) return;
  const seenKey = key.id + ":" + stage;
  if (seenReceipts.has(seenKey)) return;
  seenReceipts.add(seenKey);
  if (seenReceipts.size > 5000)
    seenReceipts.delete(seenReceipts.values().next().value);
  const item = await retryMessages.getRecord(key.id);
  if (!item?.metadata?.outboundId) {
    seenReceipts.delete(seenKey);
    return;
  }
  const file = path.join(
    SPOOL,
    "receipt-" +
      createHash("sha256")
        .update(key.id + ":" + stage)
        .digest("hex") +
      ".json",
  );
  await save(file, {
    action: "receipt",
    id: item.metadata.outboundId,
    providerId: key.id,
    status: stage,
  });
  console.info(
    "[Delivery]",
    JSON.stringify({
      id: key.id,
      status: stage,
      elapsedMs: Date.now() - item.metadata.submittedAt,
    }),
  );
  void flushReceipts().catch((e) =>
    console.warn("[Receipt pending]", e.message),
  );
}
function kickPreparation() {
  if (protocol < 2 || !connected || stopping) return;
  while (preparing < preparationLimit) {
    preparing++;
    void cloud({ action: "process" })
      .then((result) => {
        if (result.processed) wakeWorker();
      })
      .catch((e) => console.warn("[Preparación pendiente]", e.message))
      .finally(() => {
        preparing--;
      });
  }
}
async function updateProfile() {
  if (
    profiling ||
    stopping ||
    !connected ||
    protocol < 2 ||
    Date.now() < nextProfileCheck
  )
    return;
  nextProfileCheck = Date.now() + 15000;
  profiling = true;
  try {
    const { profile } = await cloud({ action: "profile_pull" });
    if (!profile) return;
    let data;
    try {
      const url = await sock.profilePictureUrl(
        profile._id + "@s.whatsapp.net",
        "preview",
        5000,
      );
      if (url) {
        const target = new URL(url);
        if (
          target.protocol !== "https:" ||
          !/(^|\.)(whatsapp\.net|fbcdn\.net)$/.test(target.hostname)
        )
          throw new Error("Origen de foto no autorizado");
        const r = await fetch(target, {
          signal: AbortSignal.timeout(5000),
          redirect: "error",
        });
        if (!r.ok || Number(r.headers.get("content-length") || 0) > 63000)
          throw new Error("Foto no disponible");
        const chunks = [];
        let size = 0;
        for await (const chunk of r.body) {
          size += chunk.length;
          if (size > 63000) {
            await r.body.cancel().catch(() => {});
            throw new Error("Foto demasiado grande");
          }
          chunks.push(chunk);
        }
        data = Buffer.concat(chunks).toString("base64");
      }
    } catch {
      /* Privacy restrictions are expected: initials remain visible. */
    }
    await cloud({
      action: "profile_result",
      phone: profile._id,
      owner: profile.photoOwner,
      data,
    });
  } catch (e) {
    console.warn("[Perfil pendiente]", e.message);
  } finally {
    profiling = false;
  }
}
async function worker() {
  if (working || stopping) return;
  clearTimeout(workTimer);
  working = true;
  try {
    await flushReceipts();
    void flushIncoming().catch((e) =>
      console.warn("[Entrada pendiente]", e.message),
    );
    const {
      messages = [],
      processed = false,
      preparationPending,
      protocol: supported,
      concurrency,
    } = await cloud({
      action: "work",
      protocol: 3,
      capabilities: ["text", "image", "campaigns", "preparation-hint"],
      connected,
      phone,
    });
    lastHeartbeat = Date.now();
    protocol = supported >= 3 ? 3 : supported === 2 ? 2 : 1;
    preparationLimit = Math.max(1, Math.min(4, Number(concurrency) || 2));
    if (!connected) {
      nextPoll = Math.min(IDLE_POLL_MAX_MS, Math.max(3000, nextPoll * 2));
      return;
    }
    if (preparationPending !== false) kickPreparation();
    void updateProfile();
    for (const message of messages) {
      let transmitted = false;
      try {
        if (
          protocol >= 2 &&
          !(await cloud({ action: "authorize_send", id: message.id })).allow
        )
          continue;
        const journal = path.join(
          SPOOL,
          "out-" +
            createHash("sha256").update(message.id).digest("hex") +
            ".json",
        );
        let state;
        try {
          state = JSON.parse(await fs.readFile(journal, "utf8"));
        } catch (e) {
          if (e.code !== "ENOENT") throw e;
          state = {
            version: 2,
            sent: 0,
            providerId: generateMessageIDV2(sock.user?.id),
          };
          await save(journal, state);
        }
        if (state.version === 2) {
          const delivery = await sendQueuedText({
            sock,
            message,
            state,
            cache: retryMessages,
            saveState: (updated) => save(journal, updated),
            authorize:
              protocol >= 3
                ? async () =>
                    (await cloud({ action: "authorize_send", id: message.id }))
                      .allow
                : undefined,
            loadImage: async (item) => {
              const url = new URL(cloudUrl + "/media");
              url.searchParams.set("token", item.mediaToken);
              const r = await fetch(url, {
                headers: signedHeaders("", SECRET),
                signal: AbortSignal.timeout(20000),
                redirect: "error",
              });
              if (
                [404, 410, 422].includes(r.status) &&
                item.origin === "service"
              ) {
                if (
                  (await cloud({ action: "media_fallback", id: item.id }))
                    .success
                )
                  return null;
              }
              if (
                !r.ok ||
                Number(r.headers.get("content-length") || 0) > 3 * 1024 * 1024
              )
                throw new Error("No se pudo descargar la imagen autorizada");
              const chunks = [];
              let size = 0;
              for await (const chunk of r.body) {
                size += chunk.length;
                if (size > 3 * 1024 * 1024)
                  throw new Error("Imagen demasiado grande");
                chunks.push(chunk);
              }
              return Buffer.concat(chunks);
            },
          });
          if (delivery.cancelled) continue;
          console.info(
            "[Delivery]",
            JSON.stringify({ ...delivery, status: "submitted" }),
          );
        } else {
          const chunks = message.text.match(/[\s\S]{1,3500}/g) || [];
          for (let i = state.sent; i < chunks.length; i++) {
            const id = createHash("sha256")
              .update(message.id + ":" + i)
              .digest("hex")
              .slice(0, 32)
              .toUpperCase();
            await retryMessages.put(id, { conversation: chunks[i] });
            const result = await sock.sendMessage(
              message.to + "@s.whatsapp.net",
              { text: chunks[i] },
              { messageId: id },
            );
            if (result?.message) await retryMessages.put(id, result.message);
            state = {
              sent: i + 1,
              providerId: result?.key?.id,
              updatedAt: Date.now(),
            };
            await save(journal, state);
          }
        }
        transmitted = true;
        await cloud({
          action: "ack",
          id: message.id,
          success: true,
          providerId: state.providerId,
          status: state.version === 2 ? "submitted" : "sent",
        });
      } catch (error) {
        if (
          protocol >= 3 &&
          (message.kind === "image" ||
            message.origin === "campaign" ||
            message.origin === "test")
        ) {
          await cloud({
            action: "delivery_failure",
            id: message.id,
            attempted: transmitted || !!error.deliveryAttempted,
          });
          console.warn(
            "[Entrega en revisión]",
            transmitted || error.deliveryAttempted ? "incierta" : "fallida",
          );
          continue;
        }
        throw error;
      }
    }
    nextPoll =
      messages.length || processed
        ? ACTIVE_POLL_MS
        : Math.min(IDLE_POLL_MAX_MS, nextPoll * 2);
    lastError = "";
  } catch (e) {
    lastError = e.message;
    nextPoll = Math.min(ERROR_POLL_MAX_MS, Math.max(5000, nextPoll * 2));
    console.warn("[Bridge]", e.message);
  } finally {
    working = false;
    const delay = wakeRequested ? 0 : nextPoll;
    wakeRequested = false;
    if (!stopping) workTimer = setTimeout(worker, delay).unref();
  }
}
async function start() {
  if (stopping || reconnecting) return;
  reconnecting = true;
  try {
    const { state, saveCreds, flush } = await authStore(AUTH);
    flushAuth = flush;
    const { version } = await fetchLatestBaileysVersion({ timeout: 10000 });
    const current = makeWASocket({
      version,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, pino({ level: "error" })),
      },
      getMessage: async (key) => {
        const original = await retryMessages.get(key);
        console.info(
          "[Delivery retry]",
          JSON.stringify({ id: key.id, found: Boolean(original) }),
        );
        return original;
      },
      logger: pino({ level: "error" }),
      syncFullHistory: false,
      browser: ["El Arca", "Chrome", "1.0"],
      shouldIgnoreJid: (jid) =>
        /@(g\.us|newsletter|broadcast)$/.test(jid || ""),
    });
    sock = current;
    current.ev.on("messages.update", (updates) => {
      for (const { key, update } of updates)
        void captureReceipt(key, update.status).catch((e) =>
          console.warn("[Receipt]", e.message),
        );
    });
    current.ev.on("creds.update", () => saveCreds().catch(fatal));
    current.ev.on("connection.update", (update) => {
      if (current !== sock) return;
      if (update.qr) qr = update.qr;
      if (update.connection === "open") {
        connected = true;
        qr = "";
        phone =
          current.user?.id?.split(":")[0]?.split("@")[0]?.replace(/\D/g, "") ||
          "";
        reconnect.reset();
        console.log(
          "[WhatsApp] Conectado. Panel QR: http://127.0.0.1:" + PORT + "/scan",
        );
        void worker();
      }
      if (update.connection === "close") {
        connected = false;
        lastHeartbeat = 0;
        const code = update.lastDisconnect?.error?.output?.statusCode;
        if (code === DisconnectReason.loggedOut) {
          loggedOut = true;
          reconnect.reset();
          console.error(
            "[WhatsApp] Sesión cerrada desde el teléfono. Conserva una copia y retira auth_session para vincular de nuevo.",
          );
          return;
        }
        reconnect.schedule();
      }
    });
    current.ev.on("contacts.upsert", (contacts) => {
      for (const contact of contacts) {
        if (contact.lid && contact.id?.endsWith("@s.whatsapp.net"))
          lidToPhone.set(contact.lid, contact.id);
      }
    });
    current.ev.on("chats.phoneNumberShare", (event) => {
      if (event.lid && event.jid?.endsWith("@s.whatsapp.net"))
        lidToPhone.set(event.lid, event.jid);
    });
    current.ev.on("messages.upsert", async (event) => {
      try {
        if (stopping) return;
        if (event.type !== "notify") return;
        for (const msg of event.messages) {
          const arrivedAt = Date.now();
          void incomingChats
            .enqueue(msg.key.remoteJid || "unknown", async () => {
              const jid = msg.key.remoteJid || "";
              if (msg.key.fromMe || /@(g\.us|newsletter|broadcast)$/.test(jid))
                return;
              const alternative =
                msg.key.remoteJidAlt ||
                msg.key.participantPn ||
                msg.key.senderPn ||
                "";
              let sender = jid.endsWith("@s.whatsapp.net") ? jid : alternative;
              if (!sender.endsWith("@s.whatsapp.net")) {
                const resolved =
                  await current.signalRepository?.lidMapping?.getPNForLID?.(
                    jid,
                  );
                sender = resolved || "";
              }
              if (!sender && lidToPhone.has(jid)) sender = lidToPhone.get(jid);
              const senderPhone = sender
                .split("@")[0]
                .split(":")[0]
                .replace(/\D/g, "");
              if (!/^\d{8,15}$/.test(senderPhone)) {
                console.warn(
                  "[WhatsApp] Identidad pendiente de resolver; no se otorgan permisos a LIDs.",
                );
                return;
              }
              const id = msg.key.id;
              if (!id) return;
              const content = normalizeMessageContent(msg.message);
              if (!content) return;
              const userText = extractText({ message: content }).slice(
                0,
                20000,
              );
              if (!userText) return; // Protocol, receipts and reactions are not customer queries.
              const eventBody = {
                source: "baileys_bridge",
                senderPhone,
                senderName:
                  typeof msg.pushName === "string"
                    ? msg.pushName.slice(0, 100)
                    : "",
                receivedAt: arrivedAt,
                userText,
                messageId: id,
                chatJid: jid,
              };
              if (content.audioMessage) {
                const media = content.audioMessage;
                const mimeType = (media.mimetype || "audio/ogg")
                  .split(";")[0]
                  .trim()
                  .toLowerCase();
                const maxBytes = 2 * 1024 * 1024;
                if (
                  !/^audio\/(ogg|mpeg|mp3|mp4|wav|webm|flac|aac)$/.test(
                    mimeType,
                  )
                ) {
                  eventBody.userText =
                    "[Formato de audio no compatible. Pide reenviar una nota de voz de WhatsApp o escribir la consulta.]";
                } else if (
                  Number(media.fileLength || 0) > maxBytes ||
                  Number(media.seconds || 0) > 180
                ) {
                  eventBody.userText =
                    "[Nota de voz demasiado larga. Pide al usuario que envíe una nota de máximo tres minutos y 2 MB, o que escriba la consulta.]";
                } else {
                  try {
                    const stream = await downloadMediaMessage(
                      msg,
                      "stream",
                      { options: { timeout: 20000 } },
                      {
                        logger: pino({ level: "error" }),
                        reuploadRequest: current.updateMediaMessage,
                      },
                    );
                    const chunks = [];
                    let length = 0;
                    for await (const chunk of stream) {
                      length += chunk.length;
                      if (length > maxBytes) {
                        stream.destroy();
                        throw new Error("Audio supera 2 MB");
                      }
                      chunks.push(chunk);
                    }
                    eventBody.audio = {
                      data: Buffer.concat(chunks).toString("base64"),
                      mimeType,
                      seconds: Number(media.seconds || 0),
                    };
                    eventBody.userText = "[Nota de voz]";
                  } catch {
                    eventBody.userText =
                      "[No se pudo descargar la nota de voz. Pide reenviarla o escribir la consulta. No adivines su contenido.]";
                  }
                }
              }
              const target = path.join(
                SPOOL,
                "in-" +
                  createHash("sha256")
                    .update(senderPhone + ":" + id)
                    .digest("hex") +
                  ".json",
              );
              await save(target, eventBody);
              void flushIncoming().catch((e) =>
                console.warn("[Entrada pendiente]", e.message),
              );
            })
            .catch((e) => console.warn("[Entrada]", e.message));
        }
        void flushIncoming().catch((e) =>
          console.warn("[Entrada pendiente]", e.message),
        );
      } catch (e) {
        console.warn("[Entrada]", e.message);
      }
    });
  } finally {
    reconnecting = false;
  }
}
async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  reconnect.reset();
  clearTimeout(workTimer);
  while (
    working ||
    submitting ||
    flushingReceipts ||
    preparing ||
    profiling ||
    incomingChats.size()
  )
    await new Promise((resolve) => setTimeout(resolve, 100));
  connected = false;
  await cloud({ action: "heartbeat", connected: false, phone }).catch(() => {});
  try {
    sock?.end(new Error("Cierre del puente"));
    await flushAuth();
  } catch (e) {
    code = 1;
    console.error("[Shutdown] No se completó el guardado:", e?.name || "Error");
  }
  server.close(() => process.exit(code));
  setTimeout(() => process.exit(code), 3000).unref();
}
function fatal(e) {
  const msg = e?.message || String(e);
  if (transientConnectionError(e)) {
    connected = false;
    lastHeartbeat = 0;
    lastError = "Conexión interrumpida; reconectando";
    console.warn("[Reconexión de WhatsApp]", msg);
    try {
      sock?.end(new Error("Reconexión tras interrupción de red"));
    } catch {
      /* Already closed. */
    }
    reconnect.schedule();
    return;
  }
  if (recoverableSignalError(e)) {
    console.warn("[Advertencia no fatal Baileys]:", msg);
    return;
  }
  console.error("[Error fatal]", msg);
  void shutdown(1);
}
process.on("uncaughtException", fatal);
process.on("unhandledRejection", fatal);
process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());
const server = app.listen(PORT, HOST, async () => {
  try {
    await fs.mkdir(SPOOL, { recursive: true });
    await retryMessages.prune();
    setInterval(
      () =>
        retryMessages
          .prune()
          .catch((e) => console.warn("[Retención local]", e.message)),
      3600000,
    ).unref();
    await start();
    void worker();
    console.log(
      "[Bridge] Solo acceso local: http://127.0.0.1:" + PORT + "/scan",
    );
  } catch (e) {
    fatal(e);
  }
});
server.on("error", fatal);
