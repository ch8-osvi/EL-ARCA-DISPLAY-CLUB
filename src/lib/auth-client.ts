"use client";
export async function checkAdminSession() {
  try {
    const r = await fetch("/api/auth/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    return r.ok && (await r.json()).authenticated === true;
  } catch {
    return false;
  }
}
export async function loginAdminResult(
  password: string,
): Promise<{ authenticated: boolean; error?: string }> {
  try {
    const r = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await r.json();
    if (r.ok && data.authenticated === true) return { authenticated: true };
    return {
      authenticated: false,
      error:
        typeof data.error === "string"
          ? data.error
          : "No se pudo iniciar sesión. Inténtalo de nuevo.",
    };
  } catch {
    return {
      authenticated: false,
      error: "No pudimos conectar. Comprueba tu conexión e inténtalo de nuevo.",
    };
  }
}
export async function loginAdmin(password: string) {
  return (await loginAdminResult(password)).authenticated;
}
export async function logoutAdminResult(): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const response = await fetch("/api/auth/session", {
      method: "DELETE",
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (response.ok && data.authenticated === false) return { success: true };
    return {
      success: false,
      error:
        typeof data.error === "string"
          ? data.error
          : "No se pudo cerrar la sesión. Inténtalo de nuevo.",
    };
  } catch {
    return {
      success: false,
      error:
        "No pudimos confirmar el cierre de sesión. Comprueba la conexión y vuelve a intentarlo.",
    };
  }
}
