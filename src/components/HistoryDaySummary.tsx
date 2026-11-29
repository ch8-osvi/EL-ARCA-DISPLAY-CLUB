import { Banknote, CalendarDays, Coins, Wallet } from "lucide-react";
import { receiptMoney } from "@/lib/saleReceipt";
type Daily = {
  todayNetUSD?: number;
  todayNetCUP?: number;
  todayPendingUSD?: number;
  todayPendingCUP?: number;
  count?: number;
};
export default function HistoryDaySummary({
  daily,
  loading,
}: {
  daily: Daily;
  loading: boolean;
}) {
  return (
    <section
      aria-label="Actividad de ventas de hoy en Cuba"
      aria-busy={loading}
      className="space-y-2"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">
        Ventas de hoy · Cuba
      </p>
      <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-white/10 bg-[#10131E]/60 lg:grid-cols-4">
        {[
          {
            label: "Neto cobrado · USD",
            amount: `$${receiptMoney(daily.todayNetUSD || 0)}`,
            unit: "USD",
            Icon: Wallet,
            color: "text-emerald-300",
          },
          {
            label: "Neto cobrado · CUP",
            amount: receiptMoney(daily.todayNetCUP || 0),
            unit: "CUP",
            Icon: Banknote,
            color: "text-[#F3E0A9]",
          },
          {
            label: "Órdenes de hoy",
            amount: String(daily.count || 0),
            unit: "órdenes",
            Icon: CalendarDays,
            color: "text-gray-200",
          },
          {
            label: "Pendientes · hoy",
            amount: `$${receiptMoney(daily.todayPendingUSD || 0)}`,
            unit: loading
              ? "USD · — CUP"
              : `USD · ${receiptMoney(daily.todayPendingCUP || 0)} CUP`,
            Icon: Coins,
            color: "text-amber-300",
          },
        ].map(({ label, amount, unit, Icon, color }) => (
          <div
            key={label}
            className="min-w-0 border-white/[0.06] px-3 py-2.5 even:border-l lg:border-l lg:first:border-l-0 sm:px-4"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-semibold text-gray-400 sm:text-xs">
                {label}
              </span>
              <Icon
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 ${color}`}
              />
            </div>
            <strong
              className={`mt-1 block break-words text-base font-extrabold tabular-nums sm:text-xl ${color}`}
            >
              {loading ? "—" : amount}
            </strong>
            {label === "Pendientes · hoy" && (
              <span className="mt-0.5 block break-words text-[10px] text-gray-500">
                {unit}
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
