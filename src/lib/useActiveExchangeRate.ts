"use client";
import { useEffect, useState } from "react";
export function useActiveExchangeRate() {
  const [rate, setRate] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    let version = 0;
    const refresh = async () => {
      const current = ++version;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch("/api/exchange-rate", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (active && current === version)
          setRate(
            res.ok &&
              data.success &&
              Number.isFinite(data.rate) &&
              data.rate >= 1
              ? data.rate
              : null,
          );
      } catch {
        if (active && current === version) setRate(null);
      } finally {
        clearTimeout(timeout);
      }
    };
    const visibleRefresh = () => {
      if (!document.hidden) void refresh();
    };
    visibleRefresh();
    const timer = window.setInterval(visibleRefresh, 5 * 60000);
    document.addEventListener("visibilitychange", visibleRefresh);
    const onStorage = (event: StorageEvent) => {
      if (event.key === "el_arca_rate_updated") visibleRefresh();
    };
    window.addEventListener("storage", onStorage);

    window.addEventListener("exchange-rate-changed", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", visibleRefresh);
      window.removeEventListener("exchange-rate-changed", refresh);
    };
  }, []);
  return [rate, setRate] as const;
}
