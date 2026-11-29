"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Native modal semantics include keyboard focus containment and Escape handling. */
export default function AdminDialog({
  children,
  labelledBy,
  busy,
  onClose,
  notice,
  className = "",
}: {
  children: ReactNode;
  labelledBy: string;
  busy: boolean;
  onClose: () => void;
  notice?: string | null;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={labelledBy}
      aria-busy={busy}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const elements = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            "button, a[href], input, select, textarea, [tabindex]",
          ),
        ).filter(
          (element) =>
            element.tabIndex >= 0 &&
            !element.matches(":disabled") &&
            element.getClientRects().length > 0,
        );
        const first = elements[0],
          last = elements[elements.length - 1];
        if (!first) {
          event.preventDefault();
          event.currentTarget.focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto overscroll-contain scroll-py-6 rounded-3xl border p-6 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-sm sm:scroll-py-8 sm:p-8 bg-[#10131E] ${className}`}
    >
      {children}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-100 whitespace-pre-line"
        >
          {notice}
        </p>
      )}
    </dialog>
  );
}
