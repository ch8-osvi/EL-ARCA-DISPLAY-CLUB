"use client";

import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ChartNoAxesColumnIncreasing,
  ClipboardList,
  FileText,
  GitCompareArrows,
  History,
  Layers,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AdminDialog from "@/components/AdminDialog";
import {
  comparableVariant,
  stateLabel,
  type Availability,
  type Currency,
} from "@/lib/competition/publications";
import type {
  Publication,
  StoredChange,
  StoredOffer,
} from "@/lib/competition/store";
import PublicationEditor from "./editor";
import {
  ChangeLine,
  EvidenceDialog,
  OfferIdentity,
  Status,
  field,
  money,
  newId,
  primary,
  request,
  secondary,
  surface,
  today,
  visibleDate,
  type CompetitorBrief,
  type DraftDetail,
  type EvidenceView,
} from "./shared";

type Tab = "offers" | "history" | "compare" | "drafts";
const tabs = [
  { id: "offers", label: "Ofertas vigentes", icon: Layers },
  { id: "history", label: "Historial", icon: History },
  { id: "compare", label: "Comparar", icon: GitCompareArrows },
  { id: "drafts", label: "Borradores", icon: ClipboardList },
] as const;
type Overview = {
  competitors: CompetitorBrief[];
  drafts: Pick<Publication, "_id" | "competitorId" | "date" | "complete">[];
};
type Results = {
  items: (StoredOffer | StoredChange)[];
  count: number;
  size: number;
};
const emptyOverview: Overview = { competitors: [], drafts: [] };
const emptyResults: Results = { items: [], count: 0, size: 40 };

