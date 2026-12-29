"use client";

import { Analytics } from "@vercel/analytics/react";
import { usePathname } from "next/navigation";

export default function PublicAnalytics() {
  if (/^\/elarcagame(?:\/|$)/.test(usePathname())) return null;
  return (
    <Analytics
      beforeSend={(event) => {
        const pathname = new URL(event.url, window.location.origin).pathname;
        return pathname === "/admin" ||
          pathname.startsWith("/admin/") ||
          pathname.startsWith("/api/")
          ? null
          : event;
      }}
    />
  );
}
