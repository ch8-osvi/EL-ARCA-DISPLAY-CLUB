"use client";
import { useEffect, useRef, useState } from "react";
import {
  Bluetooth,
  CheckCircle2,
  ChevronDown,
  Clock3,
  MoreHorizontal,
  MessageCircle,
  Printer,
  RotateCcw,
  Usb,
} from "lucide-react";
import type { SaleRecord } from "@/lib/salesHistoryTypes";
import { formatHavanaDateTime } from "@/lib/dateUtils";
import { receiptMoney } from "@/lib/saleReceipt";
import { refundDestinationLabel } from "@/lib/refundDestinations";
import {
  CATEGORIES,
  productCategory,
  productDisplayModel,
} from "@/lib/categories";
import SaleReceiptSender from "./SaleReceiptSender";
export default function SaleHistoryRow({
  sale,
  expanded,
  busy,
  onToggle,
  onPayment,
  onRefund,
  onPrint,
}: {
  sale: SaleRecord;
  expanded: boolean;
  busy: boolean;
  onToggle: () => void;
  onPayment: (sale: SaleRecord) => void;
  onRefund: (sale: SaleRecord) => void;
  onPrint: (sale: SaleRecord, mode: "bluetooth" | "usb" | "system") => void;
}) {
  const [printerOpen, setPrinterOpen] = useState(false),
    [receiptOpen, setReceiptOpen] = useState(false);
  const cancelled = sale.status === "CANCELLED",
    refunded = sale.status === "REFUNDED",
    partial = sale.status === "PARTIALLY_REFUNDED";
  const original = sale.currency === "CUP" ? sale.totalCUP : sale.totalUSD;
  const returned =
    sale.currency === "CUP"
      ? sale.totalRefundedCUP || 0
      : sale.totalRefundedUSD || 0;
  const net = cancelled ? 0 : Math.max(0, original - returned);
  const other = cancelled
    ? 0
    : sale.currency === "CUP"
      ? Math.max(0, sale.totalUSD - (sale.totalRefundedUSD || 0))
      : Math.max(0, sale.totalCUP - (sale.totalRefundedCUP || 0));
  const canRefund =
    !cancelled &&
    !refunded &&
    sale.items.some((item) => item.qty > (item.returnedQty || 0));
  const detailsId = `sale-detail-${sale._id}`;
  const paymentLabel = cancelled
    ? "Anulada"
    : refunded
      ? "Devuelta"
      : sale.paid
        ? "Pagada"
        : "PENDIENTE";
  const printerMenu = useRef<HTMLDivElement>(null);
  const printerButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!printerOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!printerMenu.current?.contains(event.target as Node))
        setPrinterOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPrinterOpen(false);
        printerButton.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [printerOpen]);
  return (
    <article
      data-sale-id={sale._id}
      aria-label={`Orden ${sale.orderNumber}`}
      className="min-w-0 rounded-xl border border-white/10 bg-[#10131E]/70 px-3 py-3 sm:px-4"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-3 lg:grid-cols-[180px_minmax(0,1fr)_180px] lg:gap-x-5">
        <header className="order-1 min-w-0 space-y-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="break-all text-sm font-bold tracking-wide text-white">
              #{sale.orderNumber}
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide ${cancelled || refunded ? "text-gray-400" : sale.paid ? "text-emerald-300" : "text-amber-300"}`}
            >
              {sale.paid && !cancelled && !refunded ? (
                <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
              ) : null}
              {paymentLabel}
            </span>
          </div>
          <p className="break-words text-xs font-medium leading-relaxed text-gray-300">
            {sale.clientName || "Consumidor final"}
          </p>
          <p className="flex items-start gap-1 text-[10px] leading-relaxed text-gray-500">
            <Clock3 aria-hidden="true" className="mt-0.5 h-3 w-3 shrink-0" />
            {formatHavanaDateTime(sale.createdAt)}
          </p>
          {partial && (
            <p className="text-[10px] text-amber-300">Devolución parcial</p>
          )}
        </header>
        <section
          aria-label="Productos de la orden"
          className="order-3 col-span-2 min-w-0 border-t border-white/5 pt-2 lg:order-2 lg:col-span-1 lg:border-0 lg:pt-0"
        >
          <ul className="divide-y divide-white/5">
            {sale.items.map((item, i) => (
              <li
                key={item.productId + ":" + i}
                className="flex min-w-0 items-start gap-2 py-1.5 first:pt-0 last:pb-0"
              >
                <span
                  aria-label={`${item.qty} unidades`}
                  className="mt-0.5 min-w-6 shrink-0 rounded bg-white/5 px-1.5 py-1 text-center text-xs font-bold tabular-nums text-[#E5C158]"
                >
                  {item.qty}×
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold leading-snug text-gray-100 [overflow-wrap:anywhere]">
                    {productDisplayModel(item.modelo, item.categoria)}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-gray-400 [overflow-wrap:anywhere]">
                    {
                      CATEGORIES.find(
                        (c) => c.id === productCategory(item.categoria),
                      )?.singular
                    }{" "}
                    · {item.marca} · {item.calidad}
                  </p>
                  {!!item.returnedQty && (
                    <p className="text-[10px] leading-relaxed text-rose-300">
                      Devueltas: {item.returnedQty} de {item.qty}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right text-[11px] tabular-nums text-gray-300">
                  <p>
                    ${receiptMoney(item.subtotalUSD)}{" "}
                    <span className="text-[9px] text-gray-500">USD</span>
                  </p>
                  {item.qty > 1 && (
                    <p className="mt-0.5 text-[9px] text-gray-500">
                      ${receiptMoney(item.precioUSD)} c/u
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <div className="order-2 min-w-0 text-right lg:order-3">
          <p className="break-words text-base font-extrabold tabular-nums text-[#F3E0A9] sm:text-lg">
            {sale.currency === "USD" ? "$" : ""}
            {receiptMoney(net)}{" "}
            <span className="text-[10px] font-semibold">
              {sale.currency || "USD"}
            </span>
          </p>
          <p className="text-[10px] leading-relaxed tabular-nums text-gray-500">
            {sale.currency === "CUP" ? "$" : ""}
            {receiptMoney(other)} {sale.currency === "CUP" ? "USD" : "CUP"}
            {partial || refunded || cancelled ? " · Neto" : ""}
          </p>
          <div className="mt-1 flex items-center justify-end gap-1">
            <div ref={printerMenu} className="relative">
              <button
                ref={printerButton}
                type="button"
                onClick={() => setPrinterOpen(!printerOpen)}
                aria-expanded={printerOpen}
                aria-label={`Imprimir orden ${sale.orderNumber}`}
                title="Imprimir"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-gray-400 hover:bg-white/5 hover:text-[#E5C158] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37]"
              >
                <Printer aria-hidden="true" className="h-4 w-4" />
              </button>
              {printerOpen && (
                <div className="absolute right-0 top-full z-20 min-w-44 rounded-xl border border-white/10 bg-[#171B2B] p-1 shadow-xl">
                  {(
                    [
                      {
                        mode: "bluetooth",
                        label: "Bluetooth",
                        Icon: Bluetooth,
                      },
                      { mode: "usb", label: "USB / Serial", Icon: Usb },
                      {
                        mode: "system",
                        label: "Navegador / PDF",
                        Icon: Printer,
                      },
                    ] as const
                  ).map(({ mode, label, Icon }) => (
                    <button
                      type="button"
                      key={mode}
                      onClick={() => {
                        setPrinterOpen(false);
                        onPrint(sale, mode);
                      }}
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-gray-300 hover:bg-white/5"
                    >
                      <Icon aria-hidden="true" className="h-4 w-4" />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={expanded}
              aria-controls={detailsId}
              aria-label={`${expanded ? "Cerrar" : "Abrir"} información y acciones de orden ${sale.orderNumber}`}
              title="Información y acciones"
              className={`flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#D4AF37] ${expanded ? "bg-white/5 text-[#E5C158]" : "text-gray-400"}`}
            >
              <MoreHorizontal aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      {!sale.paid && !cancelled && !refunded && net > 0 && (
        <div className="mt-2 flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => onPayment(sale)}
            className="min-h-11 rounded-lg border border-emerald-500/20 px-3 text-xs font-semibold text-emerald-300 disabled:opacity-40"
          >
            Registrar pago
          </button>
        </div>
      )}
      {expanded && (
        <div
          id={detailsId}
          className="mt-3 min-w-0 space-y-3 border-t border-white/10 pt-3"
        >
          <div className="flex flex-wrap justify-between gap-3 rounded-xl border border-white/5 p-3 text-xs text-gray-400">
            <span>
              Venta original:{" "}
              <strong className="text-gray-200">
                {receiptMoney(original)} {sale.currency}
              </strong>
            </span>
            {returned > 0 && (
              <span className="text-rose-300">
                Devuelto: {receiptMoney(returned)} {sale.currency}
              </span>
            )}
            <span>Tasa aplicada: {sale.exchangeRate} CUP/USD</span>
          </div>
          {!!sale.refunds?.length && (
            <section className="space-y-2">
              <h4 className="text-xs font-semibold text-rose-300">
                Devoluciones registradas
              </h4>
              {sale.refunds.map((refund, index) => (
                <div
                  key={index}
                  className="min-w-0 space-y-1 rounded-xl border border-rose-500/15 bg-rose-500/[0.03] p-3 text-xs"
                >
                  <p className="break-words font-medium text-gray-300">
                    {refund.modelo} · {refund.qty} uds ·{" "}
                    {refundDestinationLabel(refund.destination)}
                  </p>
                  <p className="break-words text-gray-400">{refund.reason}</p>
                  <p className="flex flex-wrap justify-between gap-2 text-[11px] text-gray-500">
                    <span>{formatHavanaDateTime(refund.createdAt)}</span>
                    <span className="text-rose-300">
                      −${receiptMoney(refund.refundUSD)} USD · −
                      {receiptMoney(refund.refundCUP)} CUP
                    </span>
                  </p>
                </div>
              ))}
            </section>
          )}
          {sale.notes && (
            <p className="whitespace-pre-wrap break-words rounded-xl bg-white/[0.03] p-3 text-xs leading-relaxed text-gray-400">
              <strong className="text-gray-300">Observaciones: </strong>
              {sale.notes}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {canRefund && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onRefund(sale)}
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-500/20 px-3 text-xs font-semibold text-rose-300 disabled:opacity-40"
              >
                <RotateCcw className="h-4 w-4" />
                Registrar devolución
              </button>
            )}
            {sale.paid && !cancelled && !refunded && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onPayment(sale)}
                className="min-h-11 rounded-xl border border-white/10 px-3 text-xs text-gray-400 disabled:opacity-40"
              >
                Marcar como pendiente
              </button>
            )}
          </div>
          <button
            type="button"
            aria-expanded={receiptOpen}
            onClick={() => setReceiptOpen(!receiptOpen)}
            className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-emerald-500/20 px-3 text-left text-xs font-semibold text-emerald-300"
          >
            <MessageCircle className="h-4 w-4" />
            <span className="flex-1">Comprobante por WhatsApp</span>
            <ChevronDown
              className={`h-4 w-4 ${receiptOpen ? "rotate-180" : ""}`}
            />
          </button>
          {receiptOpen && (
            <SaleReceiptSender
              saleId={sale._id}
              initialPhone={sale.clientPhone}
              revision={JSON.stringify([
                sale.paid,
                sale.status,
                sale.totalRefundedUSD,
                sale.totalRefundedCUP,
              ])}
            />
          )}
        </div>
      )}
    </article>
  );
}
