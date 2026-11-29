"use client";
import Link from "next/link";
import { WhatsAppText } from "@/components/WhatsAppText";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Plus,
  Megaphone,
  ImagePlus,
  Upload,
  Save,
  Send,
  Pause,
  Play,
  Ban,
  Copy,
  X,
  CheckCircle2,
} from "lucide-react";
import { checkAdminSession } from "@/lib/auth-client";
import { prepareProductImage } from "@/lib/prepareProductImage";
type Campaign = {
  _id: string;
  name: string;
  text: string;
  imageId?: string;
  status: string;
  revision: number;
  error?: string;
  createdAt: string;
  consentSource?: string;
  progress?: { total: number; done: number };
};
type Recipient = {
  _id: string;
  phone: string;
  name?: string;
  status: string;
  reason?: string;
};
type Service = {
  connected: boolean;
  protocol: number;
  ownerAvailable: boolean;
  ownerMasked: string;
  enabled: boolean;
  mediaEnabled: boolean;
};
type Detail = {
  campaign: Campaign;
  recipients: Recipient[];
  service: Service;
  tests?: { _id: string; status: string; kind: string }[];
};
type Preview = {
  contacts: { phone: string; name: string; reason?: string }[];
  rejected: { row: number; value: string; reason: string }[];
  duplicates: string[];
  overLimit: boolean;
};
const statuses: Record<string, string> = {
  draft: "Borrador",
  running: "En curso",
  paused: "Pausada",
  completed: "Completada",
  cancelled: "Cancelada",
  pending: "Pendiente",
  queued: "En cola",
  sending: "Enviando",
  submitted: "Aceptado; falta confirmación",
  sent: "Enviado",
  delivered: "Entregado",
  read: "Leído",
  excluded: "Excluido",
  failed: "Falló",
  uncertain: "Entrega incierta",
};
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm font-semibold transition-colors duration-150 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] disabled:opacity-40 motion-reduce:transition-none";
const input =
  "w-full rounded-xl border border-white/10 bg-[#10131E] px-3 py-2 text-base text-white placeholder:text-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]";
