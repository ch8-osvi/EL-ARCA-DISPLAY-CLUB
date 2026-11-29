"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

export type Notice = { text: string; error: boolean };

export function useAdminNotice() {
  const [notice, setNotice] = useState<Notice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function dismiss() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setNotice(null);
  }
  function show(text: string, error = false) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setNotice({ text, error });
    if (!error) timer.current = setTimeout(() => setNotice(null), 4500);
  }
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return { notice, show, dismiss };
}

export default function AdminNotice({
  notice,
  onDismiss,
}: {
  notice: Notice | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;
  const Icon = notice.error ? AlertCircle : CheckCircle2;
  return (
    <div
      role={notice.error ? "alert" : "status"}
      className="fixed bottom-4 left-4 right-4 z-50 mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-white/20 bg-[#10131E] p-4 text-sm text-white shadow-2xl"
    >
      <Icon
        aria-hidden="true"
        className={`h-5 w-5 shrink-0 ${notice.error ? "text-rose-300" : "text-emerald-300"}`}
      />
      <p className="min-w-0 flex-1 break-words">{notice.text}</p>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={onDismiss}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/15 text-gray-300 hover:text-white"
      >
        <X aria-hidden="true" className="h-5 w-5" />
      </button>
    </div>
  );
}
