"use client";
import Link from "next/link";
import { WhatsAppAvatar as Avatar } from "@/components/WhatsAppAvatar";
import { WhatsAppText } from "@/components/WhatsAppText";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Search,
  Send,
  User,
  Info,
  X,
  MessageSquare,
  ChevronDown,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { checkAdminSession } from "@/lib/auth-client";
import { businessFields } from "@/lib/whatsapp/customerPolicy";
type Contact = {
  hasPhoto?: boolean;
  photoExpiresAt?: string;
  _id: string;
  name?: string;
  alias?: string;
  paused?: boolean;
  review?: string;
  lastAt: string;
  lastMessage: string;
  status: string;
  count: number;
};
type Log = {
  _id: string;
  createdAt: string;
  replyAt?: string;
  audioTranscript?: string;
  timestamp: string;
  senderPhone: string;
  userMessage: string;
  botReply: string;
  direction?: string;
  status?: string;
  messageId?: string;
  groupedInto?: string;
  imageId?: string;
  outboundId?: string;
  actionExecuted?: string;
};
type Detail = {
  messages: Log[];
  cursor: string | null;
  hasMore: boolean;
  paused: boolean;
  profile?: {
    name?: string;
    alias?: string;
    review?: string;
    photoExpiresAt?: string;
    hasPhoto?: boolean;
  };
};
type Health = {
  inbound: number;
  outbound: number;
  failed: number;
  oldestMs: number;
  processingP95: number | null;
  waitingP95: number | null;
  deliveryP95: number | null;
  sampleCount: number;
  bridgeConnected: boolean;
  aiConfigured: boolean;
};
const labels: Record<string, string> = {
  received: "Recibido",
  processing: "Preparando",
  queued: "En cola",
  sending: "Enviando",
  submitted: "Esperando confirmación",
  sent: "Enviado",
  delivered: "Entregado",
  read: "Leído",
  failed: "Falló",
  cancelled: "Cancelado por atención humana",
  not_replied: "Sin respuesta automática",
  completed: "Procesado",
};
const input =
  "w-full min-h-10 rounded-xl border border-white/10 bg-[#10131E] px-3 py-2 text-sm text-white placeholder:text-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]";
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 text-sm font-semibold text-gray-200 transition-colors duration-150 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] disabled:opacity-40 motion-reduce:transition-none";
const clock = (d: string) =>
  new Date(d).toLocaleTimeString("es-CU", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Havana",
  });
const date = (d: string) =>
  new Date(d).toLocaleDateString("es-CU", { timeZone: "America/Havana" });
