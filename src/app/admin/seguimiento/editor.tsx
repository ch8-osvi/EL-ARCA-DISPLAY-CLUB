"use client";

import {
  AlertCircle,
  Check,
  ChevronDown,
  ClipboardList,
  ImagePlus,
  LoaderCircle,
  Plus,
  ScanLine,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import AdminDialog from "@/components/AdminDialog";
import { publicationReview } from "@/lib/competition/review";
import type {
  AnnouncedState,
  DraftRow,
  Offer,
} from "@/lib/competition/publications";
import type { Part } from "@/lib/competition/store";
import {
  ChangeLine,
  EvidenceDialog,
  FollowupApiError,
  OfferIdentity,
  field,
  newId,
  primary,
  request,
  secondary,
  surface,
  type DraftDetail,
  type EvidenceView,
} from "./shared";

const stateOptions: [AnnouncedState, string][] = [
  ["infer", "Según lo publicado"],
  ["available", "Disponible"],
  ["sold-out", "Agotado / Modelos en falta"],
  ["ask", "Por consultar"],
  ["order", "Por encargo"],
];
type Mutation = Record<string, unknown> & { action: string };
type Upload = { id: string; file: File };
type Edit = { part: Part; row?: DraftRow };

function RowForm({
  edit,
  publicationId,
  targets,
  busy,
  error,
  reasons,
  onClose,
  onSave,
}: {
  edit: Edit;
  publicationId: string;
  targets: Offer[];
  busy: boolean;
  error: string;
  reasons: string[];
  onClose: () => void;
  onSave: (input: Mutation, next: boolean) => void;
}) {
  const { part, row } = edit;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSave(
      {
        action: "saveRow",
        partId: part.id,
        rowId: row?.id,
        brand: values.get("brand"),
        models: values.get("models"),
        quality: values.get("quality"),
        price: values.get("price"),
        status: values.get("status"),
        omitReason: values.get("omitReason"),
        remember: values.get("remember") === "on",
        targetKey: values.get("targetKey") ?? row?.targetKey,
      },
      (event.nativeEvent as SubmitEvent).submitter?.getAttribute("name") ===
        "next",
    );
  }
  return (
    <AdminDialog
      labelledBy="edit-title"
      busy={busy}
      onClose={onClose}
      className="max-w-2xl border-gold-500/20"
    >
      <h2 id="edit-title" className="mb-4 text-xl font-bold">
        {row ? "Revisar fila" : "Agregar fila"}
      </h2>
      {reasons.length > 0 && (
        <ul className="mb-4 list-disc space-y-1 pl-5 text-sm text-gold-400">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      )}
      {row?.source && (
        <p className="mb-4 max-h-24 overflow-auto rounded-xl bg-white/5 p-3 text-sm text-slate-300">
          {row.source}
        </p>
      )}
      {part.kind === "image" && row?.region && (
        <div className="mb-4 max-h-40 overflow-auto rounded-xl bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/admin/seguimiento?${new URLSearchParams({ publication: publicationId, capture: part.id, row: row.id })}`}
            className="w-full"
            alt="Recorte de la fila"
          />
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm">
          Marca publicada
          <input
            name="brand"
            maxLength={150}
            defaultValue={row?.brand}
            className={field}
            placeholder="Si figura en la publicación"
          />
        </label>
        <label className="block text-sm">
          Modelo y compatibilidades
          <textarea
            name="models"
            maxLength={1400}
            defaultValue={row?.models}
            className={`${field} min-h-20`}
            placeholder="Modelo / código / compatible"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            Calidad y marco
            <input
              name="quality"
              maxLength={150}
              defaultValue={row?.quality}
              className={field}
              placeholder="Original C/M"
            />
          </label>
          <label className="block text-sm">
            Precio publicado
            <input
              name="price"
              maxLength={60}
              defaultValue={row?.price}
              className={field}
              placeholder="15.83 USD"
            />
          </label>
        </div>
        <label className="block text-sm">
          Estado
          <select
            name="status"
            className={field}
            defaultValue={row?.status || part.context}
          >
            {stateOptions.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {targets.length > 0 && (
          <label className="block text-sm">
            Variante a la que se refiere el aviso
            <select
              name="targetKey"
              className={field}
              defaultValue={row?.targetKey || ""}
            >
              <option value="">Elige la oferta publicada</option>
              {targets.map((target) => (
                <option key={target.key} value={target.key}>
                  {target.models} · {target.quality || "Calidad sin indicar"} ·{" "}
                  {target.brand || "Marca sin indicar"}
                </option>
              ))}
            </select>
          </label>
        )}
        {row && (
          <label className="block text-sm">
            Motivo para omitir esta fila
            <input
              name="omitReason"
              maxLength={300}
              defaultValue={row?.omitReason}
              className={field}
              placeholder="Déjalo vacío para incluirla"
            />
          </label>
        )}
        {row?.readModels && (
          <label className="flex items-start gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              name="remember"
              defaultChecked={row.remember}
              className="mt-0.5 size-4 accent-gold-500"
            />
            Recordar la corrección del modelo para este competidor
          </label>
        )}
        {error && (
          <p className="text-sm text-rose-200" role="alert">
            {error}
          </p>
        )}
        <p className="text-sm text-slate-400">
          Al guardar confirmas los datos de esta fila, incluidos los campos que
          no figuran en el original.
        </p>
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            className={secondary}
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </button>
          <button className={primary} disabled={busy}>
            <Check size={16} /> Guardar fila
          </button>
          {row && (
            <button className={secondary} name="next" disabled={busy}>
              Guardar y siguiente pendiente
            </button>
          )}
        </div>
      </form>
    </AdminDialog>
  );
}

export default function PublicationEditor({
  data,
  onUpdate,
  onFinish,
}: {
  data: DraftDetail;
  onUpdate: (detail: DraftDetail) => void;
  onFinish: (message: string) => void;
}) {
  const { publication, competitor, preview, blocked } = data;
  const [text, setText] = useState("");
  const [files, setFiles] = useState<Upload[]>([]);
  const [context, setContext] = useState("");
  const [date, setDate] = useState(publication.date);
  const [complete, setComplete] = useState(publication.complete);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [edit, setEdit] = useState<Edit | null>(null);
  const [evidence, setEvidence] = useState<EvidenceView | null>(null);
  const [discard, setDiscard] = useState(false);
  const [reread, setReread] = useState<Part | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [previewAll, setPreviewAll] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [brandsUnchecked, setBrandsUnchecked] = useState<string | null>(null);
  const reviewRef = useRef<HTMLElement>(null);
  const blockersRef = useRef<HTMLDivElement>(null);
  const query = new URLSearchParams({ publication: publication._id });
  const activePart =
    publication.parts.find((part) => part.id === selected) ||
    publication.parts[0];
  const issues = preview?.issues || {};
  const count = Object.keys(issues).length;
  const changes = preview?.changes || [];
  const reviewed = publication.parts.filter(
    (part) =>
      part.checked &&
      !publication.rows.some((row) => row.partId === part.id && issues[row.id]),
  ).length;
  const metadataDirty =
    date !== publication.date || complete !== publication.complete;
  const review = publicationReview(
    publication,
    preview || { changes: [], issues: {}, protectAbsences: false },
  );
  const confirmationReasons = [
    ...review.reasons,
    ...(metadataDirty
      ? ["Guarda la fecha y la cobertura que modificaste."]
      : []),
    ...(files.length > 0 || !!text.trim()
      ? [
          "Pulsa «Leer publicación» para incorporar el mensaje o las capturas pendientes.",
        ]
      : []),
  ];
  const cannotConfirm = !!blocked || confirmationReasons.length > 0;
  const pendingByPart = new Map<string, number>();
  for (const row of review.pendingRows)
    pendingByPart.set(row.partId, (pendingByPart.get(row.partId) || 0) + 1);

  function openPending() {
    const row = review.pendingRows[0];
    const part = row
      ? publication.parts.find((item) => item.id === row.partId)
      : review.pendingParts[0];
    if (!part) return;
    setSelected(part.id);
    setOnlyIssues(!!row);
    if (row) setEdit({ part, row });
    else
      reviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function send(input: Mutation, version = publication.version) {
    return request<{
      publicationId?: string;
      partId?: string;
      count?: number;
      duplicate?: boolean;
      historical?: boolean;
    }>(undefined, { ...input, draftId: publication._id, version });
  }

  async function reload() {
    const current = await request<DraftDetail>(query);
    if (current.publication.stage !== "draft") {
      onFinish("La publicación ya está guardada.");
      return current;
    }
    onUpdate(current);
    return current;
  }

  async function run(label: string, task: () => Promise<void>) {
    if (busy) return;
    setBusy(label);
    setError("");
    try {
      await task();
    } catch (failure) {
      const message =
        failure instanceof Error
          ? failure.message
          : "Vuelve a intentar la operación.";
      setError(message);
      if (failure instanceof FollowupApiError && failure.status === 409)
        await reload().catch(() => undefined);
      return message;
    } finally {
      setBusy("");
    }
  }

  function change(
    input: Mutation,
    label: string,
    done?: (detail: DraftDetail) => void,
  ) {
    return run(label, async () => {
      await send(input);
      const current = await reload();
      done?.(current);
    });
  }

  async function intake(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() && !files.length) return;
    await run("Preparando la publicación…", async () => {
      if (text.trim()) {
        await send({ action: "addText", text, attached: files.length > 0 });
        setText("");
        await reload();
      }
      for (const [index, item] of files.entries()) {
        setBusy(`Procesando captura ${index + 1} de ${files.length}…`);
        const form = new FormData();
        form.set("capture", item.file);
        form.set("draftId", publication._id);
        form.set("partId", item.id);
        if (context) form.set("context", context);
        const uploaded = await request<{ partId: string }>(undefined, form);
        setFiles((queue) => queue.filter(({ id }) => id !== item.id));
        setSelected(uploaded.partId);
        await reload();
        await send({ action: "processPart", partId: uploaded.partId });
        await reload();
      }
    });
  }

  function openSource(part: Part, row?: DraftRow) {
    setEvidence({
      publicationId: publication._id,
      partId: part.id,
      name: part.title,
      image: part.kind === "image",
      row,
    });
  }

  async function publish() {
    await run("Guardando la publicación…", async () => {
      const result = await send({
        action: "confirm",
        competitorVersion: competitor?.version,
      });
      onFinish(
        result.duplicate
          ? "Esta publicación ya estaba registrada."
          : result.historical
            ? "Publicación guardada como antecedente histórico."
            : `Publicación guardada · ${result.count ?? changes.length} ofertas revisadas.`,
      );
    });
  }

  const partRows = publication.rows.filter(
    (row) => row.partId === activePart?.id,
  );
  const displayed = onlyIssues
    ? partRows.filter((row) => issues[row.id] || row.omitReason)
    : partRows;
  const omissions = publication.rows.filter((row) => row.omitReason).length;
  const activePending = pendingByPart.get(activePart?.id || "") || 0;
  const partIssues = partRows.filter((row) => issues[row.id]);
  return (
    <div className="space-y-5">
      <section
        className={`${surface} p-4 sm:p-6`}
        aria-labelledby="publication-heading"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="publication-heading" className="text-xl font-bold">
            Borrador · {competitor?.name}
          </h2>
          <button
            className={`${secondary} text-rose-200`}
            type="button"
            disabled={!!busy}
            onClick={() => setDiscard(true)}
          >
            <Trash2 size={16} /> Descartar
          </button>
        </div>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void change(
              { action: "metadata", date, complete },
              "Guardando datos…",
            );
          }}
        >
          <label className="text-sm">
            Fecha de publicación
            <input
              type="date"
              className={field}
              required
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </label>
          <label className="text-sm">
            Cobertura
            <select
              value={complete ? "complete" : "partial"}
              className={field}
              onChange={(event) =>
                setComplete(event.target.value === "complete")
              }
            >
              <option value="partial">Publicación parcial</option>
              <option value="complete">Lista completa del competidor</option>
            </select>
          </label>
          <button
            type="submit"
            className={secondary}
            disabled={!metadataDirty || !!busy}
          >
            Guardar fecha y cobertura
          </button>
        </form>
        {complete && (
          <p className="mt-3 text-sm text-gold-400">
            Las ofertas ausentes se propondrán como «No listado».
          </p>
        )}
        {preview?.historical && (
          <p className="mt-3 text-sm text-sky-200">
            La fecha es anterior a la última carga. Se guardará como
            antecedente.
          </p>
        )}
      </section>

      <section
        className={`${surface} p-4 sm:p-6`}
        aria-labelledby="source-heading"
      >
        <h2
          id="source-heading"
          className="flex items-center gap-2 text-lg font-semibold"
        >
          <UploadCloud size={19} className="text-gold-500" /> Publicación de
          WhatsApp
        </h2>
        <form className="mt-4 space-y-3" onSubmit={intake}>
          <label className="block text-sm">
            Mensaje o listado
            <textarea
              className={`${field} min-h-24`}
              rows={4}
              maxLength={120000}
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder="Pega aquí el mensaje, incluido el encabezado «Modelos en falta» si aparece."
              disabled={!!busy}
            />
          </label>
          <div className="grid items-end gap-3 sm:grid-cols-[auto_1fr_auto]">
            <label
              className={`${secondary} relative w-fit cursor-pointer focus-within:ring-2 focus-within:ring-gold-500`}
            >
              <ImagePlus size={17} /> Elegir capturas
              <input
                type="file"
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label="Elegir capturas"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={!!busy}
                onChange={(event) => {
                  const next = Array.from(event.target.files || []);
                  const rejected = next.some((file) => file.size > 4_000_000);
                  setError(
                    rejected
                      ? "Las capturas de más de 4 MB necesitan recortarse antes de agregarlas."
                      : "",
                  );
                  setFiles((queue) => [
                    ...queue,
                    ...next
                      .filter((file) => file.size <= 4_000_000)
                      .map((file) => ({ file, id: newId() })),
                  ]);
                  event.target.value = "";
                }}
              />
            </label>
            {files.length > 0 && (
              <label className="block text-sm">
                Estado en las capturas
                <select
                  className={field}
                  value={context}
                  onChange={(event) => setContext(event.target.value)}
                  disabled={!!busy}
                >
                  <option value="">Detectar según el mensaje</option>
                  {stateOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="submit"
              className={`${primary} sm:col-start-3`}
              disabled={!!busy || (!text.trim() && !files.length)}
            >
              <ScanLine size={17} /> Leer publicación
            </button>
          </div>
          {files.length > 0 && (
            <ul className="space-y-1 text-sm text-slate-300">
              {files.map((item) => (
                <li
                  className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2 py-1"
                  key={item.id}
                >
                  <span className="break-all">{item.file.name}</span>
                  <button
                    type="button"
                    aria-label={`Quitar ${item.file.name}`}
                    disabled={!!busy}
                    className="min-h-10 min-w-10 text-slate-300 hover:text-rose-200"
                    onClick={() =>
                      setFiles((queue) =>
                        queue.filter(({ id }) => id !== item.id),
                      )
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>
        {busy && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-gold-400"
          >
            <LoaderCircle size={16} className="animate-spin" />
            {busy}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-4 flex gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100"
          >
            <AlertCircle className="shrink-0" size={18} />
            {error}
          </p>
        )}
      </section>

      {activePart && (
        <section
          ref={reviewRef}
          className={`${surface} overflow-hidden`}
          aria-labelledby="review-heading"
        >
          <header className="space-y-3 border-b border-white/10 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="review-heading"
                  className="flex items-center gap-2 text-lg font-semibold"
                >
                  <ClipboardList size={19} className="text-gold-500" /> Revisar
                  filas
                </h2>
                <p className="text-sm text-slate-400">
                  {publication.rows.length} filas · {reviewed}/
                  {publication.parts.length} partes revisadas · {count}{" "}
                  pendientes{omissions ? ` · ${omissions} omitidas` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={onlyIssues}
                className={`${secondary} ${onlyIssues ? "border-gold-500/70 text-gold-400" : ""}`}
                onClick={() => setOnlyIssues(!onlyIssues)}
              >
                Solo pendientes y omisiones
              </button>
            </div>
            <label className="block text-sm">
              Parte de la publicación
              <select
                className={field}
                value={activePart.id}
                onChange={(event) => setSelected(event.target.value)}
              >
                {publication.parts.map((part) => (
                  <option key={part.id} value={part.id}>
                    {part.checked && !pendingByPart.get(part.id) ? "✓ " : ""}
                    {part.title}
                    {pendingByPart.get(part.id)
                      ? ` · ${pendingByPart.get(part.id)} pendientes`
                      : ""}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              {activePart.kind === "image" && (
                <button
                  className={secondary}
                  type="button"
                  onClick={() => openSource(activePart)}
                >
                  Ver captura
                </button>
              )}
              {activePart.state !== "ready" && (
                <button
                  type="button"
                  className={secondary}
                  disabled={!!busy}
                  onClick={() =>
                    void change(
                      { action: "processPart", partId: activePart.id },
                      "Leyendo captura…",
                    )
                  }
                >
                  <ScanLine size={16} />{" "}
                  {activePart.state === "failed"
                    ? "Reintentar lectura"
                    : "Leer captura"}
                </button>
              )}
              {activePart.kind === "image" &&
                activePart.state === "ready" &&
                !partRows.some((row) => row.reviewed || row.omitReason) && (
                  <button
                    type="button"
                    className={secondary}
                    disabled={!!busy}
                    onClick={() => setReread(activePart)}
                  >
                    <ScanLine size={16} /> Releer captura
                  </button>
                )}
              <button
                className={secondary}
                type="button"
                disabled={!!busy}
                onClick={() => setEdit({ part: activePart })}
              >
                <Plus size={16} /> Agregar fila
              </button>
              <button
                className={secondary}
                type="button"
                disabled={!!busy}
                onClick={() =>
                  void change(
                    { action: "removePart", partId: activePart.id },
                    "Quitando parte…",
                  )
                }
              >
                Quitar parte
              </button>
            </div>
            {activePart.message && (
              <p className="text-sm text-rose-200" role="alert">
                {activePart.message}
              </p>
            )}
          </header>
          {displayed.length ? (
            <ul className="divide-y divide-white/[.075]">
              {displayed.map((row) => (
                <li
                  className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:px-6"
                  key={row.id}
                >
                  <div className="min-w-0">
                    <p className="font-semibold [overflow-wrap:anywhere]">
                      {row.models || "Modelo por leer"}
                    </p>
                    <p className="mt-1 break-words text-sm text-slate-300">
                      {[
                        row.brand || "Marca sin indicar",
                        row.quality || "Calidad sin indicar",
                        row.price,
                        row.status !== "infer"
                          ? stateOptions.find(
                              ([state]) => state === row.status,
                            )?.[1]
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {issues[row.id]?.map((reason) => (
                      <p className="mt-1 text-sm text-gold-400" key={reason}>
                        {reason}
                      </p>
                    ))}
                    {row.omitReason && (
                      <p className="mt-1 text-sm text-slate-400">
                        Omitida · {row.omitReason}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={secondary}
                      type="button"
                      onClick={() => openSource(activePart, row)}
                    >
                      Original
                    </button>
                    <button
                      className={secondary}
                      type="button"
                      disabled={!!busy}
                      onClick={() => setEdit({ part: activePart, row })}
                    >
                      {issues[row.id] ? "Revisar" : "Editar"}
                      <span className="sr-only"> {row.models}</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-sm text-slate-400 sm:px-6">
              {onlyIssues
                ? "Esta parte no tiene filas pendientes ni omitidas."
                : "Esta parte todavía no tiene filas."}
            </p>
          )}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 p-4 sm:px-6">
            <div>
              <p className="text-sm text-slate-400">
                {activePending
                  ? `${activePending} filas pendientes en esta parte. Guarda cada revisión para resolverlas.`
                  : activePart.checked
                    ? "Parte revisada y sin pendientes"
                    : "Comprueba que estén todos los renglones y sus importes."}
              </p>
              {partRows.some(
                (row) => !row.brand && !row.reviewed && !row.warnings.length,
              ) && (
                <label className="mt-2 flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    className="size-4 accent-gold-500"
                    checked={brandsUnchecked === activePart.id}
                    onChange={(event) =>
                      setBrandsUnchecked(
                        event.target.checked ? activePart.id : null,
                      )
                    }
                  />
                  Confirmo las filas donde la marca no figura
                </label>
              )}
            </div>
            <button
              className={
                activePart.checked && !activePending ? secondary : primary
              }
              type="button"
              disabled={
                !!busy || (activePart.state !== "ready" && !partRows.length)
              }
              onClick={() =>
                activePending && brandsUnchecked !== activePart.id
                  ? setEdit({ part: activePart, row: partIssues[0] })
                  : void change(
                      {
                        action: "reviewPart",
                        partId: activePart.id,
                        checked: activePending ? true : !activePart.checked,
                        acceptUnknownBrand: brandsUnchecked === activePart.id,
                      },
                      "Guardando revisión…",
                    )
              }
            >
              <Check size={16} />
              {activePending
                ? "Revisar pendientes de esta parte"
                : activePart.checked
                  ? "Reabrir revisión"
                  : "Marcar parte como revisada"}
            </button>
          </footer>
        </section>
      )}

      {publication.parts.length > 0 && (
        <section
          className={`${surface} space-y-4 p-4 sm:p-6`}
          aria-labelledby="changes-heading"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="changes-heading" className="text-lg font-semibold">
              Cambios propuestos{" "}
              <span className="text-gold-400">{changes.length}</span>
            </h2>
            <button
              className={primary}
              type="button"
              disabled={!!busy}
              aria-describedby={
                cannotConfirm ? "confirmation-blockers" : undefined
              }
              onClick={() => {
                if (cannotConfirm) {
                  blockersRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "center",
                  });
                  blockersRef.current?.focus({ preventScroll: true });
                } else setConfirming(true);
              }}
            >
              <Check size={17} /> Confirmar publicación
            </button>
          </div>
          {cannotConfirm && (
            <div
              ref={blockersRef}
              id="confirmation-blockers"
              tabIndex={-1}
              className="rounded-xl border border-gold-500/30 bg-gold-500/5 p-4 outline-none focus:ring-2 focus:ring-gold-500/60"
            >
              <p className="flex items-center gap-2 font-semibold text-gold-400">
                <AlertCircle size={18} /> Falta completar la revisión
              </p>
              <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-slate-200">
                {confirmationReasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              {(review.pendingRows.length > 0 ||
                review.pendingParts.length > 0) && (
                <button
                  type="button"
                  className={`${secondary} mt-3`}
                  disabled={!!busy}
                  onClick={openPending}
                >
                  {review.pendingRows.length
                    ? "Revisar primera pendiente"
                    : "Ir a la parte sin revisar"}
                </button>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-rose-200">
              {error}
            </p>
          )}
          {preview?.protectAbsences && publication.complete && (
            <p className="text-sm text-gold-400">
              Hay una fila omitida sin identificar. Corrígela o guarda como
              publicación parcial antes de aplicar ausencias.
            </p>
          )}
          {!changes.length && (
            <p className="text-sm text-slate-400">
              Las ofertas revisadas aparecerán aquí.
            </p>
          )}
          {changes.length > 0 && (
            <ul className="divide-y divide-white/10">
              {(previewAll ? changes : changes.slice(0, 8)).map((item) => (
                <li
                  key={item.key}
                  className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,auto)]"
                >
                  <OfferIdentity offer={item.after} />
                  <ChangeLine change={item} />
                </li>
              ))}
            </ul>
          )}
          {changes.length > 8 && (
            <button
              type="button"
              className={secondary}
              onClick={() => setPreviewAll(!previewAll)}
            >
              <ChevronDown size={16} />
              {previewAll ? "Ver menos" : `Ver los ${changes.length} cambios`}
            </button>
          )}
        </section>
      )}

      {edit && (
        <RowForm
          key={edit.row?.id || edit.part.id}
          edit={edit}
          publicationId={publication._id}
          targets={edit.row ? preview?.targets[edit.row.id] || [] : []}
          busy={!!busy}
          error={error}
          reasons={edit.row ? issues[edit.row.id] || [] : []}
          onClose={() => setEdit(null)}
          onSave={(input, next) =>
            void change(input, "Guardando fila…", (current) => {
              const pending =
                next &&
                current.publication.rows.find(
                  (row) => current.preview?.issues[row.id],
                );
              const part =
                pending &&
                current.publication.parts.find(
                  (item) => item.id === pending.partId,
                );
              if (pending && part) {
                setSelected(part.id);
                setEdit({ part, row: pending });
              } else setEdit(null);
            })
          }
        />
      )}
      {evidence && (
        <EvidenceDialog view={evidence} onClose={() => setEvidence(null)} />
      )}
      {reread && (
        <AdminDialog
          labelledBy="reread-title"
          busy={!!busy}
          onClose={() => setReread(null)}
        >
          <h2 id="reread-title" className="text-lg font-bold">
            Releer captura
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Se volverán a separar y leer los renglones de {reread.title}. Las
            filas de esta captura se sustituirán cuando termine la lectura y
            quedarán pendientes de revisión.
          </p>
          {error && (
            <p className="mt-2 text-sm text-rose-200" role="alert">
              {error}
            </p>
          )}
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              className={secondary}
              disabled={!!busy}
              onClick={() => setReread(null)}
            >
              Volver
            </button>
            <button
              className={primary}
              disabled={!!busy}
              onClick={() =>
                void change(
                  { action: "rereadPart", partId: reread.id },
                  "Repitiendo lectura…",
                  () => setReread(null),
                )
              }
            >
              Releer esta captura
            </button>
          </div>
        </AdminDialog>
      )}
      {discard && (
        <AdminDialog
          labelledBy="discard-title"
          busy={!!busy}
          onClose={() => setDiscard(false)}
          className="border-rose-400/25"
        >
          <h2 id="discard-title" className="text-lg font-bold">
            ¿Descartar este borrador?
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Se retirarán la carga y su revisión del panel.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              className={secondary}
              type="button"
              disabled={!!busy}
              onClick={() => setDiscard(false)}
            >
              Volver
            </button>
            <button
              className={primary}
              type="button"
              disabled={!!busy}
              onClick={() =>
                void run("Descartando…", async () => {
                  await send({ action: "discard" });
                  onFinish("Borrador descartado.");
                })
              }
            >
              Descartar borrador
            </button>
          </div>
        </AdminDialog>
      )}
      {confirming && (
        <AdminDialog
          labelledBy="confirm-title"
          busy={!!busy}
          onClose={() => setConfirming(false)}
          className="border-gold-500/25"
        >
          <h2 id="confirm-title" className="text-lg font-bold">
            Confirmar publicación
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Se guardarán {changes.length} ofertas de {competitor?.name}
            {publication.complete
              ? `, incluidas ${changes.filter((change) => change.event === "unlisted").length} ausencias`
              : ""}
            .
          </p>
          {error && (
            <p className="mt-2 text-sm text-rose-200" role="alert">
              {error}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              className={secondary}
              type="button"
              disabled={!!busy}
              onClick={() => setConfirming(false)}
            >
              Volver
            </button>
            <button
              className={primary}
              type="button"
              disabled={!!busy || cannotConfirm}
              onClick={() => void publish()}
            >
              Guardar publicación
            </button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
