import sharp from "sharp";
import connect from "@/lib/mongoose";
import { requireAdmin } from "@/lib/security/admin";
import { allowRequest } from "@/lib/security/limits";
import {
  browse,
  CompetitionError,
  detail,
  id,
  mutate,
  uploadCapture,
  value,
} from "@/lib/competition/service";
import { Captures, Publications } from "@/lib/competition/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
};

function failure(error: unknown) {
  if (error instanceof CompetitionError)
    return Response.json(
      { error: error.message },
      { status: error.status, headers: privateHeaders },
    );
  if (error instanceof SyntaxError)
    return Response.json(
      { error: "La solicitud contiene datos inválidos." },
      { status: 400, headers: privateHeaders },
    );
  console.error("[Seguimiento]", {
    error: error instanceof Error ? error.name : "Unknown",
  });
  return Response.json(
    { error: "No se pudo completar la operación. Vuelve a intentarlo." },
    { status: 503, headers: privateHeaders },
  );
}

export async function GET(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    await connect();
    const params = new URL(req.url).searchParams;
    const publication = params.get("publication");
    const capture = params.get("capture");
    if (capture && publication) {
      const record = await Publications.findOne({
        _id: id(publication),
        stage: { $ne: "discarded" },
        "parts.id": id(capture),
      })
        .select("rows")
        .lean();
      if (!record)
        throw new CompetitionError("Esta captura ya no está disponible.", 404);
      const image = await Captures.findOne({
        _id: capture,
        publicationId: publication,
        expiresAt: { $gt: new Date() },
      });
      if (!image)
        throw new CompetitionError(
          "La captura caducó. El fragmento permanece en el historial.",
          410,
        );
      const rowId = params.get("row");
      const region = rowId
        ? record.rows.find(
            (row) => row.id === id(rowId) && row.partId === capture,
          )?.region
        : undefined;
      const bytes = region
        ? await sharp(image.image).extract(region).png().toBuffer()
        : image.image;
      return new Response(new Uint8Array(bytes), {
        headers: {
          ...privateHeaders,
          "Content-Type": region ? "image/png" : image.mime,
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    const result = publication
      ? await detail(id(publication))
      : await browse(params);
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    await connect();
    const type = req.headers.get("content-type") || "";
    const length = Number(req.headers.get("content-length"));
    let result;
    if (type.startsWith("multipart/form-data")) {
      if (length > 4_100_000)
        throw new CompetitionError("Usa una captura de hasta 4 MB.", 413);
      const data = await req.formData();
      const file = data.get("capture");
      if (!(file instanceof File) || !file.size || file.size > 4_000_000)
        throw new CompetitionError("Usa una captura de hasta 4 MB.", 413);
      result = await uploadCapture(
        id(data.get("draftId")),
        id(data.get("partId")),
        value(file.name.slice(0, 120), 120),
        Buffer.from(await file.arrayBuffer()),
        data.get("context"),
      );
    } else {
      if (!type.startsWith("application/json"))
        throw new CompetitionError("Envía una solicitud JSON válida.", 415);
      if (length > 600_000)
        throw new CompetitionError(
          "Divide el mensaje en partes más pequeñas.",
          413,
        );
      const input = await req.json();
      if (!input || typeof input !== "object" || Array.isArray(input))
        throw new CompetitionError("La solicitud contiene datos inválidos.");
      if (
        (input.action === "processPart" || input.action === "rereadPart") &&
        !(await allowRequest("competition-recognition", 50, 300))
      )
        throw new CompetitionError(
          "Hay varias lecturas recientes. Reintenta en unos minutos.",
          429,
        );
      result = await mutate(input);
    }
    return Response.json(result, { headers: privateHeaders });
  } catch (error) {
    return failure(error);
  }
}
