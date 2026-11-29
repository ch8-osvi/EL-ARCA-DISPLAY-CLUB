import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/security/admin";
import CompetitionPanel from "./panel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Seguimiento de competidores | El Arca",
  robots: { index: false, follow: false },
};

export default async function FollowupPage() {
  const request = new Request("http://localhost/admin/seguimiento", {
    headers: await headers(),
  });
  const denied = await requireAdmin(request);
  if (denied?.status === 401) redirect("/admin");
  if (denied)
    return (
      <main className="mx-auto max-w-lg p-8 text-white">
        No se pudo verificar tu sesión. Vuelve a cargar la página.
      </main>
    );
  return <CompetitionPanel />;
}
