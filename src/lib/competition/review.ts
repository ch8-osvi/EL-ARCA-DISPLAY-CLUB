import type { DraftRow } from "./publications";

type ReviewPart = {
  id: string;
  title: string;
  checked: boolean;
  state: "pending" | "ready" | "failed";
};

export function publicationReview<TPart extends ReviewPart>(
  publication: { parts: TPart[]; rows: DraftRow[]; complete: boolean },
  preview: {
    issues: Record<string, string[]>;
    changes: { event: string }[];
    protectAbsences: boolean;
  },
) {
  const pendingRows = publication.rows.filter((row) => preview.issues[row.id]);
  const pendingParts = publication.parts.filter(
    (part) => part.state !== "ready" || !part.checked,
  );
  const reasons: string[] = [];
  if (!publication.parts.length)
    reasons.push("Agrega el mensaje o las capturas.");
  if (pendingRows.length)
    reasons.push(
      `${pendingRows.length} ${pendingRows.length === 1 ? "fila necesita" : "filas necesitan"} revisión. Abre cada pendiente, comprueba sus datos y guarda la fila, o indica por qué debe omitirse.`,
    );
  if (pendingParts.length)
    reasons.push(
      `Falta comprobar los renglones de ${pendingParts.length} ${pendingParts.length === 1 ? "parte" : "partes"}.`,
    );
  if (!preview.changes.some((change) => change.event !== "unlisted"))
    reasons.push("Todavía no hay ofertas listas para guardar.");
  if (publication.complete && preview.protectAbsences)
    reasons.push(
      "Identifica las filas omitidas o elige publicación parcial antes de aplicar ausencias.",
    );
  return { pendingRows, pendingParts, reasons, blocked: reasons.length > 0 };
}
