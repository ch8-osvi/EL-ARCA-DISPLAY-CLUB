// Explicitly authorized release validation: exactly one synthetic image and one text,
// both sent by the server's owner-only action. Never starts a recipient campaign.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  sharp = require("sharp");
require("dotenv").config({ path: ".env.local", quiet: true });
const origin = "https://elarca-displayclub.vercel.app",
  evidence = "docs/qa-whatsapp-owner-media-2026-11-01.json";
let cookie = "",
  state = fs.existsSync(evidence)
    ? JSON.parse(fs.readFileSync(evidence, "utf8"))
    : {
        createdAt: new Date().toISOString(),
        scope: "Owner-only synthetic image and text; no customer campaign",
        tests: [],
      };
const save = () =>
  fs.writeFileSync(evidence, JSON.stringify(state, null, 2) + "\n");
async function request(route, body, form) {
  const r = await fetch(origin + route, {
    method: body || form ? "POST" : "GET",
    headers: {
      origin,
      ...(cookie ? { cookie } : {}),
      ...(!form ? { "content-type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : form ? { body: form } : {}),
    signal: AbortSignal.timeout(60000),
  });
  const data = await r.json();
  assert.equal(r.status, 200, data.error || route);
  return { r, data };
}
async function main() {
  try {
    const login = await request("/api/auth/session", {
      password: process.env.ADMIN_PASSWORD,
    });
    cookie = login.r.headers.get("set-cookie").split(";")[0];
    const { data: info } = await request("/api/whatsapp/admin/campaigns");
    if (!info.service.ownerAvailable) {
      state.validation = "stopped-owner-unavailable-or-same-bot";
      save();
      console.log(
        "No se enviaron pruebas: propietario no configurado o igual al bot.",
      );
      return;
    }
    assert.ok(
      info.service.connected && info.service.protocol >= 3,
      "Puente 3 no conectado",
    );
    for (const kind of ["image", "text"]) {
      let entry = state.tests.find((e) => e.kind === kind);
      if (!entry) {
        const { data: created } = await request(
          "/api/whatsapp/admin/campaigns",
          { action: "create" },
        );
        entry = { kind, campaignId: created.id, revision: 0 };
        state.tests.push(entry);
        save();
      }
      if (entry.queued) continue;
      if (!entry.saved) {
        let imageId = entry.imageId;
        if (kind === "image" && !imageId) {
          const bytes = await sharp({
            create: {
              width: 800,
              height: 600,
              channels: 3,
              background: "#10131e",
            },
          })
            .composite([
              {
                input: Buffer.from(
                  '<svg width="800" height="600"><rect x="40" y="40" width="720" height="520" rx="24" fill="none" stroke="#D4AF37" stroke-width="4"/><text x="400" y="270" text-anchor="middle" fill="#E5C158" font-size="36" font-family="sans-serif">EL ARCA</text><text x="400" y="335" text-anchor="middle" fill="white" font-size="24" font-family="sans-serif">PRUEBA TÉCNICA · IMAGEN SINTÉTICA</text></svg>',
                ),
              },
            ])
            .png()
            .toBuffer();
          const form = new FormData();
          form.append(
            "image",
            new Blob([bytes], { type: "image/png" }),
            "prueba-sintetica.png",
          );
          imageId = (
            await request("/api/whatsapp/admin/campaigns/image", null, form)
          ).data.imageId;
          entry.imageId = imageId;
          save();
        }
        const text =
          kind === "image"
            ? "*El Arca · Prueba técnica de imagen*\nImagen sintética para validar entrega privada. No corresponde a un producto ni requiere respuesta."
            : "*El Arca · Prueba técnica de campañas*\nMensaje de validación enviado únicamente al propietario. No se ha iniciado ninguna campaña de clientes.";
        const { data } = await request("/api/whatsapp/admin/campaigns", {
          action: "save",
          id: entry.campaignId,
          revision: entry.revision,
          name: "QA propietario · " + kind,
          text,
          imageId: imageId || null,
        });
        entry.revision = data.campaign.revision;
        entry.saved = true;
        save();
      }
      const { data } = await request("/api/whatsapp/admin/campaigns", {
        action: "test",
        id: entry.campaignId,
        revision: entry.revision,
      });
      entry.outboundId = data.id;
      entry.queued = true;
      save();
    }
    for (const entry of state.tests) {
      const { data: detail } = await request(
        "/api/whatsapp/admin/campaigns?id=" + entry.campaignId,
      );
      entry.status =
        detail.tests?.find((t) => t._id === entry.outboundId)?.status ||
        "unknown";
    }
    state.validation = state.tests.every((t) =>
      ["sent", "delivered", "read"].includes(t.status),
    )
      ? "confirmed-owner-only"
      : "queued-owner-only";
    save();
    console.log(
      JSON.stringify({
        validation: state.validation,
        tests: state.tests.map((e) => ({
          kind: e.kind,
          queued: e.queued,
          outboundId: e.outboundId,
        })),
      }),
    );
  } finally {
    if (cookie)
      await fetch(origin + "/api/auth/session", {
        method: "DELETE",
        headers: { origin, cookie },
        signal: AbortSignal.timeout(30000),
      });
  }
}
main().catch((e) => {
  console.error("FAIL owner-only test:", e.message);
  process.exitCode = 1;
});
