import { BotContact } from "../models/BotState";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
/** Queue only visible, known contacts. Fresh photos and cached privacy denials last 24h. */
export async function requestProfilePhotos(phones: string[]) {
  const now = new Date();
  const contacts = await BotContact.find({ _id: { $in: phones } })
    .select("_id")
    .lean();
  const existing = new Set(contacts.map((c) => c._id));
  if (!phones.length) return;
  await BotContact.bulkWrite(
    phones.map((phone) =>
      existing.has(phone)
        ? {
            updateOne: {
              filter: {
                _id: phone,
                photoRequestedAt: { $exists: false },
                $or: [
                  { photoExpiresAt: { $exists: false } },
                  { photoExpiresAt: { $lte: now } },
                ],
              },
              update: { $set: { photoRequestedAt: now } },
            },
          }
        : {
            updateOne: {
              filter: { _id: phone },
              update: { $setOnInsert: { photoRequestedAt: now } },
              upsert: true,
            },
          },
    ),
  );
}
export function profilePhotoMetadata(
  contact: { photo?: string; photoExpiresAt?: Date | string } | null,
) {
  return {
    photoExpiresAt: contact?.photoExpiresAt,
    hasPhoto:
      !!contact?.photo &&
      !!contact.photoExpiresAt &&
      new Date(contact.photoExpiresAt) > new Date(),
  };
}
export async function claimProfile() {
  await BotContact.updateMany(
    { photoExpiresAt: { $lte: new Date() }, photo: { $exists: true } },
    { $unset: { photo: 1 } },
  );
  return BotContact.findOneAndUpdate(
    {
      photoRequestedAt: { $exists: true },
      $or: [
        { photoLeaseUntil: { $exists: false } },
        { photoLeaseUntil: { $lt: new Date() } },
      ],
    },
    {
      $set: {
        photoLeaseUntil: new Date(Date.now() + 30000),
        photoOwner: randomUUID(),
      },
    },
    { returnDocument: "after", sort: { photoRequestedAt: 1 } },
  )
    .select("_id photoOwner")
    .lean();
}
export async function saveProfile(phone: string, owner: string, data?: string) {
  let photo = "";
  if (data && /^[A-Za-z0-9+/=]+$/.test(data) && data.length <= 85000) {
    try {
      const bytes = await sharp(Buffer.from(data, "base64"), {
        limitInputPixels: 4000000,
      })
        .resize(96, 96, { fit: "cover" })
        .webp({ quality: 75 })
        .toBuffer();
      photo = bytes.toString("base64");
    } catch {
      /* Invalid optional thumbnails keep initials and the negative cache. */
    }
  }
  await BotContact.updateOne(
    { _id: phone, photoOwner: owner },
    {
      $set: { photo, photoExpiresAt: new Date(Date.now() + 86400000) },
      $unset: { photoRequestedAt: 1, photoLeaseUntil: 1, photoOwner: 1 },
    },
  );
}
