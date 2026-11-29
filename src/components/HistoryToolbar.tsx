"use client";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
export type HistoryFilters = {
  search: string;
  status: "ALL" | "PAID" | "PENDING" | "REFUNDED" | "CANCELLED";
  period: "ALL" | "TODAY" | "YESTERDAY" | "WEEK" | "MONTH";
  currency: "ALL" | "USD" | "CUP";
  brand: string;
  sort: "RECENT" | "OLDEST" | "AMOUNT_DESC" | "AMOUNT_ASC";
};
export const DEFAULT_HISTORY_FILTERS: HistoryFilters = {
  search: "",
  status: "ALL",
  period: "ALL",
  currency: "ALL",
  brand: "ALL",
  sort: "RECENT",
};
const input =
  "min-h-11 w-full min-w-0 rounded-xl border border-white/10 bg-[#10131E] px-3 text-base text-white outline-none focus:border-[#D4AF37] sm:text-sm";
export default function HistoryToolbar({
  value,
  onChange,
  brands,
}: {
  value: HistoryFilters;
  onChange: (patch: Partial<HistoryFilters>) => void;
  brands: string[];
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const active =
    value.search.trim() !== "" ||
    value.status !== "ALL" ||
    value.period !== "ALL" ||
    value.currency !== "ALL" ||
    value.brand !== "ALL" ||
    value.sort !== "RECENT";
  return (
    <section
      aria-label="Buscar y filtrar ventas"
      className="min-w-0 space-y-3 rounded-2xl border border-white/10 bg-[#10131E]/70 p-3 sm:p-4"
    >
      <div className="grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1fr)_180px]">
        <label className="relative col-span-2 min-w-0 lg:col-span-1">
          <span className="sr-only">Buscar en todo el historial</span>
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#D4AF37]" />
          <input
            type="search"
            value={value.search}
            maxLength={200}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder="Orden, cliente, WhatsApp o producto"
            className={`${input} pl-10`}
          />
        </label>
        <label className="col-span-2 min-w-0 lg:col-span-1">
          <span className="sr-only">Período de las ventas</span>
          <select
            aria-label="Período de las ventas"
            value={value.period}
            onChange={(e) =>
              onChange({ period: e.target.value as HistoryFilters["period"] })
            }
            className={input}
          >
            <option value="ALL">Todas las fechas</option>
            <option value="TODAY">Hoy</option>
            <option value="YESTERDAY">Ayer</option>
            <option value="WEEK">Últimos 7 días</option>
            <option value="MONTH">Este mes</option>
          </select>
        </label>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label="Estado de las ventas"
          className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto"
        >
          {(
            [
              ["ALL", "Todas"],
              ["PENDING", "Pendientes"],
              ["PAID", "Pagadas"],
              ["REFUNDED", "Devoluciones"],
              ["CANCELLED", "Anuladas"],
            ] as const
          ).map(([status, label]) => (
            <button
              type="button"
              key={status}
              aria-pressed={value.status === status}
              onClick={() => onChange({ status })}
              className={`min-h-11 shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors ${value.status === status ? "gold-gradient-bg border-transparent text-black" : "border-white/10 text-gray-400 hover:text-white"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setAdvancedOpen(!advancedOpen)}
          aria-expanded={advancedOpen}
          aria-controls="history-advanced-filters"
          className="flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-2 text-xs font-semibold text-gray-300 hover:bg-white/5"
        >
          <SlidersHorizontal
            aria-hidden="true"
            className="h-4 w-4 text-[#D4AF37]"
          />
          Más filtros
          {value.currency !== "ALL" ||
          value.brand !== "ALL" ||
          value.sort !== "RECENT" ? (
            <span
              className="h-1.5 w-1.5 rounded-full bg-[#D4AF37]"
              aria-label="Filtros adicionales activos"
            />
          ) : null}
        </button>
        {active && (
          <button
            type="button"
            onClick={() => onChange(DEFAULT_HISTORY_FILTERS)}
            className="flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-xs text-gray-400 hover:bg-white/5 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            Limpiar
          </button>
        )}
      </div>
      {advancedOpen && (
        <div
          id="history-advanced-filters"
          className="grid grid-cols-1 gap-3 border-t border-white/5 pt-3 sm:grid-cols-3"
        >
          <label className="min-w-0 space-y-1.5 text-xs text-gray-400">
            Moneda
            <select
              aria-label="Moneda de las ventas"
              value={value.currency}
              onChange={(e) =>
                onChange({
                  currency: e.target.value as HistoryFilters["currency"],
                })
              }
              className={input}
            >
              <option value="ALL">USD y CUP</option>
              <option value="USD">USD</option>
              <option value="CUP">CUP</option>
            </select>
          </label>
          <label className="min-w-0 space-y-1.5 text-xs text-gray-400">
            Marca
            <select
              aria-label="Marca de los productos vendidos"
              value={value.brand}
              onChange={(e) => onChange({ brand: e.target.value })}
              className={input}
            >
              <option value="ALL">Todas las marcas</option>
              {brands.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </label>
          <label className="min-w-0 space-y-1.5 text-xs text-gray-400">
            Orden
            <select
              aria-label="Ordenar las ventas"
              value={value.sort}
              onChange={(e) =>
                onChange({ sort: e.target.value as HistoryFilters["sort"] })
              }
              className={input}
            >
              <option value="RECENT">Más recientes</option>
              <option value="OLDEST">Más antiguas</option>
              <option value="AMOUNT_DESC">Mayor importe</option>
              <option value="AMOUNT_ASC">Menor importe</option>
            </select>
          </label>
        </div>
      )}
    </section>
  );
}
