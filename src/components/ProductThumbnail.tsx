"use client";
import { useEffect, useId, useRef, useState } from "react";
import { ImageOff, X } from "lucide-react";
import { productImageUrl } from "@/lib/productImages";
import { createPortal } from "react-dom";
export default function ProductThumbnail({
  imageId,
  model,
}: {
  imageId: string;
  model: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [largeFailed, setLargeFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const title = useId();
  useEffect(() => {
    if (!open || !dialog.current) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current.showModal();
    return () => {
      document.body.style.overflow = previous;
      button.current?.focus({ preventScroll: true });
    };
  }, [open]);
  const src = productImageUrl(imageId);
  if (!src) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={`Ver foto de ${model}`}
        title="Ver foto del producto"
        disabled={failed}
        onClick={(event) => {
          event.stopPropagation();
          setLargeFailed(false);
          setOpen(true);
        }}
        className="relative ml-auto flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-white/[0.04] text-gray-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#E5C158] disabled:cursor-default"
        aria-haspopup="dialog"
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ")
            event.stopPropagation();
        }}
      >
        {(!loaded || failed) && (
          <ImageOff className="h-4 w-4" aria-hidden="true" />
        )}
        <img
          src={src}
          alt=""
          width={40}
          height={40}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`absolute inset-0 h-full w-full bg-white object-contain p-0.5 transition-opacity duration-200 motion-reduce:transition-none ${loaded && !failed ? "opacity-100" : "opacity-0"}`}
        />
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            aria-labelledby={title}
            onClose={() => setOpen(false)}
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              if (event.target === event.currentTarget) setOpen(false);
            }}
            className="fixed m-auto w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#10131E] p-0 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm"
          >
            <div className="flex items-start justify-between gap-4 border-b border-white/10 px-4 py-3">
              <h3
                id={title}
                className="min-w-0 break-words text-sm font-semibold"
              >
                {model}
              </h3>
              <button
                type="button"
                autoFocus
                aria-label="Cerrar foto"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 text-gray-300 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative flex aspect-square max-h-[70dvh] w-full items-center justify-center bg-white">
              {largeFailed ? (
                <p
                  role="status"
                  className="px-5 text-center text-sm text-gray-600"
                >
                  No se pudo cargar la foto. Cierra y vuelve a intentarlo.
                </p>
              ) : (
                <img
                  src={productImageUrl(imageId, "image")}
                  alt={`Foto de ${model}`}
                  width={1200}
                  height={1200}
                  decoding="async"
                  onError={() => setLargeFailed(true)}
                  className="absolute inset-0 h-full w-full object-contain p-3"
                />
              )}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
