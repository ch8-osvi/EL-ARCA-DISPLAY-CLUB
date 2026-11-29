const {
  generateWAMessage,
  generateMessageIDV2,
} = require("@whiskeysockets/baileys");
const pino = require("pino");
async function sendQueuedText({
  sock,
  message,
  state,
  cache,
  saveState,
  loadImage,
  authorize,
}) {
  if (!state.providerId) {
    state.providerId = generateMessageIDV2(sock.user.id);
    await saveState(state);
  }
  const stored = await cache.getRecord(state.providerId);
  if (stored?.metadata?.outboundId && stored.metadata.outboundId !== message.id)
    throw new Error("El identificador de entrega pertenece a otro mensaje");
  const jid =
    stored?.metadata?.jid || message.chatJid || message.to + "@s.whatsapp.net";
  let media;
  if (!stored?.message && message.kind === "image") {
    if (!loadImage) throw new Error("Transporte de imagen no disponible");
    media = await loadImage(message);
    if (media === null) message.kind = "text";
  }
  const content =
    stored?.message ||
    (
      await generateWAMessage(
        jid,
        message.kind === "image"
          ? { image: media, mimetype: "image/jpeg", caption: message.text }
          : { text: message.text },
        {
          userJid: sock.user.id,
          messageId: state.providerId,
          logger: pino({ level: "silent" }),
          ...(message.kind === "image"
            ? { upload: sock.waUploadToServer }
            : {}),
        },
      )
    ).message;
  await cache.put(state.providerId, content, {
    outboundId: message.id,
    submittedAt: Date.now(),
    jid,
  });
  if (authorize && !(await authorize(message)))
    return { cancelled: true, id: state.providerId };
  try {
    await sock.relayMessage(jid, content, {
      messageId: state.providerId,
      useUserDevicesCache: false,
    });
  } catch (error) {
    error.deliveryAttempted = true;
    throw error;
  }
  state.sent = 1;
  state.updatedAt = Date.now();
  try {
    await saveState(state);
  } catch (error) {
    error.deliveryAttempted = true;
    throw error;
  }
  return {
    id: state.providerId,
    addressType: jid.endsWith("@lid") ? "lid" : "phone",
  };
}
module.exports = { sendQueuedText };
