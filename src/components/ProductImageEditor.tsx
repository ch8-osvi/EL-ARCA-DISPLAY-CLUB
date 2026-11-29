"use client";
import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { productImageUrl, validProductImageId } from "@/lib/productImages";
import { prepareProductImage } from "@/lib/prepareProductImage";
export default function ProductImageEditor({
  value,
  onChange,
  disabled,
  onBusyChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string>();
  const controller = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const objectUrl = useRef<string | null>(null);
  const busyCallback = useRef(onBusyChange);
  const mounted = useRef(true);
  busyCallback.current = onBusyChange;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      busyCallback.current(false);
    };
  }, []);
  async function select(file?: File) {
    if (!file || busy || disabled) return;
    setBusy(true);
    onBusyChange(true);
    setMessage("");
    const request = new AbortController();
    controller.current = request;
    const timeout = window.setTimeout(() => request.abort(), 60000);
    try {
      const blob = await prepareProductImage(file);
      if (request.signal.aborted) return;
      const form = new FormData();
      form.append("image", blob, "product.webp");
      const response = await fetch("/api/product-images/upload", {
        method: "POST",
        body: form,
        signal: request.signal,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !validProductImageId(data?.imageId))
        throw new Error(data?.error || "No se pudo guardar la foto.");
      if (request.signal.aborted) return;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = URL.createObjectURL(blob);
      setPreview(objectUrl.current);
      onChange(data.imageId);
      setMessage("Foto lista. Guarda el producto para aplicar el cambio.");
    } catch (error) {
      if (!mounted.current) return;
      if (!request.signal.aborted)
        setMessage(
          `${error instanceof Error ? error.message : "No se pudo subir la foto."} La foto anterior se conserva.`,
        );
      else
        setMessage(
          "La subida no terminó. Vuelve a seleccionar la foto; la anterior se conserva.",
        );
    } finally {
      window.clearTimeout(timeout);
      if (mounted.current) {
        setBusy(false);
        onBusyChange(false);
      }
      if (input.current) input.current.value = "";
    }
  }
  const src = preview || productImageUrl(value);
  return (
    <div
      className="rounded-2xl border border-white/10 bg-[#10131E]/60 p-3"
      aria-busy={busy}
    >
      <div className="flex items-center gap-3">
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] text-gray-500">
          {src ? (
            <img
              src={src}
              alt="Foto del producto"
              width={64}
              height={64}
              className="h-full w-full bg-white object-contain p-1"
            />
          ) : (
            <ImagePlus className="h-6 w-6" aria-hidden="true" />
          )}
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center bg-[#10131E]/85">
              <Loader2
                className="h-5 w-5 animate-spin motion-reduce:animate-none text-[#E5C158]"
                aria-label="Subiendo foto"
              />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-gray-200">
            Foto del producto{" "}
            <span className="font-normal text-gray-500">(opcional)</span>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => input.current?.click()}
              className="min-h-9 rounded-lg border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 text-xs font-semibold text-[#E5C158] disabled:opacity-50"
            >
              {busy ? "Subiendo…" : value ? "Cambiar foto" : "Añadir foto"}
            </button>
            {value && (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => {
                  onChange(null);
                  setPreview(undefined);
                  setMessage("Guarda el producto para quitar la foto.");
                  if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
                  objectUrl.current = null;
                }}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs text-rose-300 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Quitar
              </button>
            )}
          </div>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="sr-only"
        tabIndex={-1}
        aria-label="Seleccionar foto del producto"
        disabled={disabled || busy}
        onChange={(event) => void select(event.target.files?.[0])}
      />
      <p
        role="status"
        aria-live="polite"
        className="mt-2 min-h-8 text-[11px] leading-4 text-gray-400"
      >
        {message ||
          "Miniatura discreta junto al icono. JPG, PNG, WebP o AVIF; se optimiza al subir."}
      </p>
    </div>
  );
}
