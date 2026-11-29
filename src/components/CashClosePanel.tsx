"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ClipboardList, RefreshCw } from "lucide-react";
export default function CashClosePanel() {
  const [open, setOpen] = useState(false),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(false),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void fetch("/api/sales/close", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "No se pudo consultar el cierre.");
        if (!controller.signal.aborted) setText(data.text);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [open, revision]);
  return (
    <section className="min-w-0 rounded-2xl border border-[#D4AF37]/20 bg-[#D4AF37]/[0.03]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls="cash-close-preview"
        className="flex min-h-12 w-full items-center gap-2 px-3 py-3 text-left text-xs font-semibold text-[#E5C158] sm:px-4"
      >
        <ClipboardList className="h-4 w-4 shrink-0" />
        <span className="flex-1">Cierre de caja de hoy</span>
        <ChevronDown className={`h-4 w-4 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          id="cash-close-preview"
          className="space-y-3 border-t border-white/5 p-3 sm:p-4"
        >
          <p className="text-xs leading-relaxed text-gray-400">
            Consulta el corte actual o pide al bot «Cerrar caja hoy» por
            WhatsApp a cualquier hora. El resumen se envía solo cuando lo
            solicita un administrador; no hay un horario de envío automático.
          </p>
          {error && (
            <p role="alert" className="text-xs text-rose-300">
              {error}
            </p>
          )}
          <pre
            aria-busy={loading}
            className="max-h-96 overflow-y-auto whitespace-pre-wrap break-words rounded-xl bg-[#10131E] p-3 font-sans text-sm leading-relaxed text-gray-200"
          >
            {loading && !text ? "Preparando resumen…" : text}
          </pre>
          <button
            type="button"
            disabled={loading}
            onClick={() => setRevision((n) => n + 1)}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs text-gray-300 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Actualizar corte
          </button>
        </div>
      )}
    </section>
  );
}
