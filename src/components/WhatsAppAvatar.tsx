"use client";
import { useState } from "react";
import { User } from "lucide-react";

/** A fixed footprint keeps rows stable while a private thumbnail loads or fails. */
export function WhatsAppAvatar({
  name,
  phone,
  hasPhoto,
  photoExpiresAt,
}: {
  name: string;
  phone?: string;
  hasPhoto?: boolean;
  photoExpiresAt?: string;
}) {
  const [loaded, setLoaded] = useState("");
  const src =
    phone && hasPhoto && photoExpiresAt
      ? `/api/whatsapp/admin/photo?phone=${encodeURIComponent(phone)}&v=${encodeURIComponent(photoExpiresAt)}`
      : "";
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#D4AF37]/20 bg-[#D4AF37]/10 text-sm font-bold text-[#E5C158]">
      {name
        .replace(/^\+?\d+$/, "")
        .slice(0, 2)
        .toUpperCase() || <User size={18} />}
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          width={40}
          height={40}
          onLoad={() => setLoaded(src)}
          onError={() => setLoaded("")}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-150 motion-reduce:transition-none ${loaded === src ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </span>
  );
}