function CompareList({
  items,
  names,
  query,
  currency,
}: {
  items: StoredOffer[];
  names: Map<string, string>;
  query: string;
  currency: Currency;
}) {
  const groups = new Map<string, { items: StoredOffer[]; exact: boolean }>();
  for (const item of items) {
    if (item.offer.prices[currency] === undefined) continue;
    const group = comparableVariant(item.offer, query, currency);
    const key = group || item._id;
    const entry = groups.get(key) || { items: [], exact: !!group };
    entry.items.push(item);
    groups.set(key, entry);
  }
  if (!groups.size)
    return (
      <p className={`${surface} p-5 text-sm text-slate-300`}>
        No hay ofertas con ese modelo y moneda.
      </p>
    );
  return (
    <div className="space-y-4">
      {[...groups].map(([key, { items, exact }]) => (
        <section key={key} className={`${surface} p-4 sm:p-5`}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="font-semibold text-white">
              {items[0].offer.quality || "Calidad por confirmar"}
            </h2>
            <span className="rounded-md bg-white/5 px-2 py-1 text-xs text-slate-300">
              {exact
                ? `${new Set(items.map(({ competitorId }) => competitorId)).size} competidores`
                : "Variante por confirmar"}
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {items
              .slice()
              .sort(
                (a, b) => a.offer.prices[currency]! - b.offer.prices[currency]!,
              )
              .map(({ _id, competitorId, offer }) => (
                <article
                  className="min-w-0 rounded-xl border border-white/10 bg-obsidian-900 p-4"
                  key={_id}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-gold-400">
                      {names.get(competitorId)}
                    </p>
                    <time
                      className="text-xs text-slate-400"
                      dateTime={offer.date}
                    >
                      {visibleDate(offer.date)}
                    </time>
                  </div>
                  <OfferIdentity offer={offer} />
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <p className="text-lg font-bold tabular-nums">
                      {money(offer.prices[currency]!, currency)}
                    </p>
                    <Status value={offer.status} />
                  </div>
                </article>
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function CompetitionPanel() {
  const [tab, setTab] = useState<Tab>("offers");
  const [overview, setOverview] = useState<Overview>(emptyOverview);
  const [overviewReady, setOverviewReady] = useState(false);
  const [results, setResults] = useState<Results>(emptyResults);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [status, setStatus] = useState("");
  const [change, setChange] = useState("");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<"draft" | "competitor" | null>(null);
  const [draft, setDraft] = useState<DraftDetail | null>(null);
  const [historySource, setHistorySource] = useState<{
    publication: Publication;
    rowIds: string[];
  } | null>(null);
  const [evidence, setEvidence] = useState<EvidenceView | null>(null);
  const names = new Map(
    overview.competitors.map((competitor) => [competitor._id, competitor.name]),
  );

  const overviewLoad = useCallback(async (signal?: AbortSignal) => {
    const next = await request<Overview>(undefined, undefined, signal);
    if (!signal?.aborted) {
      setOverview(next);
      setOverviewReady(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    overviewLoad(controller.signal).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [overviewLoad, refresh]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 230);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (draft || tab === "drafts" || (tab === "compare" && !search)) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const params = new URLSearchParams({
      view: tab,
      page: String(page),
      q: search,
    });
    if (source && tab !== "compare") params.set("competitorId", source);
    if (tab === "history" && change) params.set("change", change);
    if (tab === "offers" && status) params.set("status", status);
    if (tab === "compare") params.set("status", "available");
    setLoading(true);
    request<Results>(params, undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setResults(next);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tab, page, search, source, status, change, draft, refresh]);

  async function execute(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await task();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Vuelve a intentar.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function openDraft(id: string) {
    const detail = await request<DraftDetail>(
      new URLSearchParams({ publication: id }),
    );
    if (detail.publication.stage !== "draft") {
      setMessage("Esta publicación ya está guardada.");
      setRefresh((value) => value + 1);
      return;
    }
    setDraft(detail);
    window.scrollTo({ top: 0 });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void execute(async () => {
      if (modal === "competitor") {
        const result = await request<{ competitorId: string }>(undefined, {
          action: "createCompetitor",
          name: data.get("name"),
          currency: data.get("currency"),
        });
        await overviewLoad();
        setSource(result.competitorId);
        setModal("draft");
        return;
      }
      const id = newId();
      await request(undefined, {
        action: "createDraft",
        draftId: id,
        competitorId: data.get("source"),
        date: data.get("date"),
        complete: data.get("complete") === "complete",
      });
      await openDraft(id);
      setModal(null);
      setRefresh((value) => value + 1);
    });
  }

  function finish(notice: string) {
    setDraft(null);
    setTab("offers");
    setMessage(notice);
    setRefresh((value) => value + 1);
    window.scrollTo({ top: 0 });
  }
  const pageCount = Math.max(1, Math.ceil(results.count / results.size));

  return (
    <main className="min-h-dvh bg-obsidian-900 pb-16">
      <header className="border-b border-white/10 bg-obsidian-800/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-7">
          <Link
            href="/admin"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm text-slate-300 hover:text-white"
          >
            <ArrowLeft size={17} /> Panel de El Arca
          </Link>
          <span className="flex items-center gap-2 text-sm text-slate-400">
            <LockKeyhole size={14} /> Acceso privado
          </span>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-5 px-4 pt-6 sm:px-7 sm:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-gold-500/20 bg-gold-500/10 p-2.5 text-gold-500 sm:p-3">
              <ChartNoAxesColumnIncreasing size={24} />
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Seguimiento de competidores
            </h1>
          </div>
          {draft ? (
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setDraft(null);
                setTab("drafts");
                setRefresh((value) => value + 1);
              }}
            >
              <ArrowLeft size={16} /> Volver a borradores
            </button>
          ) : (
            <button
              type="button"
              className={primary}
              disabled={!overviewReady}
              onClick={() => {
                setError("");
                setModal(overview.competitors.length ? "draft" : "competitor");
              }}
            >
              <Plus size={18} /> Nueva publicación
            </button>
          )}
        </div>
        {message && (
          <p
            role="status"
            className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3 text-sm text-emerald-100"
          >
            {message}
          </p>
        )}
        {error && !modal && (
          <p
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-100"
          >
            {error}
            <button
              type="button"
              className={secondary}
              onClick={() => {
                setError("");
                setRefresh((value) => value + 1);
              }}
            >
              Reintentar
            </button>
          </p>
        )}

        {draft ? (
          <PublicationEditor
            key={draft.publication._id}
            data={draft}
            onUpdate={setDraft}
            onFinish={finish}
          />
        ) : (
          <>
            <nav
              className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-obsidian-800 p-1 sm:grid-cols-4"
              aria-label="Seguimiento"
            >
              {tabs.map(({ id, label, icon: Icon }) => (
                <button
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => {
                    setError("");
                    setTab(id);
                    setPage(1);
                  }}
                  className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold ${tab === id ? "bg-gold-500/15 text-gold-400" : "text-slate-300 hover:bg-white/5"}`}
                  key={id}
                >
                  <Icon size={17} />
                  {label}
                  {id === "drafts" && overview.drafts.length > 0 && (
                    <span className="text-xs text-slate-300">
                      {overview.drafts.length}
                    </span>
                  )}
                </button>
              ))}
            </nav>

            {tab === "drafts" ? (
              <section className={`${surface} p-4 sm:p-6`}>
                <h2 className="mb-3 text-lg font-semibold">
                  Publicaciones por revisar
                </h2>
                {overview.drafts.length ? (
                  <ul className="divide-y divide-white/10">
                    {overview.drafts.map((item) => (
                      <li
                        key={item._id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-semibold">
                            {names.get(item.competitorId)}
                          </p>
                          <p className="text-sm text-slate-400">
                            {visibleDate(item.date)} ·{" "}
                            {item.complete
                              ? "Lista completa"
                              : "Publicación parcial"}
                          </p>
                        </div>
                        <button
                          type="button"
                          className={secondary}
                          disabled={busy}
                          onClick={() =>
                            void execute(() => openDraft(item._id))
                          }
                        >
                          Continuar revisión <ArrowRight size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-400">
                    Las publicaciones pendientes de confirmar aparecerán aquí.
                  </p>
                )}
              </section>
            ) : (
              <>
                <section
                  aria-label="Filtros"
                  className={`${surface} grid gap-3 p-4 sm:grid-cols-3 sm:p-5`}
                >
                  <label className="block text-sm">
                    Buscar modelo o código
                    <span className="relative block">
                      <Search
                        size={17}
                        className="pointer-events-none absolute left-3 top-3.5 text-slate-400"
                      />
                      <input
                        type="search"
                        className={`${field} pl-9`}
                        value={query}
                        maxLength={100}
                        onChange={(event) => setQuery(event.target.value)}
                        placeholder="Note 8, X6525…"
                      />
                    </span>
                  </label>
                  {tab !== "compare" && (
                    <label className="block text-sm">
                      Competidor
                      <select
                        className={field}
                        value={source}
                        onChange={(event) => {
                          setSource(event.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">Todos</option>
                        {overview.competitors.map((item) => (
                          <option key={item._id} value={item._id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {tab === "offers" && (
                    <label className="block text-sm">
                      Disponibilidad
                      <select
                        className={field}
                        value={status}
                        onChange={(event) => {
                          setStatus(event.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">Todos los estados</option>
                        {Object.entries(stateLabel).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {tab === "history" && (
                    <label className="block text-sm">
                      Tipo de cambio
                      <select
                        className={field}
                        value={change}
                        onChange={(event) => {
                          setChange(event.target.value);
                          setPage(1);
                        }}
                      >
                        <option value="">Todos los cambios</option>
                        <option value="up">Subió</option>
                        <option value="down">Bajó</option>
                        <option value="same">Se mantuvo</option>
                        <option value="new">Primer precio</option>
                        <option value="sold-out">Se agotó</option>
                        <option value="restocked">
                          Volvió a estar disponible
                        </option>
                        <option value="relisted">Volvió a figurar</option>
                        <option value="unlisted">No listado</option>
                        <option value="status">Cambio de estado</option>
                      </select>
                    </label>
                  )}
                  {tab === "compare" && (
                    <label className="block text-sm">
                      Moneda
                      <select
                        className={field}
                        value={currency}
                        onChange={(event) =>
                          setCurrency(event.target.value as Currency)
                        }
                      >
                        <option value="USD">USD</option>
                        <option value="CUP">CUP</option>
                      </select>
                    </label>
                  )}
                </section>

                {loading ? (
                  <p
                    className={`${surface} flex items-center gap-2 p-5 text-sm text-slate-300`}
                    role="status"
                  >
                    <LoaderCircle
                      size={17}
                      className="animate-spin text-gold-500"
                    />{" "}
                    Cargando ofertas…
                  </p>
                ) : tab === "compare" ? (
                  search ? (
                    <CompareList
                      items={results.items.filter(
                        (item): item is StoredOffer => "offer" in item,
                      )}
                      names={names}
                      query={search}
                      currency={currency}
                    />
                  ) : (
                    <p className={`${surface} p-5 text-sm text-slate-300`}>
                      Busca un modelo o código para comparar precios vigentes.
                    </p>
                  )
                ) : results.count ? (
                  <ul
                    className={`${surface} divide-y divide-white/10 overflow-hidden`}
                  >
                    {results.items.map((item) =>
                      "offer" in item ? (
                        <li
                          key={item._id}
                          className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-6"
                        >
                          <OfferIdentity
                            offer={item.offer}
                            source={names.get(item.competitorId)}
                          />
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            {Object.entries(item.offer.prices).map(
                              ([currency, amount]) => (
                                <span
                                  className="rounded bg-white/5 px-2 py-1 text-sm font-semibold tabular-nums"
                                  key={currency}
                                >
                                  {money(amount, currency as Currency)}
                                </span>
                              ),
                            )}
                            <Status value={item.status as Availability} />
                            <time
                              className="text-xs text-slate-400"
                              dateTime={item.offer.date}
                            >
                              {visibleDate(item.offer.date)}
                            </time>
                          </div>
                        </li>
                      ) : (
                        <li
                          key={item._id}
                          className="grid gap-3 px-4 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,auto)_auto] sm:items-start sm:px-6"
                        >
                          <div>
                            <OfferIdentity
                              offer={item.change.after}
                              source={names.get(item.competitorId)}
                            />
                            <time
                              className="mt-1 block text-xs text-slate-400"
                              dateTime={item.date}
                            >
                              {visibleDate(item.date)}
                            </time>
                            {item.historical && (
                              <p className="text-xs text-sky-200">
                                Antecedente histórico
                              </p>
                            )}
                          </div>
                          <ChangeLine change={item.change} />
                          <button
                            type="button"
                            className={`${secondary} w-fit`}
                            disabled={busy}
                            onClick={() =>
                              void execute(async () => {
                                const detail = await request<DraftDetail>(
                                  new URLSearchParams({
                                    publication: item.publicationId,
                                  }),
                                );
                                setHistorySource({
                                  publication: detail.publication,
                                  rowIds: item.change.after.rowIds,
                                });
                              })
                            }
                          >
                            <FileText size={15} /> Ver fuente
                          </button>
                        </li>
                      ),
                    )}
                  </ul>
                ) : (
                  <div className={`${surface} p-6 text-slate-300`}>
                    <Archive size={20} className="mb-2 text-gold-500" />
                    <p>
                      {overview.competitors.length
                        ? "No hay resultados con estos filtros."
                        : "Crea un competidor y carga su primera publicación."}
                    </p>
                  </div>
                )}

                {!loading &&
                  pageCount > 1 &&
                  (tab !== "compare" || !!search) && (
                    <nav
                      className="flex items-center justify-between gap-2"
                      aria-label="Paginación de ofertas"
                    >
                      <button
                        type="button"
                        className={secondary}
                        disabled={page <= 1}
                        onClick={() => setPage(page - 1)}
                      >
                        <ArrowLeft size={16} /> Anterior
                      </button>
                      <span className="text-sm text-slate-300">
                        {page} / {pageCount}
                      </span>
                      <button
                        type="button"
                        className={secondary}
                        disabled={page >= pageCount}
                        onClick={() => setPage(page + 1)}
                      >
                        Siguiente <ArrowRight size={16} />
                      </button>
                    </nav>
                  )}
              </>
            )}
          </>
        )}
      </div>

      {modal && (
        <AdminDialog
          labelledBy="create-title"
          busy={busy}
          onClose={() => setModal(null)}
          className="border-gold-500/20"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 id="create-title" className="text-xl font-bold">
              {modal === "competitor"
                ? "Agregar competidor"
                : "Nueva publicación"}
            </h2>
            <button
              type="button"
              className={secondary}
              aria-label="Cerrar"
              disabled={busy}
              onClick={() => setModal(null)}
            >
              <X size={17} />
            </button>
          </div>
          <form key={modal} onSubmit={create} className="space-y-3">
            {modal === "competitor" ? (
              <>
                <label className="block text-sm">
                  Nombre
                  <input
                    name="name"
                    className={field}
                    maxLength={90}
                    required
                  />
                </label>
                <label className="block text-sm">
                  Moneda habitual cuando falta en el post
                  <select name="currency" className={field}>
                    <option value="">Confirmar en cada fila</option>
                    <option value="USD">USD</option>
                    <option value="CUP">CUP</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="block text-sm">
                  Competidor
                  <select
                    name="source"
                    className={field}
                    defaultValue={source || overview.competitors[0]?._id}
                    required
                  >
                    {overview.competitors.map((item) => (
                      <option key={item._id} value={item._id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="text-sm font-semibold text-gold-400 underline underline-offset-4"
                  type="button"
                  disabled={busy}
                  onClick={() => setModal("competitor")}
                >
                  Agregar otro competidor
                </button>
                <label className="block text-sm">
                  Fecha publicada
                  <input
                    type="date"
                    name="date"
                    className={field}
                    defaultValue={today()}
                    required
                  />
                </label>
                <label className="block text-sm">
                  Cobertura
                  <select name="complete" className={field}>
                    <option value="partial">Publicación parcial</option>
                    <option value="complete">
                      Lista completa del competidor
                    </option>
                  </select>
                </label>
              </>
            )}
            {error && (
              <p role="alert" className="text-sm text-rose-200">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <button className={primary} disabled={busy}>
                {busy ? (
                  <LoaderCircle className="animate-spin" size={17} />
                ) : (
                  <Plus size={17} />
                )}
                {modal === "competitor"
                  ? "Guardar competidor"
                  : "Crear borrador"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}
      {historySource && !evidence && (
        <AdminDialog
          labelledBy="history-source-title"
          busy={false}
          onClose={() => setHistorySource(null)}
          className="max-w-2xl border-white/15"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 id="history-source-title" className="text-lg font-bold">
              Publicación del {visibleDate(historySource.publication.date)}
            </h2>
            <button
              type="button"
              className={secondary}
              aria-label="Cerrar"
              onClick={() => setHistorySource(null)}
            >
              <X size={17} />
            </button>
          </div>
          {historySource.publication.stage === "historical" && (
            <p className="mb-4 text-sm text-sky-200">Antecedente histórico</p>
          )}
          {!historySource.rowIds.length && (
            <p className="mb-4 text-sm text-slate-300">
              La oferta dejó de figurar en esta lista completa.
            </p>
          )}
          <ul className="space-y-2">
            {historySource.publication.rows
              .filter(
                (row) =>
                  historySource.rowIds.includes(row.id) || row.omitReason,
              )
              .map((row) => {
                const part = historySource.publication.parts.find(
                  (part) => part.id === row.partId,
                );
                return (
                  <li className="rounded-xl bg-white/5 p-3" key={row.id}>
                    <p className="break-words text-sm text-slate-300">
                      {row.source}
                    </p>
                    {row.omitReason && (
                      <p className="mt-1 text-sm text-gold-400">
                        Omitida · {row.omitReason}
                      </p>
                    )}
                    {part?.kind === "image" && (
                      <button
                        type="button"
                        className={`${secondary} mt-2`}
                        onClick={() =>
                          setEvidence({
                            publicationId: historySource.publication._id,
                            partId: part.id,
                            name: part.title,
                            image: true,
                            row,
                          })
                        }
                      >
                        Ver recorte
                      </button>
                    )}
                  </li>
                );
              })}
          </ul>
          {!historySource.rowIds.length &&
            historySource.publication.parts
              .filter((part) => part.kind === "image")
              .map((part) => (
                <button
                  key={part.id}
                  type="button"
                  className={`${secondary} mt-2`}
                  onClick={() =>
                    setEvidence({
                      publicationId: historySource.publication._id,
                      partId: part.id,
                      name: part.title,
                      image: true,
                    })
                  }
                >
                  {part.title}
                </button>
              ))}
        </AdminDialog>
      )}
      {evidence && (
        <EvidenceDialog view={evidence} onClose={() => setEvidence(null)} />
      )}
    </main>
  );
}
