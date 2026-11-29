"use client";

import type { ReactNode } from "react";

type Option<T extends string> = { value: T; label: ReactNode; id?: string };

/** Equal-sized targets keep the control still while its single indicator slides. */
export default function SlidingSegment<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled = false,
  compact = false,
  className = "",
}: {
  value: T;
  options: readonly [Option<T>, Option<T>];
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-active={value === options[1].value ? "1" : "0"}
      className={`sliding-segment ${compact ? "sliding-segment-compact" : ""} min-w-0 rounded-xl border border-white/10 bg-[#10131E] ${className}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          id={option.id}
          type="button"
          disabled={disabled}
          aria-pressed={value === option.value}
          onClick={() => {
            if (value !== option.value) onChange(option.value);
          }}
          className={`relative z-[1] flex min-w-0 items-center justify-center gap-2 rounded-lg px-2 font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D4AF37] disabled:opacity-50 ${compact ? "min-h-8 text-[10px] sm:text-xs" : "min-h-10 text-xs"} ${value === option.value ? "text-black" : "text-gray-400 hover:text-white"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