async function api(url: string, init?: RequestInit) {
  const r = await fetch(url, { cache: "no-store", ...init });
  const body = await r.json();
  if (!r.ok)
    throw new Error(body.error || "No se pudo completar la solicitud.");
  return body;
}
export default function WhatsAppChatPage() {
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1);
  const [phone, setPhone] = useState(""),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("all");
  const [clients, setClients] = useState(false),
    [today, setToday] = useState(false);
  const [detail, setDetail] = useState<Detail | null>(null),
    [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [loadingOlder, setLoadingOlder] = useState(false);
  const [info, setInfo] = useState(false),
    [settings, setSettings] = useState(false),
    [alias, setAlias] = useState(""),
    [review, setReview] = useState("open");
  const [knowledge, setKnowledge] = useState<Record<string, string>>({
    hours: "",
    address: "",
    contact: "",
    warranty: "",
    delivery: "",
  });
  const [drafts, setDrafts] = useState<Record<string, string>>({}),
    [newMessages, setNewMessages] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    nearBottom = useRef(true),
    selectedPhone = useRef(""),
    ids = useRef<Record<string, string>>({}),
    photoRequested = useRef("");
  const photoRequests = useRef(new Map<string, number>());
  const replyInput = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!settings) return;
    const previous = document.activeElement as HTMLElement | null;
    const modal = document.querySelector<HTMLElement>('[role="dialog"]');
    const controls = () =>
      Array.from(
        modal?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input, textarea, select, a[href]",
        ) || [],
      );
    controls()[0]?.focus();
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSettings(false);
      }
      if (event.key === "Tab") {
        const list = controls(),
          first = list[0],
          last = list[list.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [settings]);
  useEffect(() => {
    void checkAdminSession().then(setAuthorized);
    const q = new URLSearchParams(location.search);
    setClients(q.get("clients") === "true");
    setToday(q.get("period") === "today");
    const p = q.get("phone");
    if (p && /^\d{8,15}$/.test(p)) setPhone(p);
  }, []);
  const refreshContacts = useCallback(
    async (signal?: AbortSignal) => {
      const q = new URLSearchParams({
        search,
        status,
        page: String(page),
        clients: String(clients),
        period: today ? "today" : "all",
      });
      const r = await api("/api/whatsapp/admin/conversations?" + q, { signal });
      setContacts(r.rows);
      setTotal(r.total);
    },
    [search, status, page, clients, today],
  );
  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    const update = () => {
      if (!document.hidden)
        void refreshContacts(controller.signal).catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        });
    };
    const timer = setTimeout(update, 180),
      interval = setInterval(update, 8000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
      controller.abort();
    };
  }, [authorized, refreshContacts]);
  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    const update = () => {
      if (!document.hidden)
        void api("/api/whatsapp/admin/health", { signal: controller.signal })
          .then(setHealth)
          .catch(() => {});
    };
    update();
    const timer = setInterval(update, 12000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [authorized]);
  const refreshDetail = useCallback(
    async (target: string, signal?: AbortSignal) => {
      const r: Detail = await api(
        "/api/whatsapp/admin/conversations?phone=" + target,
        { signal },
      );
      if (selectedPhone.current !== target) return;
      setDetail((old) => {
        if (!old) return r;
        const map = new Map(old.messages.map((m) => [m._id, m]));
        r.messages.forEach((m) => map.set(m._id, m));
        const added = r.messages.some(
          (m) => !old.messages.some((x) => x._id === m._id),
        );
        if (added && !nearBottom.current) setNewMessages(true);
        return {
          ...r,
          cursor: old.messages.length > 50 ? old.cursor : r.cursor,
          hasMore: old.messages.length > 50 ? old.hasMore : r.hasMore,
          messages: [...map.values()].sort(
            (a, b) =>
              a.createdAt.localeCompare(b.createdAt) ||
              a._id.localeCompare(b._id),
          ),
        };
      });
      if (nearBottom.current)
        requestAnimationFrame(() => {
          if (scroll.current)
            scroll.current.scrollTop = scroll.current.scrollHeight;
        });
    },
    [],
  );
  useEffect(() => {
    selectedPhone.current = phone;
    setDetail(null);
    setInfo(false);

    setNewMessages(false);
    nearBottom.current = true;
    if (!phone || !authorized) return;
    const controller = new AbortController();
    const update = () => {
      if (!document.hidden)
        void refreshDetail(phone, controller.signal).catch((e) => {
          if (e.name !== "AbortError") setError(e.message);
        });
    };
    update();
    const timer = setInterval(update, 4000);
    return () => {
      controller.abort();
      clearInterval(timer);
    };
  }, [phone, authorized, refreshDetail]);
  useEffect(() => {
    if (detail?.profile) {
      setAlias(detail.profile.alias || "");
      setReview(detail.profile.review || "open");
    }
  }, [phone, detail?.profile?.alias, detail?.profile?.review]);
  useEffect(() => {
    if (!authorized || document.hidden) return;
    const now = Date.now();
    const phones = contacts
      .filter(
        (c) =>
          (!c.photoExpiresAt || Date.parse(c.photoExpiresAt) <= now) &&
          (photoRequests.current.get(c._id) || 0) <= now,
      )
      .map((c) => c._id);
    if (!phones.length) return;
    phones.forEach((p) => photoRequests.current.set(p, now + 300000));
    void api("/api/whatsapp/admin/conversations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "photos", phones }),
    }).catch(() => phones.forEach((p) => photoRequests.current.delete(p)));
  }, [contacts, authorized]);
  useEffect(() => {
    if (!info || !phone || photoRequested.current === phone) return;
    photoRequested.current = phone;
    void api("/api/whatsapp/admin/conversations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, action: "photo" }),
    }).catch(() => {});
  }, [info, phone]);
  useEffect(() => {
    if (!settings) return;
    void api("/api/whatsapp/admin/knowledge")
      .then((k) =>
        setKnowledge(
          Object.fromEntries(
            Object.keys(businessFields).map((key) => [key, k[key] || ""]),
          ),
        ),
      )
      .catch((e) => setError(e.message));
  }, [settings]);
  const patch = async (body: object) => {
    setBusy(true);
    setError("");
    try {
      await api("/api/whatsapp/admin/conversations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, ...body }),
      });
      await Promise.all([refreshDetail(phone), refreshContacts()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    const text = (drafts[phone] || "").trim();
    if (!text || busy) return;
    const target = phone;
    setBusy(true);
    setError("");
    const key = target + ":" + text;
    const requestId = (ids.current[key] ||= crypto.randomUUID());
    try {
      await api("/api/whatsapp/admin/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: target,
          text,
          requestId,
          takeAttention: true,
        }),
      });
      delete ids.current[key];
      setDrafts((d) => ({
        ...d,
        [target]: d[target]?.trim() === text ? "" : d[target],
      }));
      nearBottom.current = true;
      await refreshDetail(target);
      await refreshContacts();
      replyInput.current?.focus();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const older = async () => {
    if (!detail?.cursor || loadingOlder) return;
    setLoadingOlder(true);
    const target = phone;
    const h = scroll.current?.scrollHeight || 0,
      top = scroll.current?.scrollTop || 0;
    try {
      const r: Detail = await api(
        "/api/whatsapp/admin/conversations?phone=" +
          target +
          "&before=" +
          encodeURIComponent(detail.cursor),
      );
      if (target !== selectedPhone.current) return;
      setDetail((old) =>
        old
          ? {
              ...old,
              cursor: r.cursor,
              hasMore: r.hasMore,
              messages: [
                ...r.messages.filter(
                  (m) => !old.messages.some((x) => x._id === m._id),
                ),
                ...old.messages,
              ],
            }
          : old,
      );
      requestAnimationFrame(() => {
        if (scroll.current)
          scroll.current.scrollTop = top + scroll.current.scrollHeight - h;
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingOlder(false);
    }
  };
  const selected = contacts.find((c) => c._id === phone),
    name =
      detail?.profile?.alias ||
      detail?.profile?.name ||
      selected?.alias ||
      selected?.name ||
      "+" + phone;
  const seconds = (n: number | null | undefined) =>
    n == null ? "Sin datos" : `${(n / 1000).toFixed(1)} s`;
  if (authorized === null)
    return (
      <main className="p-6 text-gray-400" role="status">
        Verificando sesión…
      </main>
    );
  if (!authorized)
    return (
      <main className="mx-auto max-w-md p-6 text-white">
        <p>Inicia sesión para acceder a las conversaciones.</p>
        <Link className={button + " mt-4"} href="/admin">
          Abrir panel
        </Link>
      </main>
    );
  return (
    <main className="wa-workspace mx-auto flex h-[100dvh] max-w-7xl flex-col overflow-hidden px-2 text-white sm:px-4">
      <header className="flex min-h-16 shrink-0 items-center justify-between gap-2 border-b border-white/10">
        <Link
          href="/admin/whatsapp"
          className={button}
          aria-label="Volver al panel de WhatsApp"
        >
          <ArrowLeft size={18} />
          <span className="hidden sm:inline">Panel WhatsApp</span>
        </Link>
        <h1 className="text-base font-bold">Conversaciones</h1>
        <button
          className={button}
          onClick={() => setSettings(true)}
          aria-label="Información del negocio"
        >
          <Settings size={18} />
        </button>
      </header>
      <div
        className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 py-2 text-xs text-gray-400"
        aria-label="Estado del servicio"
      >
        <span
          className={
            health?.bridgeConnected ? "text-emerald-300" : "text-amber-300"
          }
        >
          {health
            ? health.bridgeConnected
              ? "Puente conectado"
              : "Puente sin conexión"
            : "Verificando conexión"}
        </span>
        <span>
          {health
            ? health.aiConfigured
              ? "IA configurada"
              : "IA sin configurar"
            : "IA: sin datos"}
        </span>
        <span>En cola: {health?.inbound ?? "—"}</span>
        <span>Envíos: {health?.outbound ?? "—"}</span>
        <span className="hidden lg:inline">
          Espera máx.: {seconds(health?.oldestMs)} · Preparación P95:{" "}
          {seconds(health?.processingP95)}
        </span>
      </div>
      {error && (
        <div
          role="alert"
          className="mb-2 flex shrink-0 items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200"
        >
          {error}
          <button
            aria-label="Cerrar aviso"
            className={button}
            onClick={() => setError("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
      <div className="relative mb-2 flex min-h-0 flex-1 overflow-hidden rounded-2xl border border-white/10 bg-[#0F121C]">
        <aside
          aria-label="Lista de conversaciones"
          className={`${phone ? "hidden md:flex" : "flex"} w-full shrink-0 flex-col border-r border-white/10 md:w-[280px] lg:w-[320px]`}
        >
          <div className="space-y-2 border-b border-white/10 p-3">
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3 top-3 text-[#D4AF37]"
              />
              <input
                aria-label="Buscar cliente por nombre o número"
                className={input + " pl-9"}
                placeholder="Nombre o número"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filtro de atención"
                className={input}
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
              >
                <option value="all">Todas</option>
                <option value="human">Atención humana</option>
                <option value="pending">Pendientes</option>
                <option value="failed">Fallos</option>
                <option value="review">Revisar</option>
                <option value="resolved">Resueltas</option>
              </select>
              <select
                aria-label="Periodo de clientes"
                className={input}
                value={today ? "today" : "all"}
                onChange={(e) => {
                  setToday(e.target.value === "today");
                  setPage(1);
                }}
              >
                <option value="all">Todo el historial</option>
                <option value="today">Hoy</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-400">
              <input
                type="checkbox"
                checked={clients}
                onChange={(e) => {
                  setClients(e.target.checked);
                  setPage(1);
                }}
              />
              Solo clientes · {total} contactos únicos
            </label>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {contacts.map((c) => (
              <button
                key={c._id}
                aria-current={phone === c._id ? "true" : undefined}
                onClick={() => setPhone(c._id)}
                className={`flex w-full items-center gap-3 border-b border-white/5 p-3 text-left transition-colors duration-150 focus-visible:outline focus-visible:outline-[#D4AF37] motion-reduce:transition-none ${phone === c._id ? "bg-[#D4AF37]/10" : "hover:bg-white/5"}`}
              >
                <Avatar
                  name={c.alias || c.name || c._id}
                  phone={c._id}
                  hasPhoto={c.hasPhoto}
                  photoExpiresAt={c.photoExpiresAt}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2">
                    <span className="truncate text-sm font-semibold">
                      {c.alias || c.name || "+" + c._id}
                    </span>
                    <span className="shrink-0 text-[11px] text-gray-500">
                      {clock(c.lastAt)}
                    </span>
                  </span>
                  <span className="mt-1 block truncate text-xs text-gray-400">
                    {c.lastMessage}
                  </span>
                  <span
                    className={`mt-1 block text-[11px] ${c.paused ? "text-amber-300" : "text-gray-500"}`}
                  >
                    {c.paused
                      ? "Atención humana"
                      : labels[c.status] || "Conversación"}
                    {c.review === "review"
                      ? " · Revisar"
                      : c.review === "resolved"
                        ? " · Resuelto"
                        : ""}
                  </span>
                </span>
              </button>
            ))}
            {!contacts.length && (
              <p className="p-5 text-center text-sm text-gray-500">
                No hay conversaciones con estos filtros.
              </p>
            )}
          </div>
          <div className="flex items-center justify-between border-t border-white/10 p-2 text-xs text-gray-400">
            <button
              className={button}
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(total / 40))}
            </span>
            <button
              className={button}
              disabled={page * 40 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </div>
        </aside>
        <section
          aria-label="Conversación seleccionada"
          className={`${phone ? "flex" : "hidden md:flex"} min-w-0 flex-1 flex-col`}
        >
          {!phone ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-gray-500">
              <MessageSquare size={32} className="text-[#D4AF37]" />
              <p className="text-sm">
                Selecciona una conversación para atenderla.
              </p>
              <p className="max-w-sm text-xs">
                Solo se muestra el historial conservado por la aplicación.
              </p>
            </div>
          ) : (
            <>
              <div className="flex min-h-16 shrink-0 items-center gap-2 border-b border-white/10 px-3">
                <button
                  className={button + " md:hidden"}
                  aria-label="Volver a conversaciones"
                  onClick={() => setPhone("")}
                >
                  <ArrowLeft size={18} />
                </button>
                <Avatar
                  name={name}
                  phone={phone}
                  hasPhoto={detail?.profile?.hasPhoto}
                  photoExpiresAt={detail?.profile?.photoExpiresAt}
                />
                <button
                  onClick={() => setInfo(true)}
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="block truncate text-sm font-semibold">
                    {name}
                  </span>
                  <span className="block text-xs text-gray-400">
                    +{phone} ·{" "}
                    {detail?.paused ? "Atención humana" : "Bot activo"}
                  </span>
                </button>
                <button
                  className={button}
                  onClick={() => setInfo(true)}
                  aria-label="Ver ficha del contacto"
                >
                  <Info size={18} />
                </button>
              </div>
              <div
                ref={scroll}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  nearBottom.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 100;
                  if (nearBottom.current) setNewMessages(false);
                }}
                className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-3 sm:p-4"
              >
                {detail?.hasMore && (
                  <div className="text-center">
                    <button
                      className={button}
                      disabled={loadingOlder}
                      onClick={() => void older()}
                    >
                      {loadingOlder ? "Cargando…" : "Mensajes anteriores"}
                    </button>
                  </div>
                )}
                {!detail && (
                  <p
                    className="text-center text-sm text-gray-500"
                    role="status"
                  >
                    Cargando conversación…
                  </p>
                )}
                {detail?.messages.map((m, i, all) => (
                  <div key={m._id}>
                    {(i === 0 ||
                      date(m.createdAt) !== date(all[i - 1].createdAt)) && (
                      <p className="my-4 text-center text-[11px] text-gray-500">
                        {date(m.createdAt)}
                      </p>
                    )}
                    {!["manual", "notice", "campaign"].includes(
                      m.direction || "",
                    ) && (
                      <div className="mb-2 w-fit max-w-[90%] rounded-2xl rounded-tl-sm border border-white/10 bg-[#191E2B] px-3 py-2 sm:max-w-[80%]">
                        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                          {m.userMessage}
                        </p>
                        {m.audioTranscript && (
                          <p className="mt-2 whitespace-pre-wrap text-sm text-gray-300">
                            <span className="text-xs text-[#E5C158]">
                              Transcripción de audio:
                            </span>
                            <br />
                            {m.audioTranscript}
                          </p>
                        )}
                        <p className="mt-1 text-right text-[10px] text-gray-500">
                          {m.actionExecuted?.startsWith("AUDIO")
                            ? "Nota de voz · "
                            : ""}
                          {clock(m.createdAt)}
                        </p>
                      </div>
                    )}
                    {m.botReply &&
                      !["received", "processing", "not_replied"].includes(
                        m.status || "",
                      ) &&
                      (!m.groupedInto || m.groupedInto === m.messageId) && (
                        <div className="ml-auto w-fit max-w-[90%] rounded-2xl rounded-tr-sm border border-[#D4AF37]/20 bg-[#D4AF37]/10 px-3 py-2 sm:max-w-[80%]">
                          <p className="mb-1 text-[10px] font-semibold text-[#E5C158]">
                            {m.direction === "manual"
                              ? "Equipo El Arca"
                              : m.direction === "campaign"
                                ? "Comunicación del negocio"
                                : "Asistente"}
                          </p>
                          {m.imageId && (
                            <a
                              href={`/api/product-images/${m.imageId}/image`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Abrir imagen enviada"
                              className="mb-2 block aspect-[4/3] w-56 max-w-full overflow-hidden rounded-xl bg-black/20"
                            >
                              <img
                                src={`/api/product-images/${m.imageId}/image`}
                                alt="Imagen enviada"
                                loading="lazy"
                                className="h-full w-full object-contain"
                              />
                            </a>
                          )}
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                            <WhatsAppText text={m.botReply} />
                          </p>
                          <p
                            className={`mt-1 text-right text-[10px] ${m.status === "failed" ? "text-red-300" : m.status === "read" ? "text-emerald-300" : "text-gray-400"}`}
                          >
                            {clock(m.replyAt || m.createdAt)} ·{" "}
                            {labels[m.status || ""] || "Registrado"}
                          </p>
                        </div>
                      )}
                    {["received", "processing", "not_replied"].includes(
                      m.status || "",
                    ) && (
                      <p className="mt-1 text-right text-xs text-gray-500">
                        {labels[m.status!]}
                      </p>
                    )}
                  </div>
                ))}
              </div>
              {newMessages && (
                <button
                  className={button + " mx-auto my-1 shrink-0 text-[#E5C158]"}
                  onClick={() => {
                    if (scroll.current)
                      scroll.current.scrollTop = scroll.current.scrollHeight;
                    setNewMessages(false);
                  }}
                >
                  <ChevronDown size={16} />
                  Mensajes nuevos
                </button>
              )}
              <div className="wa-composer shrink-0 border-t border-white/10 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-gray-500">
                    {detail?.paused
                      ? "El bot está pausado"
                      : "Responder pausa el bot"}
                  </span>
                  <button
                    className={button + " text-xs"}
                    disabled={busy || !detail}
                    onClick={() =>
                      void patch({
                        action: detail?.paused ? "resume" : "pause",
                      })
                    }
                  >
                    {detail?.paused ? "Reanudar bot" : "Tomar atención"}
                  </button>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send();
                  }}
                  className="flex items-end gap-2"
                >
                  <textarea
                    ref={replyInput}
                    rows={2}
                    maxLength={20000}
                    aria-label="Respuesta al cliente"
                    placeholder="Escribe una respuesta…"
                    className={input + " max-h-32 resize-y"}
                    value={drafts[phone] || ""}
                    onChange={(e) =>
                      setDrafts((d) => ({ ...d, [phone]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.shiftKey &&
                        !e.nativeEvent.isComposing
                      ) {
                        e.preventDefault();
                        void send();
                      }
                    }}
                  />
                  <button
                    className={
                      button +
                      " min-h-11 bg-[#D4AF37] text-black hover:bg-[#E5C158]"
                    }
                    type="submit"
                    disabled={busy || !(drafts[phone] || "").trim() || !detail}
                    aria-label="Enviar respuesta"
                  >
                    <Send size={18} />
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
        {info && phone && (
          <aside
            aria-label="Ficha del contacto"
            className="absolute inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto border-l border-white/10 bg-[#10131E] p-4 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="font-semibold">Ficha del contacto</h2>
              <button
                className={button}
                onClick={() => setInfo(false)}
                aria-label="Cerrar ficha"
              >
                <X size={18} />
              </button>
            </div>
            <div className="mb-4 flex items-center gap-3">
              <div className="relative h-10 w-10">
                <Avatar
                  name={name}
                  phone={phone}
                  hasPhoto={detail?.profile?.hasPhoto}
                  photoExpiresAt={detail?.profile?.photoExpiresAt}
                />
              </div>
              <div>
                <p className="text-sm font-bold">+{phone}</p>
                <p className="text-xs text-gray-500">
                  Foto opcional según privacidad
                </p>
              </div>
            </div>
            <p className="mb-4 text-sm text-gray-400">
              Nombre de WhatsApp: {detail?.profile?.name || "No disponible"}
              <span className="mt-1 block text-xs text-gray-500">
                Nombre declarado; no verifica identidad.
              </span>
            </p>
            <label className="mb-3 block space-y-1 text-xs text-gray-400">
              Alias del negocio
              <input
                className={input}
                maxLength={100}
                value={alias}
                onChange={(e) => setAlias(e.target.value)}
              />
            </label>
            <label className="mb-3 block space-y-1 text-xs text-gray-400">
              Seguimiento
              <select
                className={input}
                value={review}
                onChange={(e) => setReview(e.target.value)}
              >
                <option value="open">Abierto</option>
                <option value="review">Revisar</option>
                <option value="resolved">Resuelto</option>
              </select>
            </label>
            <button
              className={button}
              disabled={busy}
              onClick={() => void patch({ action: "profile", alias, review })}
            >
              Guardar ficha
            </button>
            <p className="mt-6 text-xs leading-relaxed text-gray-500">
              Las marcas de seguimiento no cambian la entrega del mensaje ni
              reanudan el bot. Los mensajes escritos directamente en WhatsApp
              pueden no figurar en este historial.
            </p>
          </aside>
        )}
      </div>
      {settings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
          role="dialog"
          aria-modal="true"
          aria-label="Información verificada del negocio"
        >
          <section className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#10131E] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <ShieldCheck size={18} className="text-[#D4AF37]" />
                Información del negocio
              </h2>
              <button
                className={button}
                onClick={() => setSettings(false)}
                aria-label="Cerrar configuración"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mb-4 text-xs text-gray-400">
              Solo datos confirmados. Un campo vacío no autoriza al bot a
              inventar una respuesta.
            </p>
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await api("/api/whatsapp/admin/knowledge", {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(knowledge),
                  });
                  setSettings(false);
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {Object.entries(businessFields).map(([key, label]) => (
                <label
                  key={key}
                  className="block space-y-1 text-xs text-gray-400"
                >
                  {label}
                  <textarea
                    rows={2}
                    maxLength={1200}
                    className={input}
                    value={knowledge[key] || ""}
                    onChange={(e) =>
                      setKnowledge((k) => ({ ...k, [key]: e.target.value }))
                    }
                  />
                </label>
              ))}
              <p className="text-xs text-gray-500">
                Muestras recientes: {health?.sampleCount ?? 0}. Espera P95:{" "}
                {seconds(health?.waitingP95)}. Preparación P95:{" "}
                {seconds(health?.processingP95)}. Entrega desde cola P95:{" "}
                {seconds(health?.deliveryP95)}. Fallos por revisar:{" "}
                {health?.failed ?? "—"}.
              </p>
              <button
                className={button + " bg-[#D4AF37]/15 text-[#E5C158]"}
                disabled={busy}
                type="submit"
              >
                Guardar información
              </button>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
