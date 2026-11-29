import { timingSafeEqual } from "node:crypto";
import {
  createSession,
  sameOrigin,
  SESSION_COOKIE,
} from "@/lib/security/session";
import { allowRequest } from "@/lib/security/limits";
import {
  registerSession,
  revokeSession,
  requireAdmin,
} from "@/lib/security/admin";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  return Response.json(
    { authenticated: !(await requireAdmin(req)) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
export async function POST(req: Request) {
  if (!sameOrigin(req))
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  try {
    if (
      !(await allowRequest(
        "login:" +
          (req.headers.get("x-forwarded-for")?.split(",")[0] || "local"),
        8,
        900,
      ))
    )
      return Response.json(
        { error: "Demasiados intentos. Espera 15 minutos." },
        {
          status: 429,
          headers: { "Retry-After": "900", "Cache-Control": "no-store" },
        },
      );
  } catch {
    return Response.json(
      { error: "Acceso temporalmente no disponible. Inténtalo de nuevo." },
      { status: 503 },
    );
  }
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  }
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    typeof body.password !== "string" ||
    body.password.length > 1024
  )
    return Response.json({ error: "Solicitud inválida" }, { status: 400 });
  try {
    const expected = process.env.ADMIN_PASSWORD;
    if (!expected || expected.length < 8)
      return Response.json(
        { error: "Acceso administrativo pendiente de configurar" },
        { status: 503 },
      );
    const a = Buffer.from(
        typeof body.password === "string" ? body.password : "",
      ),
      b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      return Response.json({ error: "Contraseña incorrecta" }, { status: 401 });
    const token = await createSession();
    await registerSession(token);
    return Response.json(
      { authenticated: true },
      {
        headers: {
          "Set-Cookie":
            SESSION_COOKIE +
            "=" +
            token +
            "; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800" +
            (new URL(req.url).protocol === "https:" ? "; Secure" : ""),
          "Cache-Control": "no-store",
        },
      },
    );
  } catch {
    return Response.json(
      { error: "No se pudo iniciar sesión. Inténtalo de nuevo." },
      { status: 503 },
    );
  }
}
export async function DELETE(req: Request) {
  if (!sameOrigin(req))
    return Response.json({ error: "Origen no permitido" }, { status: 403 });
  try {
    await revokeSession(req);
  } catch {
    return Response.json(
      { error: "No se pudo cerrar la sesión. Inténtalo de nuevo." },
      { status: 503 },
    );
  }
  return Response.json(
    { authenticated: false },
    {
      headers: {
        "Set-Cookie":
          SESSION_COOKIE +
          "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" +
          (new URL(req.url).protocol === "https:" ? "; Secure" : ""),
      },
    },
  );
}
