export type OperationKind = "product-add" | "stock" | "sale" | "refund";
export type PendingOperation = {
  id: string;
  kind: OperationKind;
  payload: Record<string, unknown>;
  createdAt: string;
};
const prefix = "el_arca_pending_operation_v1:";
export const OPERATION_EVENT = "el-arca-operation-change";
const running = new Set<OperationKind>();
const endpoints: Record<OperationKind, string> = {
  "product-add": "/api/products",
  stock: "/api/stock",
  sale: "/api/sales",
  refund: "/api/sales",
};
const actions: Record<OperationKind, string> = {
  "product-add": "add",
  stock: "add",
  sale: "create",
  refund: "refund",
};
function intent(value: unknown): string {
  const canonical = (item: unknown): unknown =>
    Array.isArray(item)
      ? item.map(canonical)
      : item && typeof item === "object"
        ? Object.fromEntries(
            Object.entries(item)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, entry]) => [key, canonical(entry)]),
          )
        : item;
  return JSON.stringify(canonical(value));
}

export function pendingOperation(kind: OperationKind): PendingOperation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(prefix + kind);
    if (!raw) return null;
    const row = JSON.parse(raw);
    if (
      row?.kind !== kind ||
      typeof row.id !== "string" ||
      !/^[a-z0-9:_-]{8,100}$/i.test(row.id) ||
      !row.payload ||
      typeof row.payload !== "object" ||
      Array.isArray(row.payload) ||
      row.payload.action !== actions[kind] ||
      typeof row.createdAt !== "string" ||
      !Number.isFinite(Date.parse(row.createdAt))
    )
      throw Error();
    return row;
  } catch {
    throw new Error(
      "El comprobante local de la operación no se puede leer. Comprueba el historial antes de continuar.",
    );
  }
}
function notify() {
  window.dispatchEvent(new Event(OPERATION_EVENT));
}
export function operationRunning(kind: OperationKind) {
  return running.has(kind);
}
export function clearPendingOperation(kind: OperationKind, id: string) {
  if (pendingOperation(kind)?.id === id) localStorage.removeItem(prefix + kind);
  notify();
}

/** Persist BEFORE sending. A changed form cannot turn an uncertain write into a second operation. */
export async function requestOperation(
  kind: OperationKind,
  payload: Record<string, unknown>,
): Promise<Response> {
  if (running.has(kind))
    throw new Error("Hay una operación en curso. Espera su resultado.");
  if (payload.action !== actions[kind])
    throw new Error("El tipo de operación no corresponde al formulario.");
  const previous = pendingOperation(kind);
  if (previous && intent(previous.payload) !== intent(payload))
    throw new Error(
      "Hay una operación pendiente de confirmar. Comprueba su resultado antes de cambiar los datos.",
    );
  const operation = previous || {
    id: crypto.randomUUID(),
    kind,
    payload,
    createdAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(prefix + kind, JSON.stringify(operation));
  } catch {
    throw new Error(
      "No se pudo conservar el identificador de operación en este navegador. Libera espacio e inténtalo de nuevo.",
    );
  }
  running.add(kind);
  notify();
  try {
    const response = await fetch(endpoints[kind], {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...operation.payload, requestId: operation.id }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await response.clone().json();
    if (
      (response.ok && data.success === true) ||
      ([400, 404, 409, 413, 422].includes(response.status) &&
        data.outcome !== "unknown")
    )
      clearPendingOperation(kind, operation.id);
    return response;
  } finally {
    running.delete(kind);
    notify();
  }
}

export async function checkOperation(operation: PendingOperation) {
  const params = new URLSearchParams({
    kind: operation.kind,
    requestId: operation.id,
  });
  const response = await fetch("/api/operations?" + params, {
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  const data = await response.json();
  if (!response.ok || !data.success)
    throw new Error(data.error || "No se pudo comprobar la operación.");
  if (data.found) clearPendingOperation(operation.kind, operation.id);
  return data;
}
