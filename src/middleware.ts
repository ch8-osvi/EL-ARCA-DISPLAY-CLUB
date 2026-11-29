import { NextResponse, type NextRequest } from "next/server";
import {
  validSession,
  sameOrigin,
  SESSION_COOKIE,
} from "@/lib/security/session";
async function handleRequest(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const publicGet =
    request.method === "GET" &&
    (/^\/api\/product-images\/[a-f0-9-]{36}\/(thumb|image)$/.test(path) ||
      [
        "/api/products",
        "/api/exchange-rate",
        "/api/eltoque",
        "/api/whatsapp/contact",
      ].includes(path)) &&
    !request.nextUrl.searchParams.has("all");
  const protectedApi =
    path.startsWith("/api/") &&
    !publicGet &&
    !path.startsWith("/api/auth/") &&
    ![
      "/api/whatsapp/webhook",
      "/api/whatsapp/bridge",
      "/api/whatsapp/bridge/media",
      "/api/analytics",
    ].includes(path);
  const protectedUi =
    path.startsWith("/admin/") &&
    path !== "/admin/" &&
    path !== "/admin/acceso";
  if (protectedApi || protectedUi) {
    if (!(await validSession(request.cookies.get(SESSION_COOKIE)?.value)))
      return protectedApi
        ? NextResponse.json(
            { success: false, error: "Acceso denegado: API protegida" },
            { status: 401 },
          )
        : (() => {
            const login = request.nextUrl.clone();
            login.pathname = "/admin/acceso";
            // Preserve the requested URL: a successful login reloads that page.
            return NextResponse.rewrite(login);
          })();
    if (
      protectedApi &&
      !["GET", "HEAD"].includes(request.method) &&
      !sameOrigin(request)
    )
      return NextResponse.json(
        { error: "Origen no permitido" },
        { status: 403 },
      );
  }
  return NextResponse.next();
}
export async function middleware(request: NextRequest) {
  const response = await handleRequest(request);
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
  );
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  if (
    request.nextUrl.pathname.startsWith("/admin") ||
    request.nextUrl.pathname.startsWith("/api/")
  ) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets|favicon|logo).*)",
  ],
};
