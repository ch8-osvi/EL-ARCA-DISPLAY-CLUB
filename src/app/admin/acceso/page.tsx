"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { loginAdminResult } from "@/lib/auth-client";

export default function AdminAccessPage() {
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    const result = await loginAdminResult(password);
    if (result.authenticated) {
      if (window.location.pathname.replace(/\/$/, "") === "/admin/acceso")
        window.location.replace("/admin");
      else window.location.reload();
      return;
    }
    setError(result.error || "No se pudo iniciar sesión. Inténtalo de nuevo.");
    setPending(false);
  }
  return (
    <main className="grid min-h-screen place-items-center bg-[#090A0F] px-4 text-white">
      <form
        onSubmit={submit}
        aria-busy={pending}
        className="glass-panel w-full max-w-sm space-y-5 rounded-2xl border border-[#D4AF37]/30 p-6"
      >
        <h1 className="text-xl font-bold">Acceso al panel de EL ARCA</h1>
        <p className="text-sm text-gray-300">
          Inicia sesión para continuar en esta página.
        </p>
        <div className="space-y-2">
          <label
            htmlFor="admin-password"
            className="block text-sm font-semibold"
          >
            Contraseña
          </label>
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            disabled={pending}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-11 w-full rounded-xl border border-white/20 bg-[#10131E] px-3 py-2 text-base focus-visible:outline-[#D4AF37]"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <button
          disabled={pending}
          className="min-h-11 w-full rounded-xl bg-[#D4AF37] px-4 py-2 font-bold text-black disabled:opacity-50"
        >
          {pending ? "Comprobando…" : "Iniciar sesión"}
        </button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center text-sm text-gray-300"
        >
          Volver al catálogo
        </Link>
      </form>
    </main>
  );
}
