import { requireAdmin } from "@/lib/security/admin";
import { processWhatsAppAiMessage } from "@/lib/whatsapp/service";
import { validateAudio } from "@/lib/whatsapp/audio";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function POST(req: Request) {
  const denied = await requireAdmin(req);
  if (denied) return denied;
  try {
    const b = await req.json();
    if (
      !b ||
      typeof b !== "object" ||
      Array.isArray(b) ||
      typeof b.prompt !== "string" ||
      b.prompt.length > 20000 ||
      (b.conversationId !== undefined &&
        (typeof b.conversationId !== "string" ||
          b.conversationId.length > 80)) ||
      (b.requestId !== undefined &&
        (typeof b.requestId !== "string" ||
          !/^[a-z0-9:_-]{8,100}$/i.test(b.requestId)))
    )
      return Response.json(
        { success: false, error: "Mensaje inválido" },
        { status: 400 },
      );
    let audio;
    try {
      audio = validateAudio(b.audio);
    } catch {
      return Response.json(
        {
          success: false,
          error: "Audio inválido: máximo 2 MB y tres minutos.",
        },
        { status: 400 },
      );
    }
    const answer = await processWhatsAppAiMessage(b.prompt, "web-admin", {
      webAdmin: true,
      conversationId:
        typeof b.conversationId === "string" ? b.conversationId : "default",
      requestId: typeof b.requestId === "string" ? b.requestId : undefined,
      audio,
    });
    return Response.json({
      success: true,
      answer,
      source: "gemini",
      hasActions: answer.includes("CONFIRMAR "),
    });
  } catch (error) {
    if (error instanceof SyntaxError)
      return Response.json(
        { success: false, error: "JSON inválido" },
        { status: 400 },
      );
    return Response.json(
      {
        success: false,
        error:
          "No se pudo procesar la consulta. No repitas operaciones sin revisar su estado.",
      },
      { status: 503 },
    );
  }
}
