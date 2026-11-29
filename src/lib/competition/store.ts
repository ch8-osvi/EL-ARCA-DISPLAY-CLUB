import mongoose, { Schema, type Model } from "mongoose";
import type {
  AnnouncedState,
  Availability,
  Change,
  Currency,
  DraftRow,
  Offer,
} from "./publications";

export type Competitor = {
  _id: string;
  name: string;
  label: string;
  currency?: Currency;
  aliases: { read: string; confirmed: string }[];
  version: number;
  latestDate?: string;
};
export type Part = {
  id: string;
  title: string;
  kind: "image" | "text";
  digest: string;
  state: "pending" | "ready" | "failed";
  context: AnnouncedState;
  checked: boolean;
  message?: string;
};
export type Publication = {
  _id: string;
  competitorId: string;
  date: string;
  complete: boolean;
  stage: "draft" | "applied" | "historical" | "discarded";
  version: number;
  parts: Part[];
  rows: DraftRow[];
  captionState: AnnouncedState;
  digest?: string;
  createdAt: Date;
  updatedAt: Date;
  confirmedAt?: Date;
};
export type Evidence = {
  _id: string;
  publicationId: string;
  image: Buffer;
  expiresAt: Date;
  mime: string;
};
export type StoredOffer = {
  _id: string;
  competitorId: string;
  status: Availability;
  search: string;
  offer: Offer;
};
export type StoredChange = {
  _id: string;
  competitorId: string;
  publicationId: string;
  date: string;
  confirmedAt: Date;
  historical: boolean;
  search: string;
  change: Change;
};

const childOptions = { _id: false, id: false } as const;
const AliasSchema = new Schema(
  { read: String, confirmed: String },
  childOptions,
);
const PartSchema = new Schema<Part>(
  {
    id: String,
    title: String,
    kind: String,
    digest: String,
    state: String,
    context: String,
    checked: Boolean,
    message: String,
  },
  childOptions,
);
const RowSchema = new Schema<DraftRow>(
  {
    id: String,
    partId: String,
    source: String,
    brand: String,
    models: String,
    quality: String,
    price: String,
    status: String,
    region: new Schema(
      { left: Number, top: Number, width: Number, height: Number },
      childOptions,
    ),
    warnings: [String],
    reviewed: Boolean,
    omitReason: String,
    remember: Boolean,
    readModels: String,
    targetKey: String,
  },
  childOptions,
);

const CompetitorSchema = new Schema<Competitor>(
  {
    _id: String,
    name: { type: String, required: true },
    label: { type: String, unique: true, required: true },
    currency: String,
    aliases: { type: [AliasSchema], default: [] },
    version: { type: Number, default: 0 },
    latestDate: String,
  },
  { timestamps: true },
);

const PublicationSchema = new Schema<Publication>(
  {
    _id: String,
    competitorId: { type: String, required: true },
    date: String,
    complete: Boolean,
    stage: String,
    version: { type: Number, default: 0 },
    parts: { type: [PartSchema], default: [] },
    rows: { type: [RowSchema], default: [] },
    captionState: String,
    digest: String,
    confirmedAt: Date,
  },
  { timestamps: true },
);
PublicationSchema.index({ stage: 1, updatedAt: -1 });
PublicationSchema.index({ competitorId: 1, date: -1, confirmedAt: -1 });
PublicationSchema.index(
  { competitorId: 1, digest: 1 },
  { unique: true, partialFilterExpression: { digest: { $type: "string" } } },
);

const EvidenceSchema = new Schema<Evidence>({
  _id: String,
  publicationId: String,
  image: Buffer,
  expiresAt: Date,
  mime: String,
});
EvidenceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
EvidenceSchema.index({ publicationId: 1 });

const OfferSchema = new Schema<StoredOffer>({
  _id: String,
  competitorId: String,
  status: String,
  search: String,
  offer: Schema.Types.Mixed,
});
OfferSchema.index({ competitorId: 1, status: 1, _id: 1 });

const ChangeSchema = new Schema<StoredChange>({
  _id: String,
  competitorId: String,
  publicationId: String,
  date: String,
  confirmedAt: Date,
  historical: Boolean,
  search: String,
  change: Schema.Types.Mixed,
});
ChangeSchema.index({ date: -1, confirmedAt: -1, _id: 1 });
ChangeSchema.index({ competitorId: 1, date: -1, confirmedAt: -1, _id: 1 });

export const Competitors: Model<Competitor> =
  mongoose.models.CompetitionCompetitor ||
  mongoose.model("CompetitionCompetitor", CompetitorSchema);
export const Publications: Model<Publication> =
  mongoose.models.CompetitionPublication ||
  mongoose.model("CompetitionPublication", PublicationSchema);
export const Captures: Model<Evidence> =
  mongoose.models.CompetitionCapture ||
  mongoose.model("CompetitionCapture", EvidenceSchema);
export const Offers: Model<StoredOffer> =
  mongoose.models.CompetitionOffer ||
  mongoose.model("CompetitionOffer", OfferSchema);
export const Changes: Model<StoredChange> =
  mongoose.models.CompetitionChange ||
  mongoose.model("CompetitionChange", ChangeSchema);
