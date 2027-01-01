"use client";

import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/react";

export default function PublicAnalytics() {
  if (usePathname() === "/tycoon") return null;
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
