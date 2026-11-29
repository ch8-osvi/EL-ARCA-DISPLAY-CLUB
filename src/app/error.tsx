"use client";

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-[#090A0F] text-white">
      <div className="max-w-md rounded-3xl border border-white/10 p-8 text-center space-y-5">
        <h1 className="text-2xl font-bold">No pudimos mostrar esta página</h1>
        <p className="text-gray-300" role="alert">
          Intenta cargarla de nuevo. Si estabas realizando una operación, revisa
          su estado antes de repetirla.
        </p>
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-[#D4AF37] px-5 py-3 font-bold text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
        >
          Volver a intentar
        </button>
        <a href="/" className="block text-sm underline underline-offset-4">
          Volver al catálogo
        </a>
      </div>
    </main>
  );
}
