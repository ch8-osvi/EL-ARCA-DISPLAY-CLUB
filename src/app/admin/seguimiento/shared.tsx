"use client";

import { ImageOff, X } from "lucide-react";
import { useState } from "react";
import AdminDialog from "@/components/AdminDialog";
import {
  stateLabel,
  type Availability,
  type Change,
  type Currency,
  type DraftRow,
  type Offer,
  type PriceChange,
} from "@/lib/competition/publications";
import type { Competitor, Publication } from "@/lib/competition/store";

export const field =
  "min-h-11 w-full rounded-xl border border-white/15 bg-obsidian-900 px-3 py-2 text-base text-white outline-none placeholder:text-white/45 focus:border-gold-500 focus:ring-2 focus:ring-gold-500/20";
export const secondary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[.04] px-3 py-2 text-sm font-semibold text-white hover:border-gold-500/50 focus-visible:outline-gold-500 disabled:opacity-40";
export const primary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-gold-500 px-4 py-2.5 text-sm font-bold text-obsidian-900 hover:bg-gold-400 focus-visible:outline-gold-400 disabled:opacity-40";
export const surface = "rounded-2xl border border-white/10 bg-obsidian-800";
export type CompetitorBrief = Pick<
  Competitor,
  "_id" | "name" | "currency" | "latestDate"
>;
export type DraftDetail = {
  publication: Publication;
  competitor?: Competitor;
  preview?: {
    changes: Change[];
    issues: Record<string, string[]>;
    targets: Record<string, Offer[]>;
    protectAbsences: boolean;
    historical: boolean;
  };
  blocked?: boolean;
};

const api = "/api/admin/seguimiento";
export class FollowupApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function request<T>(
  query?: URLSearchParams | string,
  body?: Record<string, unknown> | FormData,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(query ? `${api}?${query}` : api, {
    ...(body
      ? {
          method: "POST",
          body: body instanceof FormData ? body : JSON.stringify(body),
          headers:
            body instanceof FormData
              ? {}
              : { "Content-Type": "application/json" },
        }
      : {}),
    cache: "no-store",
    signal,
  });
  if (response.status === 401) {
    window.location.assign("/admin");
    throw new FollowupApiError("Inicia sesión de nuevo para continuar.", 401);
  }
  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new FollowupApiError(
      responseBody.error || "No se pudo completar la operación. Reintenta.",
      response.status,
    );
  return responseBody as T;
}

export function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function newId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (value) =>
    value.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const money = (cents: number, currency: Currency) =>
  `${(cents / 100).toFixed(2)} ${currency}`;
export const visibleDate = (date: string) =>
  date.split("-").reverse().join("/");
export const eventLabels: Record<Change["event"], string> = {
  new: "Nueva oferta",
  "sold-out": "Se agotó",
  restocked: "Volvió a estar disponible",
  relisted: "Volvió a figurar",
  unlisted: "No listado",
  status: "Cambio de estado",
  observed: "Publicación",
};
export const priceLabels: Record<PriceChange["direction"], string> = {
  new: "Primer precio",
  up: "Subió",
  down: "Bajó",
  same: "Se mantuvo",
};

export function Status({ value }: { value: Availability }) {
  const tone =
    value === "available"
      ? "bg-emerald-400/10 text-emerald-200"
      : value === "sold-out"
        ? "bg-rose-400/10 text-rose-200"
        : value === "unlisted"
          ? "bg-white/10 text-slate-300"
          : "bg-gold-500/10 text-gold-400";
  return (
    <span
      className={`inline-flex rounded-md px-2 py-1 text-xs font-semibold ${tone}`}
    >
      {stateLabel[value]}
    </span>
  );
}

export function OfferIdentity({
  offer,
  source,
}: {
  offer: Offer;
  source?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="break-words font-semibold [overflow-wrap:anywhere]">
        {offer.models}
      </p>
      <p className="mt-1 break-words text-sm text-slate-400">
        {[
          offer.brand || "Marca sin confirmar",
          offer.quality || "Calidad sin especificar",
          source,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
    </div>
  );
}

export function ChangeLine({ change }: { change: Change }) {
  return (
    <div className="space-y-1.5 text-sm">
      {change.event !== "observed" && (
        <p className="font-semibold text-gold-400">
          {eventLabels[change.event]}
        </p>
      )}
      {change.prices.map((price) => (
        <p key={price.currency} className="text-slate-300">
          <span
            className={
              price.direction === "up"
                ? "text-rose-200"
                : price.direction === "down"
                  ? "text-emerald-200"
                  : "text-slate-300"
            }
          >
            {priceLabels[price.direction]}
          </span>
          {" · "}
          {price.before !== null && price.direction !== "same" ? (
            <>
              {money(price.before, price.currency)}{" "}
              <span aria-label="a">→</span>{" "}
            </>
          ) : null}
          <span className="font-medium text-white">
            {money(price.after, price.currency)}
          </span>
        </p>
      ))}
      <Status value={change.after.status} />
    </div>
  );
}

export type EvidenceView = {
  publicationId: string;
  partId: string;
  name: string;
  image: boolean;
  row?: DraftRow;
};
export function EvidenceDialog({
  view,
  onClose,
}: {
  view: EvidenceView;
  onClose: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [full, setFull] = useState(!view.row?.region);
  const params = new URLSearchParams({
    publication: view.publicationId,
    capture: view.partId,
  });
  if (!full && view.row) params.set("row", view.row.id);
  return (
    <AdminDialog
      labelledBy="source-title"
      busy={false}
      onClose={onClose}
      className="max-w-4xl border-white/15"
    >
      <header className="mb-4 flex items-start justify-between gap-3">
        <h2 id="source-title" className="break-all text-xl font-bold">
          {view.name}
        </h2>
        <button
          type="button"
          className={secondary}
          aria-label="Cerrar fuente"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </header>
      {view.image &&
        (failed ? (
          <div className="flex items-center gap-2 rounded-xl bg-white/5 p-4 text-sm text-slate-300">
            <ImageOff size={18} />
            La captura caducó o no pudo cargarse.
          </div>
        ) : (
          <div className="overflow-auto rounded-xl bg-white">
            {/* The authenticated endpoint delivers the expiring private evidence directly. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="mx-auto h-auto max-w-full"
              src={`${api}?${params}`}
              alt={
                full
                  ? "Captura de la publicación"
                  : "Recorte de la fila en la publicación"
              }
              onError={() => setFailed(true)}
            />
          </div>
        ))}
      {view.row?.region && !full && !failed && (
        <button
          type="button"
          className={`${secondary} mt-3`}
          onClick={() => setFull(true)}
        >
          Ver captura completa
        </button>
      )}
      {view.row?.source && (
        <p className="mt-4 whitespace-pre-wrap break-words text-sm text-slate-300">
          {view.row.source}
        </p>
      )}
    </AdminDialog>
  );
}