async function api(query = "", body?: object, signal?: AbortSignal) {
  const r = await fetch("/api/whatsapp/admin/campaigns" + query, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    signal,
    ...(body
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const data = await r.json();
  if (!r.ok)
    throw new Error(data.error || "No se pudo completar la solicitud.");
  return data;
}
export default function CampaignPage() {
  const [auth, setAuth] = useState<boolean | null>(null),
    [rows, setRows] = useState<Campaign[]>([]),
    [service, setService] = useState<Service | null>(null),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1);
  const [id, setId] = useState(""),
    [detail, setDetail] = useState<Detail | null>(null),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [connectionError, setConnectionError] = useState(""),
    [notice, setNotice] = useState("");
  const [name, setName] = useState(""),
    [text, setText] = useState(""),
    [imageId, setImageId] = useState<string | undefined>(),
    [baseRevision, setBaseRevision] = useState(0),
    [dirty, setDirty] = useState(false);
  const [raw, setRaw] = useState(""),
    [country, setCountry] = useState("53"),
    [source, setSource] = useState(""),
    [consent, setConsent] = useState(false),
    [preview, setPreview] = useState<Preview | null>(null),
    [launch, setLaunch] = useState(false),
    [launchConfirmed, setLaunchConfirmed] = useState(false);
  const [restorePhone, setRestorePhone] = useState(""),
    [restoreSource, setRestoreSource] = useState("");
  const selected = useRef(""),
    modal = useRef<HTMLDivElement>(null),
    csvInput = useRef<HTMLInputElement>(null),
    imageInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    void checkAdminSession().then(setAuth);
    const pick = () => {
      const value = new URLSearchParams(location.search).get("id") || "";
      setId(/^[a-f0-9-]{36}$/i.test(value) ? value : "");
    };
    pick();
    window.addEventListener("popstate", pick);
    return () => window.removeEventListener("popstate", pick);
  }, []);
  const choose = (value: string) => {
    if (
      dirty &&
      !window.confirm("Hay cambios sin guardar. ¿Quieres salir del borrador?")
    )
      return;
    setDirty(false);
    setId(value);
    setStep(0);
    history.pushState(null, "", value ? "?id=" + value : location.pathname);
  };
  const loadList = useCallback(
    async (signal?: AbortSignal) => {
      const r = await api("?page=" + page, undefined, signal);
      setConnectionError("");
      setRows(r.rows);
      setTotal(r.total);
      setService(r.service);
    },
    [page],
  );
  const loadDetail = useCallback(
    async (target: string, replace = false, signal?: AbortSignal) => {
      const r: Detail = await api("?id=" + target, undefined, signal);
      if (selected.current !== target) return;
      setConnectionError("");
      setDetail(r);
      setService(r.service);
      if (replace) {
        setName(r.campaign.name);
        setText(r.campaign.text);
        setImageId(r.campaign.imageId);
        setBaseRevision(r.campaign.revision);
        setSource(r.campaign.consentSource || "");
        setRaw("");
        setPreview(null);
        setConsent(false);
        setDirty(false);
      }
    },
    [],
  );
  useEffect(() => {
    if (!auth) return;
    const c = new AbortController();
    const update = () => {
      if (!document.hidden)
        void loadList(c.signal).catch((e) => {
          if (e.name !== "AbortError") setConnectionError(e.message);
        });
    };
    update();
    const timer = setInterval(update, 10000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, [auth, loadList]);
  useEffect(() => {
    selected.current = id;
    setDetail(null);
    if (!id || !auth) return;
    const c = new AbortController();
    void loadDetail(id, true, c.signal).catch((e) => {
      if (e.name !== "AbortError") setConnectionError(e.message);
    });
    const timer = setInterval(() => {
      if (!document.hidden)
        void loadDetail(id, false, c.signal).catch((e) => {
          if (e.name !== "AbortError") setConnectionError(e.message);
        });
    }, 5000);
    return () => {
      c.abort();
      clearInterval(timer);
    };
  }, [id, auth, loadDetail]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!launch) return;
    const previous = document.activeElement as HTMLElement;
    const controls = () =>
      Array.from(
        modal.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled)",
        ) || [],
      );
    controls()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLaunch(false);
      if (e.key === "Tab") {
        const a = controls(),
          first = a[0],
          last = a[a.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      previous?.focus();
    };
  }, [launch]);
  const run = async (action: string, extra: object = {}) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const r = await api("", { id, action, revision: baseRevision, ...extra });
      if (action === "create" || action === "clone") {
        choose(r.id);
      } else {
        await loadDetail(id, true);
        if (action === "test")
          setNotice(
            "Prueba en cola para el propietario. Repetir sobre esta revisión no crea otro envío.",
          );
      }
      await loadList();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!detail) return;
    setBusy(true);
    setError("");
    try {
      await api("", {
        action: "save",
        id,
        revision: baseRevision,
        name,
        text,
        imageId: imageId || null,
        ...(raw.trim()
          ? {
              contactsText: raw,
              country,
              consentConfirmed: consent,
              consentSource: source,
            }
          : {}),
      });
      await loadDetail(id, true);
      await loadList();
      setNotice("Borrador guardado. No se ha enviado nada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const previewContacts = async () => {
    setBusy(true);
    setError("");
    try {
      setPreview(await api("", { action: "preview", text: raw, country }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const csv = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 1048576) throw Error("El CSV supera 1 MB.");
      const value = new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
      setRaw(value);
      setPreview(null);
      setSource(file.name.slice(0, 100));
      setDirty(true);
      setConsent(false);
      setStep(1);
    } catch (e) {
      setError((e as Error).message || "Usa un CSV UTF-8.");
    } finally {
      if (csvInput.current) csvInput.current.value = "";
    }
  };
  const upload = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      if (text.length > 1024)
        throw Error(
          "Acorta el mensaje a 1024 caracteres antes de adjuntar una imagen.",
        );
      const blob = await prepareProductImage(file),
        form = new FormData();
      form.append("image", blob, "campaign.webp");
      const r = await fetch("/api/whatsapp/admin/campaigns/image", {
        method: "POST",
        body: form,
      });
      const b = await r.json();
      if (!r.ok) throw Error(b.error || "No se pudo subir la imagen.");
      setImageId(b.imageId);
      setDirty(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (imageInput.current) imageInput.current.value = "";
    }
  };
  const draft = detail?.campaign.status === "draft",
    stale = !!detail && draft && baseRevision !== detail.campaign.revision;
  const limit = imageId ? 1024 : 4000,
    canSave =
      !!name.trim() &&
      text.length <= limit &&
      !stale &&
      (!raw.trim() ||
        (!!preview &&
          !preview.overLimit &&
          !preview.rejected.length &&
          consent &&
          !!source.trim()));
  const recipients = detail?.recipients || [],
    eligible = recipients.filter(
      (r) => r.status !== "excluded" && r.status !== "cancelled",
    ).length;
  if (auth === null)
    return (
      <main className="p-6 text-gray-400" role="status">
        Verificando sesión…
      </main>
    );
  if (!auth)
    return (
      <main className="mx-auto max-w-md p-6 text-white">
        <p>Inicia sesión para gestionar campañas.</p>
        <Link href="/admin" className={button + " mt-4"}>
          Abrir panel
        </Link>
      </main>
    );
  return (
    <main className="mx-auto min-h-[100dvh] max-w-7xl px-3 py-4 text-white sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/admin/whatsapp" className={button}>
          <ArrowLeft size={17} />
          WhatsApp
        </Link>
        <h1 className="flex items-center gap-2 text-lg font-bold">
          <Megaphone size={20} className="text-[#D4AF37]" />
          Campañas
        </h1>
        <button
          className={button + " text-[#E5C158]"}
          disabled={busy}
          onClick={() => void run("create")}
        >
          <Plus size={17} />
          Nueva campaña
        </button>
      </header>
      <p className="mb-4 text-xs leading-relaxed text-gray-400">
        Hasta 100 destinatarios autorizados. Las consultas tienen prioridad; una
        campaña puede esperar mientras se atienden clientes. El intervalo mínimo
        es de 10 segundos, sin garantía frente a restricciones de WhatsApp.
      </p>
      {(error || connectionError) && (
        <div
          role="alert"
          className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200"
        >
          {error || connectionError}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="mb-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-200"
        >
          {notice}
        </div>
      )}
      <div className="mb-4 flex flex-wrap gap-3 text-xs text-gray-400">
        <span
          className={service?.connected ? "text-emerald-300" : "text-amber-300"}
        >
          {service?.connected ? "Puente conectado" : "Sin conexión al puente"}
        </span>
        <span>
          {(service?.protocol || 0) >= 3
            ? "Imágenes y campañas disponibles"
            : "Esperando puente con protocolo 3"}
        </span>
        {!service?.enabled && <span>Campañas desactivadas</span>}
      </div>
      {!id ? (
        <section
          className="overflow-hidden rounded-2xl border border-white/10 bg-[#0F121C]"
          aria-label="Lista de campañas"
        >
          <div className="divide-y divide-white/5">
            {rows.map((c) => (
              <button
                key={c._id}
                onClick={() => choose(c._id)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-white/5 focus-visible:outline focus-visible:outline-[#D4AF37]"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-bold">
                    {c.name}
                  </span>
                  <span className="mt-1 block text-xs text-gray-500">
                    {new Date(c.createdAt).toLocaleString("es-CU", {
                      timeZone: "America/Havana",
                    })}
                    {c.imageId ? " · Con imagen" : ""}
                  </span>
                </span>
                <span className="shrink-0 rounded-lg border border-[#D4AF37]/20 bg-[#D4AF37]/10 px-2 py-1 text-xs text-[#E5C158]">
                  {statuses[c.status] || c.status} · {c.progress?.done || 0}/
                  {c.progress?.total || 0}
                </span>
              </button>
            ))}
            {!rows.length && (
              <p className="p-6 text-center text-sm text-gray-500">
                Crea un borrador para preparar tu primera campaña.
              </p>
            )}
          </div>
          <footer className="flex items-center justify-between gap-2 border-t border-white/10 p-3 text-xs text-gray-400">
            <button
              className={button}
              disabled={page === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Anterior
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(total / 25))}
            </span>
            <button
              className={button}
              disabled={page * 25 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Siguiente
            </button>
          </footer>
        </section>
      ) : (
        <>
          <button className={button + " mb-3"} onClick={() => choose("")}>
            <ArrowLeft size={16} />
            Todas las campañas
          </button>
          {!detail ? (
            <p role="status" className="p-4 text-sm text-gray-500">
              Cargando campaña…
            </p>
          ) : (
            <section className="min-w-0 space-y-4 rounded-2xl border border-white/10 bg-[#0F121C] p-3 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 truncate font-bold">
                  {detail.campaign.name}
                </h2>
                <span className="text-xs font-semibold text-[#E5C158]">
                  {statuses[detail.campaign.status]}
                </span>
              </div>
              <nav
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                aria-label="Pasos de la campaña"
              >
                {["Contenido", "Destinatarios", "Revisar", "Resultado"].map(
                  (label, i) => (
                    <button
                      key={label}
                      aria-current={step === i ? "step" : undefined}
                      className={
                        button +
                        (step === i
                          ? " border-[#D4AF37]/40 bg-[#D4AF37]/15 text-[#E5C158]"
                          : " text-gray-400")
                      }
                      onClick={() => setStep(i)}
                    >
                      {i + 1}. {label}
                    </button>
                  ),
                )}
              </nav>
              {stale && (
                <p className="text-sm text-amber-300">
                  El borrador cambió en otra sesión.{" "}
                  <button
                    className="underline"
                    onClick={() => void loadDetail(id, true)}
                  >
                    Recargar antes de guardar
                  </button>
                </p>
              )}
              {detail.campaign.error && (
                <p
                  role="alert"
                  className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200"
                >
                  {detail.campaign.error}
                </p>
              )}
              {step === 0 && (
                <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.8fr)]">
                  <div className="space-y-3">
                    <label className="block space-y-1 text-xs text-gray-400">
                      Nombre de la campaña
                      <input
                        className={input}
                        maxLength={100}
                        disabled={!draft}
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </label>
                    <label className="block space-y-1 text-xs text-gray-400">
                      Mensaje editable
                      <textarea
                        rows={7}
                        className={input + " resize-y"}
                        disabled={!draft}
                        value={text}
                        maxLength={limit}
                        onChange={(e) => {
                          setText(e.target.value);
                          setDirty(true);
                        }}
                      />
                    </label>
                    <p className="text-right text-xs text-gray-500">
                      {text.length}/{limit}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={imageInput}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        onChange={(e) => void upload(e.target.files?.[0])}
                      />
                      <button
                        className={button}
                        disabled={!draft || busy || !service?.mediaEnabled}
                        onClick={() => imageInput.current?.click()}
                      >
                        <ImagePlus size={16} />
                        {imageId ? "Cambiar imagen" : "Adjuntar imagen"}
                      </button>
                      {imageId && draft && (
                        <button
                          className={button}
                          onClick={() => {
                            setImageId(undefined);
                            setDirty(true);
                          }}
                        >
                          <X size={16} />
                          Quitar imagen
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="self-start rounded-2xl border border-[#D4AF37]/20 bg-[#D4AF37]/5 p-3">
                    <p className="mb-2 text-xs font-semibold text-[#E5C158]">
                      Vista previa del mensaje
                    </p>
                    {imageId && (
                      <img
                        src={`/api/product-images/${imageId}/image`}
                        alt="Imagen de la campaña"
                        className="mb-3 aspect-[4/3] max-h-64 w-full rounded-xl bg-black/20 object-contain"
                      />
                    )}
                    <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
                      <WhatsAppText
                        text={
                          text || "Escribe tu mensaje para previsualizarlo."
                        }
                      />
                    </p>
                  </div>
                </div>
              )}
              {step === 1 && (
                <div className="space-y-3">
                  {draft && (
                    <>
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="text-xs text-gray-400">
                          País para números locales de 8 dígitos
                          <input
                            aria-label="Código de país local"
                            className={input + " mt-1 max-w-28"}
                            value={country}
                            maxLength={3}
                            onChange={(e) => {
                              setCountry(e.target.value.replace(/\D/g, ""));
                              setPreview(null);
                              setDirty(true);
                            }}
                          />
                        </label>
                        <input
                          ref={csvInput}
                          className="hidden"
                          type="file"
                          accept=".csv,text/csv"
                          onChange={(e) => void csv(e.target.files?.[0])}
                        />
                        <button
                          className={button}
                          disabled={busy}
                          onClick={() => csvInput.current?.click()}
                        >
                          <Upload size={16} />
                          Cargar CSV UTF-8
                        </button>
                      </div>
                      <label className="block space-y-1 text-xs text-gray-400">
                        Lista de números o CSV con columnas telefono,nombre
                        <textarea
                          rows={5}
                          className={input}
                          value={raw}
                          maxLength={1048576}
                          placeholder={"+5351234567\n+5215512345678"}
                          onChange={(e) => {
                            setRaw(e.target.value);
                            setPreview(null);
                            setConsent(false);
                            setDirty(true);
                          }}
                        />
                      </label>
                      <button
                        className={button}
                        disabled={busy || !raw.trim()}
                        onClick={() => void previewContacts()}
                      >
                        Revisar números
                      </button>
                      <p className="text-xs text-gray-500">
                        Máximo 1 MB, 1000 filas para revisar y 100 contactos
                        únicos para guardar. El formato válido no comprueba que
                        el número tenga WhatsApp.
                      </p>
                      {preview && (
                        <div className="rounded-xl border border-white/10 p-3 text-sm">
                          <p>
                            {preview.contacts.length} únicos ·{" "}
                            {preview.duplicates.length} duplicados ·{" "}
                            {preview.rejected.length} inválidos
                          </p>
                          {preview.overLimit && (
                            <p className="mt-2 text-red-300">
                              Hay más de 100 destinatarios. Corrige la lista; no
                              se recortará.
                            </p>
                          )}
                          <div className="mt-2 max-h-64 overflow-auto text-xs">
                            <ul className="space-y-1">
                              {preview.contacts.map((c) => (
                                <li key={c.phone}>
                                  +{c.phone} {c.name && " · " + c.name}
                                  {c.reason && (
                                    <span className="text-amber-300">
                                      {" "}
                                      · Excluido: {c.reason}
                                    </span>
                                  )}
                                </li>
                              ))}
                              {preview.rejected.map((r, i) => (
                                <li key={"error" + i} className="text-red-300">
                                  Fila {r.row}: {r.value} · {r.reason}
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}
                      <label className="block space-y-1 text-xs text-gray-400">
                        Referencia de autorización de los contactos
                        <input
                          className={input}
                          maxLength={300}
                          value={source}
                          placeholder="Ej.: clientes que aceptaron novedades en el taller"
                          onChange={(e) => {
                            setSource(e.target.value);
                            setDirty(true);
                          }}
                        />
                      </label>
                      <label className="flex items-start gap-2 text-sm text-gray-300">
                        <input
                          className="mt-1"
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                        />
                        Confirmo que estos contactos aceptaron recibir novedades
                        de El Arca. Las bajas anteriores se respetan.
                      </label>
                    </>
                  )}
                  {!raw && (
                    <p className="text-sm text-gray-400">
                      {recipients.length} destinatarios guardados · {eligible}{" "}
                      no excluidos. Las exclusiones se vuelven a comprobar antes
                      del envío.
                    </p>
                  )}
                </div>
              )}
              {step === 2 && (
                <div className="space-y-3">
                  <p className="text-sm text-gray-300">
                    {recipients.length} destinatarios guardados · {eligible} no
                    excluidos. Una campaña activa; las respuestas a clientes se
                    atienden primero.
                  </p>
                  <p className="text-xs text-gray-500">
                    El envío utiliza el contenido guardado. Al iniciar se
                    congela la campaña; para cambiarla, crea una copia.
                  </p>
                  <div className="rounded-xl border border-white/10 p-3">
                    {detail.campaign.imageId && (
                      <img
                        src={`/api/product-images/${detail.campaign.imageId}/thumb`}
                        alt="Imagen guardada"
                        className="mb-2 h-24 w-32 rounded-lg bg-black/20 object-contain"
                      />
                    )}
                    <p className="whitespace-pre-wrap break-words text-sm">
                      <WhatsAppText text={detail.campaign.text} />
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={button}
                      disabled={
                        busy ||
                        dirty ||
                        stale ||
                        !service?.ownerAvailable ||
                        (service.protocol || 0) < 3
                      }
                      onClick={() => {
                        if (
                          window.confirm(
                            `Enviar esta prueba únicamente al propietario ${service?.ownerMasked}?`,
                          )
                        )
                          void run("test");
                      }}
                    >
                      <Send size={16} />
                      Enviar prueba a {service?.ownerMasked}
                    </button>
                    {draft && (
                      <button
                        className={button + " bg-[#D4AF37]/15 text-[#E5C158]"}
                        disabled={
                          busy ||
                          dirty ||
                          stale ||
                          !eligible ||
                          !text.trim() ||
                          !service?.enabled ||
                          !service.connected ||
                          service.protocol < 3
                        }
                        onClick={() => {
                          setLaunchConfirmed(false);
                          setLaunch(true);
                        }}
                      >
                        Iniciar campaña
                      </button>
                    )}
                  </div>
                  {dirty && (
                    <p className="text-xs text-amber-300">
                      Guarda el borrador antes de enviar pruebas o iniciar.
                    </p>
                  )}
                  {!!detail.tests?.length && (
                    <div
                      className="space-y-1 text-xs text-gray-400"
                      aria-live="polite"
                    >
                      {detail.tests.map((test) => (
                        <p key={test._id}>
                          Prueba al propietario ·{" "}
                          {test.kind === "image" ? "Imagen" : "Texto"} ·{" "}
                          {statuses[test.status] || test.status}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {step === 3 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2 text-xs">
                    {Object.entries(statuses)
                      .filter(([key]) =>
                        recipients.some((r) => r.status === key),
                      )
                      .map(([key, label]) => (
                        <span
                          key={key}
                          className="rounded-lg border border-white/10 px-2 py-1"
                        >
                          {label}:{" "}
                          {recipients.filter((r) => r.status === key).length}
                        </span>
                      ))}
                  </div>
                  <p className="text-xs text-gray-500">
                    La campaña espera si hay atención pendiente. Aceptado no
                    significa entregado; una entrega incierta requiere revisión,
                    sin reenvío automático.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {detail.campaign.status === "running" && (
                      <button
                        className={button}
                        disabled={busy}
                        onClick={() => void run("pause")}
                      >
                        <Pause size={16} />
                        Pausar
                      </button>
                    )}
                    {detail.campaign.status === "paused" && (
                      <button
                        className={button}
                        disabled={busy}
                        onClick={() => void run("resume")}
                      >
                        <Play size={16} />
                        Reanudar
                      </button>
                    )}
                    {["running", "paused"].includes(detail.campaign.status) && (
                      <button
                        className={button + " text-red-300"}
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Cancelar los pendientes? Los mensajes ya aceptados por WhatsApp no se pueden retirar.",
                            )
                          )
                            void run("cancel");
                        }}
                      >
                        <Ban size={16} />
                        Cancelar pendientes
                      </button>
                    )}
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => void run("clone")}
                    >
                      <Copy size={16} />
                      Duplicar como borrador
                    </button>
                  </div>
                </div>
              )}
              {(step === 1 || step === 3) && recipients.length > 0 && (
                <div className="max-h-[420px] overflow-auto rounded-xl border border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-[#171B28] text-gray-400">
                      <tr>
                        <th className="p-3">Destinatario</th>
                        <th className="p-3">Estado</th>
                        <th className="p-3">Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {recipients.map((r) => (
                        <tr key={r._id}>
                          <td className="p-3">
                            <span className="block whitespace-nowrap font-semibold">
                              +{r.phone}
                            </span>
                            <span className="text-gray-500">{r.name}</span>
                          </td>
                          <td className="whitespace-nowrap p-3">
                            {statuses[r.status] || r.status}
                          </td>
                          <td className="min-w-40 p-3 text-gray-400">
                            {r.reason}
                            {draft && r.reason === "Baja de novedades" && (
                              <button
                                className="mt-1 block text-[#E5C158] underline"
                                onClick={() => {
                                  setRestorePhone(r.phone);
                                  setRestoreSource("");
                                }}
                              >
                                Registrar nueva autorización
                              </button>
                            )}
                            {detail.campaign.status === "paused" &&
                              ["failed", "uncertain"].includes(r.status) && (
                                <button
                                  className="mt-1 block text-[#E5C158] underline"
                                  disabled={busy}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        "Confirmas que revisaste este caso y deseas omitirlo sin reenviar?",
                                      )
                                    )
                                      void run("skip_failed", {
                                        phone: r.phone,
                                        confirm: true,
                                      });
                                  }}
                                >
                                  Omitir tras revisión
                                </button>
                              )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {restorePhone && (
                <div className="space-y-2 rounded-xl border border-amber-500/30 p-3">
                  <p className="text-sm">
                    Nueva autorización explícita de +{restorePhone}
                  </p>
                  <input
                    aria-label="Referencia de nueva autorización"
                    className={input}
                    value={restoreSource}
                    maxLength={300}
                    onChange={(e) => setRestoreSource(e.target.value)}
                    placeholder="Fecha y referencia de la nueva autorización"
                  />
                  <div className="flex gap-2">
                    <button
                      className={button}
                      disabled={busy || !restoreSource.trim()}
                      onClick={async () => {
                        await run("restore_consent", {
                          phone: restorePhone,
                          source: restoreSource,
                          confirm: true,
                        });
                        setRestorePhone("");
                      }}
                    >
                      Registrar autorización
                    </button>
                    <button
                      className={button}
                      onClick={() => setRestorePhone("")}
                    >
                      Cerrar
                    </button>
                  </div>
                  <p className="text-xs text-gray-500">
                    Se comprobará de nuevo al iniciar; no se envía nada
                    automáticamente.
                  </p>
                </div>
              )}
              <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                <button
                  className={button}
                  disabled={step === 0}
                  onClick={() => setStep((s) => s - 1)}
                >
                  Anterior
                </button>
                <div className="flex flex-wrap gap-2">
                  {draft && (
                    <button
                      className={button + " text-[#E5C158]"}
                      disabled={busy || !canSave}
                      onClick={() => void save()}
                    >
                      <Save size={16} />
                      {busy ? "Guardando…" : "Guardar borrador"}
                    </button>
                  )}
                  <button
                    className={button}
                    disabled={step === 3}
                    onClick={() => setStep((s) => s + 1)}
                  >
                    Siguiente
                  </button>
                </div>
              </footer>
            </section>
          )}
        </>
      )}
      {launch && detail && (
        <div
          ref={modal}
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar envío de campaña"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3"
        >
          <section className="w-full max-w-md space-y-4 rounded-2xl border border-[#D4AF37]/30 bg-[#10131E] p-4">
            <h2 className="font-bold">Confirmar campaña</h2>
            <p className="text-sm text-gray-300">
              Enviar «{detail.campaign.name}» a hasta {eligible} destinatarios
              no excluidos, con el contenido guardado
              {detail.campaign.imageId ? " y su imagen" : ""}. Las exclusiones
              se revisarán otra vez antes de transmitir.
            </p>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={launchConfirmed}
                onChange={(e) => setLaunchConfirmed(e.target.checked)}
              />
              Revisé contenido y destinatarios y confirmo este envío.
            </label>
            <div className="flex justify-end gap-2">
              <button className={button} onClick={() => setLaunch(false)}>
                Volver
              </button>
              <button
                className={button + " bg-[#D4AF37] text-black"}
                disabled={!launchConfirmed || busy}
                onClick={async () => {
                  await run("start", { confirm: true });
                  setLaunch(false);
                  setStep(3);
                }}
              >
                <CheckCircle2 size={17} />
                Confirmar e iniciar
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
