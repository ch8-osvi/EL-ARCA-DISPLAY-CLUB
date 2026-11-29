import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { attachmentStatus, parseMessage, type Reading } from "./intake";
import { publicationReview } from "./review";
import {
  announcedStates,
  currencies,
  evaluatePublication,
  normalizeLabel,
  type AnnouncedState,
  type Currency,
  type DraftRow,
  type Offer,
} from "./publications";
import {
  Captures,
  Changes,
  Competitors,
  Offers,
  Publications,
  type Part,
  type Publication,
} from "./store";

const retention = 30 * 24 * 60 * 60 * 1000;
const maxRows = 1200;
const maxParts = 60;
const maxText = 120_000;
const uuidPattern = /^[a-f0-9-]{36}$/i;
const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");

export class CompetitionError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function value(input: unknown, max: number, required = false) {
  if (
    typeof input !== "string" ||
    input.length > max ||
    (required && !input.trim())
  ) {
    throw new CompetitionError("Comprueba los campos de la carga.");
  }
  return input.trim();
}

export function id(input: unknown) {
  if (typeof input !== "string" || !uuidPattern.test(input))
    throw new CompetitionError("Identificador inválido.");
  return input;
}

function dateValue(input: unknown) {
  const date = value(input, 10, true);
  const parsed = new Date(`${date}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(+parsed) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new CompetitionError("Confirma la fecha de la publicación.");
  }
  return date;
}

function isDuplicate(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function currencyValue(input: unknown) {
  return currencies.includes(input as Currency)
    ? (input as Currency)
    : undefined;
}

function stateValue(input: unknown) {
  return announcedStates.includes(input as AnnouncedState)
    ? (input as AnnouncedState)
    : "infer";
}

function rowsForPart(
  readings: Reading[],
  partId: string,
  aliases: { read: string; confirmed: string }[],
) {
  const known = new Map(aliases.map((alias) => [alias.read, alias.confirmed]));
  return readings.map(
    (row): DraftRow => ({
      ...row,
      source: row.source.slice(0, 2600),
      brand: row.brand.slice(0, 150),
      models:
        known.get(normalizeLabel(row.models)) || row.models.slice(0, 1400),
      quality: row.quality.slice(0, 150),
      price: row.price.slice(0, 60),
      warnings:
        row.models.length > 1400 || row.source.length > 2600
          ? [
              ...row.warnings,
              "La fila es muy extensa. Verifica el original y divide sus grupos si hace falta.",
            ]
          : row.warnings,
      id: randomUUID(),
      partId,
      reviewed: false,
      readModels: row.models.slice(0, 1400),
    }),
  );
}

async function getDraft(draftId: string) {
  const draft = await Publications.findById(draftId).lean();
  if (!draft || draft.stage !== "draft")
    throw new CompetitionError("Este borrador ya no está disponible.", 404);
  return draft;
}

function revision(input: unknown) {
  if (typeof input !== "number" || !Number.isSafeInteger(input) || input < 0)
    throw new CompetitionError(
      "Vuelve a abrir el borrador para actualizarlo.",
      409,
    );
  return input;
}

function stale() {
  return new CompetitionError(
    "El borrador o el listado vigente cambió. Revisa la vista actualizada.",
    409,
  );
}

async function amend(draft: Publication, update: Partial<Publication>) {
  if (update.rows && update.rows.length > maxRows)
    throw new CompetitionError(
      "Esta carga supera 1200 filas. Divídela en publicaciones parciales.",
      413,
    );
  if (update.parts && update.parts.length > maxParts)
    throw new CompetitionError(
      "Esta carga supera 60 partes. Divídela en publicaciones parciales.",
      413,
    );
  const result = await Publications.updateOne(
    { _id: draft._id, stage: "draft", version: draft.version },
    { $set: update, $inc: { version: 1 } },
  );
  if (!result.modifiedCount) throw stale();
}

function offerSearch(offer: Offer) {
  return normalizeLabel(
    [offer.brand, offer.models, offer.quality, ...offer.aliases].join(" "),
  );
}

async function currentPreview(draft: Publication) {
  const competitor = await Competitors.findById(draft.competitorId).lean();
  const rows = await Offers.find({ competitorId: draft.competitorId })
    .select("offer")
    .lean();
  if (!competitor) throw new CompetitionError("Competidor no encontrado.", 404);
  const historical = Boolean(
    competitor.latestDate && draft.date < competitor.latestDate,
  );
  const preview = evaluatePublication({
    rows: draft.rows,
    previous: rows.map(({ offer }) => offer),
    date: draft.date,
    publicationId: draft._id,
    complete: draft.complete,
    historical,
    currency: competitor.currency,
  });
  const { blocked } = publicationReview(draft, preview);
  return { competitor, preview, blocked };
}

export async function detail(publicationId: string) {
  const publication = await Publications.findById(publicationId).lean();
  if (!publication || publication.stage === "discarded")
    throw new CompetitionError("Publicación no encontrada.", 404);
  if (publication.stage === "draft")
    return { publication, ...(await currentPreview(publication)) };
  return { publication };
}

export async function browse(params: URLSearchParams) {
  const competitorId = params.get("competitorId");
  const search = normalizeLabel(value(params.get("q") || "", 100));
  const pattern = search
    ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    : undefined;
  const page = Math.max(
    1,
    Math.min(1000, Math.floor(Number(params.get("page"))) || 1),
  );
  const size = 40;
  const stage = params.get("view");
  const filters = {
    ...(competitorId ? { competitorId: id(competitorId) } : {}),
    ...(pattern ? { search: pattern } : {}),
  };
  if (stage === "history") {
    const action = params.get("change");
    const direction = (["new", "up", "down", "same"] as const).find(
      (item) => item === action,
    );
    const event = (
      ["sold-out", "restocked", "relisted", "unlisted", "status"] as const
    ).find((item) => item === action);
    const changeFilters = {
      ...filters,
      ...(direction ? { "change.prices.direction": direction } : {}),
      ...(event ? { "change.event": event } : {}),
    };
    const [items, count] = await Promise.all([
      Changes.find(changeFilters)
        .sort({ date: -1, confirmedAt: -1, _id: 1 })
        .skip((page - 1) * size)
        .limit(size)
        .lean(),
      Changes.countDocuments(changeFilters),
    ]);
    return { items, count, size };
  }
  if (stage === "offers" || stage === "compare") {
    const status = (
      ["available", "sold-out", "ask", "order", "unlisted"] as const
    ).find((item) => item === params.get("status"));
    const offerFilters = { ...filters, ...(status ? { status } : {}) };
    const limit = stage === "compare" ? 200 : size;
    const [items, count] = await Promise.all([
      Offers.find(offerFilters)
        .sort({ search: 1, competitorId: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Offers.countDocuments(offerFilters),
    ]);
    return { items, count, size: limit };
  }
  const [competitors, drafts] = await Promise.all([
    Competitors.find()
      .sort({ label: 1 })
      .select("name currency latestDate")
      .lean(),
    Publications.find({ stage: "draft" })
      .sort({ updatedAt: -1 })
      .limit(50)
      .select("competitorId date complete updatedAt")
      .lean(),
  ]);
  return { competitors, drafts };
}

export async function uploadCapture(
  draftId: string,
  partId: string,
  name: string,
  bytes: Buffer,
  context?: unknown,
) {
  const draft = await getDraft(draftId);
  if (draft.parts.some((part) => part.id === partId))
    return { draftId, partId };
  const { prepareCapture, maxImageBytes } = await import("./image");
  const digest = hash(bytes);
  const existing = draft.parts.find(
    (part) => part.kind === "image" && part.digest === digest,
  );
  if (existing) return { draftId, partId: existing.id };
  const image = await prepareCapture(bytes).catch(() => {
    throw new CompetitionError(
      "Usa una captura JPG, PNG o WebP legible de hasta 4 MB.",
      422,
    );
  });
  if (image.length > maxImageBytes)
    throw new CompetitionError(
      "Recorta la captura en imágenes de hasta 4 MB.",
      413,
    );
  const mime =
    image[0] === 137
      ? "image/png"
      : image[0] === 255
        ? "image/jpeg"
        : "image/webp";
  await Captures.updateOne(
    { _id: partId, publicationId: draftId },
    {
      $setOnInsert: {
        image,
        mime,
        expiresAt: new Date(Date.now() + retention),
      },
    },
    { upsert: true },
  );
  await amend(draft, {
    parts: [
      ...draft.parts,
      {
        id: partId,
        title: name,
        kind: "image",
        digest,
        state: "pending",
        checked: false,
        context: context ? stateValue(context) : draft.captionState,
      },
    ],
  });
  return { draftId, partId };
}

async function processPart(draft: Publication, part: Part, reread = false) {
  if (part.kind !== "image" || (part.state === "ready" && !reread)) return;
  const existingRows = draft.rows.filter((row) => row.partId === part.id);
  if (reread && existingRows.some((row) => row.reviewed || row.omitReason))
    throw new CompetitionError(
      "Esta captura tiene correcciones guardadas. Continúa su revisión para conservarlas.",
      422,
    );
  const capture = await Captures.findOne({
    _id: part.id,
    publicationId: draft._id,
    expiresAt: { $gt: new Date() },
  });
  if (!capture)
    throw new CompetitionError("La captura caducó. Vuelve a agregarla.", 410);
  if (!reread && existingRows.length)
    throw new CompetitionError(
      "Esta captura tiene filas manuales. Revísalas antes de continuar.",
      409,
    );
  try {
    const { readCapture } = await import("./image");
    const bytes = Buffer.from(capture.image);
    const [optical, competitor] = await Promise.all([
      readCapture(bytes, part.context),
      Competitors.findById(draft.competitorId).lean(),
    ]);
    const readings = optical.length
      ? optical
      : await (
          await import("./vision")
        ).readUnstructuredCapture(bytes, capture.mime, part.context);
    if (!readings.length)
      throw new CompetitionError(
        "No se encontraron filas legibles en esta captura.",
        422,
      );
    await amend(draft, {
      parts: draft.parts.map((item) =>
        item.id === part.id
          ? { ...part, state: "ready", checked: false, message: undefined }
          : item,
      ),
      rows: [
        ...draft.rows.filter((row) => row.partId !== part.id),
        ...rowsForPart(readings, part.id, competitor?.aliases || []),
      ],
    });
  } catch (error) {
    if (error instanceof CompetitionError && error.status === 409) throw error;
    // A failed reread must leave the original draft and its review intact.
    if (reread)
      throw new CompetitionError(
        "No se pudo repetir la lectura. Las filas anteriores siguen guardadas.",
        422,
      );
    const message =
      error instanceof CompetitionError
        ? error.message
        : "No se pudo leer esta captura. Reintenta o introduce las filas manualmente.";
    await amend(draft, {
      parts: draft.parts.map((item) =>
        item.id === part.id ? { ...part, state: "failed", message } : item,
      ),
    });
  }
}

async function confirm(draftId: string, input: Record<string, unknown>) {
  // Create collections and indexes before entering the transaction, including on Atlas's first use.
  await Promise.all([
    Competitors.init(),
    Publications.init(),
    Offers.init(),
    Changes.init(),
    Captures.init(),
  ]);
  return mongoose.connection.transaction(async () => {
    const draft = await Publications.findById(draftId).lean();
    if (!draft || draft.stage === "discarded")
      throw new CompetitionError("Publicación no encontrada.", 404);
    if (draft.stage !== "draft")
      return {
        publicationId: draftId,
        historical: draft.stage === "historical",
      };
    if (draft.version !== revision(input.version)) throw stale();
    const digest = hash(
      JSON.stringify([
        draft.date,
        [...new Set(draft.parts.map(({ digest }) => digest))].sort(),
      ]),
    );
    const existing = await Publications.findOne({
      competitorId: draft.competitorId,
      digest,
    })
      .select("stage")
      .lean();
    if (existing) {
      await amend(draft, { stage: "discarded" });
      return {
        publicationId: existing._id,
        duplicate: true,
        historical: existing.stage === "historical",
      };
    }
    const { competitor, preview, blocked } = await currentPreview(draft);
    if (competitor.version !== revision(input.competitorVersion)) throw stale();
    if (blocked)
      throw new CompetitionError(
        publicationReview(draft, preview).reasons.join(" "),
        422,
      );
    const aliases = new Map(
      competitor.aliases.map((alias) => [alias.read, alias.confirmed]),
    );
    for (const row of draft.rows) {
      if (
        row.remember &&
        row.reviewed &&
        !row.omitReason &&
        row.readModels &&
        row.models
      )
        aliases.set(normalizeLabel(row.readModels), row.models);
    }
    const stage = preview.historical ? "historical" : "applied";
    const now = new Date();
    const locked = await Competitors.updateOne(
      { _id: competitor._id, version: competitor.version },
      {
        $inc: { version: 1 },
        $set: {
          ...(preview.historical ? {} : { latestDate: draft.date }),
          aliases: [...aliases.entries()].map(([read, confirmed]) => ({
            read,
            confirmed,
          })),
        },
      },
    );
    if (!locked.modifiedCount) throw stale();
    if (!preview.historical) {
      await Offers.bulkWrite(
        preview.changes.map(({ after: offer }) => ({
          updateOne: {
            filter: { _id: hash(`${competitor._id}\n${offer.key}`) },
            update: {
              $set: {
                competitorId: competitor._id,
                status: offer.status,
                search: offerSearch(offer),
                offer,
              },
            },
            upsert: true,
          },
        })),
      );
    }
    await Changes.insertMany(
      preview.changes.map((change) => ({
        _id: hash(`${draftId}\n${change.key}`),
        competitorId: competitor._id,
        publicationId: draftId,
        date: draft.date,
        confirmedAt: now,
        historical: preview.historical,
        search: offerSearch(change.after),
        change,
      })),
    );
    await Captures.updateMany(
      { publicationId: draftId, expiresAt: { $gt: now } },
      { $set: { expiresAt: new Date(+now + retention) } },
    );
    await amend(draft, { confirmedAt: now, digest, stage });
    return {
      publicationId: draftId,
      historical: preview.historical,
      count: preview.changes.length,
    };
  });
}

export async function mutate(input: Record<string, unknown>) {
  const { action } = input;
  if (action === "createCompetitor") {
    const name = value(input.name, 90, true);
    await Competitors.init();
    try {
      const created = await Competitors.create({
        _id: randomUUID(),
        name,
        label: normalizeLabel(name),
        currency: currencyValue(input.currency),
      });
      return { competitorId: created._id };
    } catch (error) {
      if (isDuplicate(error))
        throw new CompetitionError(
          "Ya existe un competidor con ese nombre.",
          409,
        );
      throw error;
    }
  }
  if (action === "createDraft") {
    const competitorId = id(input.competitorId);
    if (!(await Competitors.exists({ _id: competitorId })))
      throw new CompetitionError("Elige un competidor existente.", 404);
    const draftId = id(input.draftId);
    const date = dateValue(input.date);
    await Publications.updateOne(
      { _id: draftId },
      {
        $setOnInsert: {
          competitorId,
          date,
          complete: input.complete === true,
          stage: "draft",
          captionState: "infer",
        },
      },
      { upsert: true },
    );
    return { draftId };
  }

  const draftId = id(input.draftId);
  if (action === "confirm") return confirm(draftId, input);
  const draft = await getDraft(draftId);
  if (action !== "processPart" && draft.version !== revision(input.version))
    throw stale();
  if (action === "discard") await amend(draft, { stage: "discarded" });
  else if (action === "metadata")
    await amend(draft, {
      date: dateValue(input.date),
      complete: input.complete === true,
    });
  else if (action === "addText") {
    const text = value(input.text, maxText, true);
    const digest = hash(text.replace(/\r\n/g, "\n"));
    if (draft.parts.some((part) => part.digest === digest)) return { draftId };
    const competitor = await Competitors.findById(draft.competitorId).lean();
    const readings = parseMessage(text, input.attached === true);
    if (!readings.length && input.attached !== true)
      throw new CompetitionError(
        "Incluye al menos un modelo o adjunta la captura a la que se refiere el mensaje.",
        422,
      );
    const parts: Part[] = [];
    const rows: DraftRow[] = [];
    for (let index = 0; index < Math.max(1, readings.length); index += 60) {
      const partId = randomUUID();
      const group = readings.slice(index, index + 60);
      parts.push({
        id: partId,
        title:
          readings.length > 60
            ? `Texto · Filas ${index + 1} a ${index + group.length}`
            : "Texto de WhatsApp",
        kind: "text",
        state: "ready",
        checked: group.length === 0,
        context: "infer",
        digest: index ? `${digest}:${index}` : digest,
      });
      rows.push(...rowsForPart(group, partId, competitor?.aliases || []));
    }
    const captionState = attachmentStatus(text);
    await amend(draft, {
      parts: [...draft.parts, ...parts],
      rows: [...draft.rows, ...rows],
      captionState,
    });
  } else {
    const partId = id(input.partId);
    const part = draft.parts.find((item) => item.id === partId);
    if (!part) throw new CompetitionError("Parte no encontrada.", 404);
    switch (action) {
      case "processPart":
        await processPart(draft, part);
        break;
      case "rereadPart":
        await processPart(draft, part, true);
        break;
      case "removePart": {
        await amend(draft, {
          parts: draft.parts.filter((item) => item.id !== partId),
          rows: draft.rows.filter((row) => row.partId !== partId),
        });
        break;
      }
      case "reviewPart": {
        const hasRows = draft.rows.some((row) => row.partId === partId);
        if (part.state !== "ready" && !hasRows)
          throw new CompetitionError(
            "Primero lee la captura o agrega las filas manualmente.",
            422,
          );
        const rows = draft.rows.map((row) =>
          input.checked === true &&
          input.acceptUnknownBrand === true &&
          row.partId === partId &&
          !row.brand &&
          !row.warnings.length
            ? { ...row, reviewed: true }
            : row,
        );
        if (input.checked === true) {
          const { preview } = await currentPreview({ ...draft, rows });
          const pending = rows.filter(
            (row) => row.partId === partId && preview.issues[row.id],
          ).length;
          if (pending)
            throw new CompetitionError(
              `Esta parte tiene ${pending} ${pending === 1 ? "fila pendiente" : "filas pendientes"}. Revisa y guarda cada fila, o indica el motivo para omitirla.`,
              422,
            );
        }
        await amend(draft, {
          parts: draft.parts.map((item) =>
            item.id === partId
              ? {
                  ...part,
                  checked: input.checked === true,
                  state: "ready",
                  message: undefined,
                }
              : item,
          ),
          rows,
        });
        break;
      }
      case "saveRow": {
        const rowId = input.rowId ? id(input.rowId) : null;
        const previous = rowId
          ? draft.rows.find((row) => row.id === rowId && row.partId === partId)
          : undefined;
        if (rowId && !previous)
          throw new CompetitionError("Fila no encontrada.", 404);
        const row: DraftRow = {
          id: previous?.id || randomUUID(),
          partId,
          source: previous?.source || "Fila introducida durante la revisión",
          region: previous?.region,
          warnings: previous?.warnings || [],
          readModels: previous?.readModels,
          reviewed: true,
          brand: value(input.brand, 150),
          models: value(input.models, 1400),
          quality: value(input.quality, 150),
          price: value(input.price, 60),
          status: stateValue(input.status),
          omitReason: value(input.omitReason ?? "", 300) || undefined,
          remember: input.remember === true,
          targetKey: value(input.targetKey ?? "", 3000) || undefined,
        };
        if (!row.models && !row.omitReason)
          throw new CompetitionError(
            "Indica el modelo o el motivo para omitir la fila.",
            422,
          );
        await amend(draft, {
          rows: previous
            ? draft.rows.map((item) => (item.id === row.id ? row : item))
            : [...draft.rows, row],
          parts: draft.parts.map((item) =>
            item.id === partId
              ? { ...part, checked: previous ? part.checked : false }
              : item,
          ),
        });
        break;
      }
      default:
        throw new CompetitionError("Operación desconocida.");
    }
  }
  return { draftId };
}
