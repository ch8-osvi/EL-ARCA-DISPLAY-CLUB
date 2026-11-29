const test = require("node:test"),
  assert = require("node:assert/strict");
const { loadSource } = require("./helpers/load-source.cjs");
test("avatares: solo anuncia fotos presentes y vigentes, sin exponer sus bytes", () => {
  const { profilePhotoMetadata } = loadSource("src/lib/whatsapp/profiles.ts");
  for (const input of [
    null,
    {},
    { photo: "", photoExpiresAt: new Date(Date.now() + 60000) },
    { photo: "data", photoExpiresAt: new Date(0) },
  ])
    assert.equal(profilePhotoMetadata(input).hasPhoto, false);
  const meta = profilePhotoMetadata({
    photo: "private-data",
    photoExpiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(meta.hasPhoto, true);
  assert.equal("photo" in meta, false);
});
test("avatares: lote acotado y solicitudes solo para números registrados", async () => {
  const calls = [];
  const route = loadSource(
    "src/app/api/whatsapp/admin/conversations/route.ts",
    {
      "@/lib/security/admin": { requireAdmin: async () => null },
      "@/lib/mongoose": async () => {},
      "@/lib/models/WhatsAppLog": {
        WhatsAppLog: { distinct: async () => ["15550000001"] },
      },
      "@/lib/whatsapp/profiles": {
        requestProfilePhotos: async (phones) => calls.push(phones),
      },
    },
  );
  const req = (phones) =>
    new Request("https://qa.local/api", {
      method: "PATCH",
      body: JSON.stringify({ action: "photos", phones }),
    });
  assert.equal(
    (await route.PATCH(req(Array(41).fill("15550000001")))).status,
    400,
  );
  assert.equal((await route.PATCH(req(["invalid"]))).status, 400);
  assert.equal(
    (await route.PATCH(req(["15550000001", "15550000002"]))).status,
    200,
  );
  assert.deepEqual(calls, [["15550000001"]]);
});
