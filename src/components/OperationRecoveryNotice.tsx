"use client";
import { useEffect, useState } from "react";
import {
  checkOperation,
  OPERATION_EVENT,
  operationRunning,
  pendingOperation,
  requestOperation,
  type OperationKind,
  type PendingOperation,
} from "@/lib/pendingOperation";

export default function OperationRecoveryNotice({
  kind,
  onRecovered,
}: {
  kind: OperationKind;
  onRecovered: (data: any) => void;
}) {
  const [operation, setOperation] = useState<PendingOperation | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [storageError, setStorageError] = useState("");
  useEffect(() => {
    const refresh = () => {
      setMessage("");
      try {
        setOperation(operationRunning(kind) ? null : pendingOperation(kind));
        setStorageError("");
      } catch (error) {
        setOperation(null);
        setStorageError(
          error instanceof Error
            ? error.message
            : "No se pudo leer la operación pendiente.",
        );
      }
    };
    refresh();
    window.addEventListener(OPERATION_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(OPERATION_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [kind]);
  async function resolve(retry = false) {
    if (!operation || busy) return;
    setBusy(true);
    setMessage("");
    try {
      // Always check first: a reload may have lost the successful response.
      const result = await checkOperation(operation);
      if (result.found) {
        onRecovered(result);
        setMessage("Operación registrada y recuperada. No se repitió.");
        return;
      }
      if (!retry) {
        setMessage(
          "Todavía no aparece confirmada. Puedes reintentar exactamente la misma operación con su identificador original.",
        );
        return;
      }
      const response = await requestOperation(kind, operation.payload);
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.error || "No se pudo confirmar la operación.");
      onRecovered(data);
      setMessage("Operación confirmada con su identificador original.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Resultado pendiente de confirmar.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (!operation && !message && !storageError) return null;
  return (
    <section
      aria-label="Recuperación de operación"
      aria-busy={busy}
      className="mx-auto my-3 w-[calc(100%-2rem)] max-w-7xl rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100"
    >
      {storageError && <p role="alert">{storageError}</p>}
      {operation && (
        <>
          <p className="font-semibold">Resultado pendiente de confirmar</p>
          <p className="mt-1">
            Conservamos la operación del{" "}
            {new Date(operation.createdAt).toLocaleString("es-CU")}. Comprueba
            su resultado antes de registrar otra.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolve()}
              className="min-h-11 rounded-lg border border-amber-200/30 px-3 disabled:opacity-50"
            >
              Comprobar resultado
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void resolve(true)}
              className="min-h-11 rounded-lg border border-amber-200/30 px-3 disabled:opacity-50"
            >
              Reintentar la misma operación
            </button>
          </div>
        </>
      )}
      {message && (
        <p role="status" className="mt-2">
          {message}
        </p>
      )}
    </section>
  );
}
