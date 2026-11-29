"use client";
import OperationRecoveryNotice from "@/components/OperationRecoveryNotice";
import { requestOperation } from "@/lib/pendingOperation";

import { refundAmounts } from "@/lib/refundAmounts";
import { requestRefundPrint } from "@/lib/refundPrint";
import AdminDialog from "@/components/AdminDialog";
import {
  refundDestinationLabel,
  type RefundDestination,
} from "@/lib/refundDestinations";
import ProductIdentity from "@/components/ProductIdentity";
import HistoryToolbar, {
  DEFAULT_HISTORY_FILTERS,
  type HistoryFilters,
} from "@/components/HistoryToolbar";
import HistoryDaySummary from "@/components/HistoryDaySummary";
import SaleHistoryRow from "@/components/SaleHistoryRow";
import CashClosePanel from "@/components/CashClosePanel";
import RouteLoading from "./loading";
import { useWhatsAppPhone } from "@/lib/useWhatsAppPhone";
import { checkAdminSession } from "@/lib/auth-client";

import React, {
  useState,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  History,
  Printer,
  CheckCircle2,
  ShieldAlert,
  Bluetooth,
  Usb,
  RotateCcw,
  X,
  AlertCircle,
  Plus,
  Minus,
  Check,
  Layers,
  AlertOctagon,
} from "lucide-react";
import {
  printTicket,
  printViaBluetooth,
  printViaUsb,
  RefundTicketData,
} from "@/components/PrintTicket";

import type { SaleRecord } from "@/lib/salesHistoryTypes";

export default function SalesHistoryPage() {
  const businessPhone = useWhatsAppPhone();
  const [totalSalesCount, setTotalSalesCount] = useState(0);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [daily, setDaily] = useState<any>({
    todayTotalUSD: 0,
    todayTotalCUP: 0,
    todayRefundsUSD: 0,
    todayRefundsCUP: 0,
    todayNetUSD: 0,
    todayNetCUP: 0,
    todayPaidUSD: 0,
    todayPaidCUP: 0,
    count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<HistoryFilters>(
    DEFAULT_HISTORY_FILTERS,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [filteredCount, setFilteredCount] = useState(0);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [filteredSummary, setFilteredSummary] = useState({
    totalUSD: 0,
    totalCUP: 0,
    paidUSD: 0,
    paidCUP: 0,
    pendingUSD: 0,
    pendingCUP: 0,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [paymentConfirm, setPaymentConfirm] = useState<SaleRecord | null>(null);
  const paymentDialog = useRef<HTMLElement | null>(null);
  const paymentBusy = useRef(false);
  const paymentOpener = useRef<HTMLElement | null>(null);
  const requestNumber = useRef(0);
  const requestController = useRef<AbortController | null>(null);
  const resultsStart = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const timer = setTimeout(() => setSearchQuery(filters.search), 250);
    return () => clearTimeout(timer);
  }, [filters.search]);
  const changeFilters = (patch: Partial<HistoryFilters>) => {
    setFilters((previous) => ({ ...previous, ...patch }));
    setPage(1);
    setExpandedOrder(null);
  };
  const [expandedOrder, setExpandedOrder] = useState<string | null>(null);
  const [paymentLoading, setPaymentLoading] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

  const refundBusy = useRef(false);

  // Refund Modal State
  const [refundModal, setRefundModal] = useState<{
    open: boolean;
    sale: SaleRecord | null;
    returnQuantities: { [productId: string]: number };
    returnDestinations: { [productId: string]: "stock" | "merma" };
    reason: string;
    printOption: "bluetooth" | "usb" | "system" | "none";
    loading: boolean;
  }>({
    open: false,
    sale: null,
    returnQuantities: {},
    returnDestinations: {},
    reason: "",
    printOption: "bluetooth",
    loading: false,
  });

  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );
  const triggerToast = (text: string, isError = false) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastMessage({ text, isError });
    if (!isError)
      toastTimer.current = setTimeout(() => setToastMessage(null), 4000);
  };

  useEffect(() => {
    void checkAdminSession().then((value) => {
      setIsAuthenticated(value);
      setCheckingSession(false);
    });
  }, []);

  const fetchSales = useCallback(async () => {
    if (!isAuthenticated) return;
    requestController.current?.abort();
    const controller = new AbortController();
    requestController.current = controller;
    const number = ++requestNumber.current;
    setRefreshing(true);
    setFetchError("");
    try {
      const params = new URLSearchParams({
        view: "history",
        page: String(page),
        size: "25",
        q: searchQuery,
        status: filters.status,
        period: filters.period,
        currency: filters.currency,
        brand: filters.brand,
        sort: filters.sort,
      });
      const res = await fetch("/api/sales?" + params, {
        signal: controller.signal,
        cache: "no-store",
      });
      const data = await res.json();
      if (
        !res.ok ||
        !data.success ||
        !Array.isArray(data.sales) ||
        !Number.isInteger(data.pageCount) ||
        data.pageCount < 1 ||
        !Number.isInteger(data.page) ||
        data.page < 1 ||
        !Number.isFinite(data.totalCount) ||
        !Number.isFinite(data.filteredCount) ||
        !data.filteredSummary ||
        ![
          "totalUSD",
          "totalCUP",
          "paidUSD",
          "paidCUP",
          "pendingUSD",
          "pendingCUP",
        ].every((key) => Number.isFinite(data.filteredSummary[key]))
      )
        throw new Error(data.error || "No se pudo actualizar el historial");
      if (number !== requestNumber.current || controller.signal.aborted) return;
      setSales(data.sales);
      setTotalSalesCount(data.totalCount);
      setFilteredCount(data.filteredCount);
      setPageCount(data.pageCount);
      setAvailableBrands(data.brands || []);
      setFilteredSummary(data.filteredSummary);
      if (data.daily) setDaily(data.daily);
      if (data.page !== page) setPage(data.page);
    } catch (error) {
      if (!controller.signal.aborted && number === requestNumber.current)
        setFetchError(
          error instanceof Error
            ? error.message
            : "No se pudo actualizar el historial",
        );
    } finally {
      if (number === requestNumber.current && !controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [
    isAuthenticated,
    page,
    searchQuery,
    filters.status,
    filters.period,
    filters.currency,
    filters.brand,
    filters.sort,
  ]);
  useEffect(() => {
    void fetchSales();
    return () => requestController.current?.abort();
  }, [fetchSales]);
  useEffect(() => {
    if (!paymentConfirm) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !paymentBusy.current)
        setPaymentConfirm(null);
      if (event.key === "Tab") {
        const buttons =
          paymentDialog.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          );
        if (!buttons?.length) {
          event.preventDefault();
          return;
        }
        const first = buttons[0],
          last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
      if (paymentOpener.current?.isConnected)
        paymentOpener.current.focus({ preventScroll: true });
    };
  }, [paymentConfirm]);
  const handleTogglePaid = async (saleId: string, desiredPaid?: boolean) => {
    const sale = sales.find((row) => row._id === saleId);
    if (!sale || paymentBusy.current) return;
    paymentBusy.current = true;
    setPaymentLoading(saleId);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle-paid",
          saleId,
          paid: desiredPaid ?? !sale.paid,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSales((prev) =>
          prev.map((s) =>
            s._id === saleId ? { ...s, paid: data.sale.paid } : s,
          ),
        );
        setPaymentConfirm(null);
        void fetchSales();
        triggerToast(
          data.sale.paid
            ? "¡Orden marcada como PAGADA con éxito!"
            : "Orden marcada como PENDIENTE",
        );
      } else triggerToast(data.error || "No se pudo actualizar el pago", true);
    } catch {
      triggerToast("Error al actualizar pago", true);
    } finally {
      paymentBusy.current = false;
      setPaymentLoading(null);
    }
  };

  const handleReprint = async (
    sale: SaleRecord,
    mode: "bluetooth" | "usb" | "system" = "bluetooth",
  ) => {
    const ticketData = {
      businessPhone,
      orderNumber: sale.orderNumber,
      clientName: sale.clientName,
      items: sale.items,
      currency: sale.currency,
      exchangeRate: sale.exchangeRate,
      subtotalUSD: sale.subtotalUSD,
      totalUSD: sale.totalUSD,
      totalCUP: sale.totalCUP,
      paid: sale.paid,
      notes: sale.notes,
      createdAt: sale.createdAt,
    };

    if (mode === "bluetooth") {
      triggerToast("Buscando impresora Bluetooth...");
      const res = await printViaBluetooth(ticketData, 1);
      if (res.success) {
        triggerToast("¡Ticket reimpreso por Bluetooth!");
      } else {
        triggerToast(
          res.error || "Error Bluetooth, usando ventana de impresión",
          true,
        );
        printTicket(ticketData, 1);
      }
    } else if (mode === "usb") {
      triggerToast("Conectando a puerto USB...");
      const res = await printViaUsb(ticketData, 1);
      if (res.success) {
        triggerToast("¡Ticket reimpreso por USB!");
      } else {
        triggerToast(
          res.error || "Error USB, usando ventana de impresión",
          true,
        );
        printTicket(ticketData, 1);
      }
    } else {
      printTicket(ticketData, 1);
    }
  };

  // Open Refund Modal
  const handleOpenRefundModal = (sale: SaleRecord) => {
    if (refundBusy.current) {
      triggerToast(
        "Espera la respuesta de la impresora de la devolución anterior.",
      );
      return;
    }
    setToastMessage(null);
    const initialQuantities: { [productId: string]: number } = {};
    const initialDestinations: { [productId: string]: "stock" | "merma" } = {};

    sale.items.forEach((item) => {
      initialQuantities[item.productId] = 0;
      initialDestinations[item.productId] = "stock";
    });

    setRefundModal({
      open: true,
      sale,
      returnQuantities: initialQuantities,
      returnDestinations: initialDestinations,
      reason: "",
      printOption: "bluetooth",
      loading: false,
    });
  };

  // Adjust return quantity in modal
  const handleSetReturnQty = (
    productId: string,
    delta: number,
    maxAllowed: number,
  ) => {
    setRefundModal((prev) => {
      const current = prev.returnQuantities[productId] || 0;
      const next = Math.max(0, Math.min(maxAllowed, current + delta));
      return {
        ...prev,
        returnQuantities: { ...prev.returnQuantities, [productId]: next },
      };
    });
  };

  // Set destination for item
  const handleSetItemDest = (productId: string, dest: "stock" | "merma") => {
    setRefundModal((prev) => ({
      ...prev,
      returnDestinations: { ...prev.returnDestinations, [productId]: dest },
    }));
  };

  // Submit Refund
  const closeRefund = () => {
    if (refundBusy.current) return;
    setRefundModal((previous) => ({
      ...previous,
      open: false,
      sale: null,
      loading: false,
    }));
  };
  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundModal.sale || refundBusy.current) return;

    if (!refundModal.reason.trim()) {
      triggerToast("Debes ingresar el motivo de la devolución", true);
      return;
    }

    const returnsToSubmit = Object.entries(refundModal.returnQuantities)
      .filter(([_, qty]) => qty > 0)
      .map(([productId, qty]) => ({
        productId,
        qty,
        destination: refundModal.returnDestinations[productId] || "stock",
      }));

    if (returnsToSubmit.length === 0) {
      triggerToast("Selecciona al menos 1 unidad para devolver", true);
      return;
    }

    refundBusy.current = true;
    setRefundModal((prev) => ({ ...prev, loading: true }));
    try {
      const payload = {
        action: "refund",
        saleId: refundModal.sale._id,
        returns: returnsToSubmit,
        reason: refundModal.reason,
      };
      const res = await requestOperation("refund", payload);

      const data = await res.json();
      if (!res.ok || !data.success) {
        triggerToast(data.error || "Error procesando devolución", true);
        setRefundModal((prev) => ({ ...prev, loading: false }));
        return;
      }

      triggerToast(data.message || "Devolución procesada con éxito");

      // Close the committed operation before asking a device to print.
      const printOption = refundModal.printOption;
      setRefundModal({
        open: false,
        sale: null,
        returnQuantities: {},
        returnDestinations: {},
        reason: "",
        printOption: "bluetooth",
        loading: false,
      });
      void fetchSales();
      // A printer failure must never be reported as a failed financial operation.
      if (printOption !== "none") {
        try {
          const refundTicketData: RefundTicketData = {
            businessPhone,
            orderNumber: refundModal.sale.orderNumber,
            clientName: refundModal.sale.clientName,
            items: data.refundLogs.map((log: any) => ({
              categoria: log.categoria,
              marca: log.marca,
              modelo: log.modelo,
              calidad: log.calidad,
              qty: log.qty,
              refundUSD: log.refundUSD,
              refundCUP: log.refundCUP,
              destination: log.destination,
            })),
            reason: refundModal.reason,
            exchangeRate: refundModal.sale.exchangeRate,
            totalRefundUSD: data.totalRefundUSD,
            totalRefundCUP: data.totalRefundCUP,
            createdAt: new Date(),
          };

          const result = await requestRefundPrint(
            refundTicketData,
            printOption,
          );
          if (!result.success)
            throw new Error(result.error || "No se confirmó la impresión");
        } catch (error) {
          triggerToast(
            `Devolución registrada. No se pudo imprimir el comprobante: ${error instanceof Error ? error.message : "revisa la impresora"}. No vuelvas a registrar la devolución.`,
            true,
          );
        }
      }
    } catch (err) {
      console.error("Error submitting refund:", err);
      triggerToast(
        "No pudimos confirmar la devolución. Revisa el historial o reintenta sin cambiar este formulario; si lo cierras, comprueba su estado antes de repetirla.",
        true,
      );
      setRefundModal((prev) => ({ ...prev, loading: false }));
    } finally {
      refundBusy.current = false;
    }
  };

  // Dynamically extract brands from all sale items
  // Total refund calculation in modal
  const modalRefundTotals = useMemo(() => {
    if (!refundModal.sale)
      return {
        totalUSD: 0,
        totalCUP: 0,
        itemsCount: 0,
        stockCount: 0,
        mermaCount: 0,
      };
    let totalUSD = 0;
    let totalCUP = 0;
    const preview = {
      ...refundModal.sale,
      items: refundModal.sale.items.map((item) => ({ ...item })),
    };
    let itemsCount = 0;
    let stockCount = 0;
    let mermaCount = 0;

    preview.items.forEach((item) => {
      const qty = refundModal.returnQuantities[item.productId] || 0;
      if (qty > 0) {
        const amounts = refundAmounts(preview, item, qty, {
          usd: totalUSD,
          cup: totalCUP,
        });
        totalUSD = Number((totalUSD + amounts.usd).toFixed(2));
        totalCUP = Number((totalCUP + amounts.cup).toFixed(2));
        item.returnedQty = (item.returnedQty || 0) + qty;
        itemsCount += qty;
        if (
          (refundModal.returnDestinations[item.productId] || "stock") ===
          "stock"
        ) {
          stockCount += qty;
        } else {
          mermaCount += qty;
        }
      }
    });

    return { totalUSD, totalCUP, itemsCount, stockCount, mermaCount };
  }, [refundModal]);

  if (checkingSession) return <RouteLoading />;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#090A0F] text-white flex flex-col justify-center items-center p-4">
        <div className="glass-panel rounded-3xl p-8 border border-rose-500/30 space-y-4 text-center max-w-sm">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
          <h1 className="text-xl font-extrabold text-white">Acceso Denegado</h1>
          <p className="text-sm text-gray-400">
            Debes iniciar sesión en el panel de administrador primero.
          </p>
          <Link
            href="/admin"
            className="block px-5 py-2.5 rounded-xl gold-gradient-bg text-black font-extrabold text-sm text-center"
          >
            Ir al Panel Admin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090A0F] text-white flex flex-col">
      {/* Toast Notification */}
      {toastMessage && !refundModal.open && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[100] max-w-[calc(100vw-3rem)] glass-panel px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce border ${
            toastMessage.isError
              ? "border-rose-500/60 bg-[#1A1118] text-rose-300 shadow-rose-950/50"
              : "border-[#D4AF37]/40 bg-[#121522] text-white shadow-gold-glow"
          }`}
        >
          {toastMessage.isError ? (
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span
            role={toastMessage.isError ? "alert" : "status"}
            className="text-xs font-bold"
          >
            {toastMessage.text}
          </span>
          {toastMessage.isError && (
            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => setToastMessage(null)}
              className="min-h-11 min-w-11 shrink-0 rounded-lg border border-white/15"
            >
              ×
            </button>
          )}
        </div>
      )}

      {/* Refund / Return Modal */}
      {refundModal.open && refundModal.sale && (
        <AdminDialog
          labelledBy="refund-dialog-title"
          busy={refundModal.loading}
          onClose={closeRefund}
          notice={toastMessage?.text}
          className="max-w-xl border-rose-500/40 space-y-5"
        >
          <button
            type="button"
            aria-label="Cerrar devolución"
            disabled={refundModal.loading}
            onClick={closeRefund}
            className="absolute top-5 right-5 text-gray-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="space-y-1">
            <div className="w-10 h-10 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center border border-rose-500/30">
              <RotateCcw className="w-5 h-5" />
            </div>
            <h3
              id="refund-dialog-title"
              className="text-lg font-bold text-white"
            >
              Devolución / Reembolso de Productos
            </h3>
            <p className="text-xs text-gray-400">
              Orden{" "}
              <strong className="text-[#E5C158]">
                #{refundModal.sale.orderNumber}
              </strong>{" "}
              — Cliente: {refundModal.sale.clientName || "Consumidor Final"}
            </p>
          </div>

          <form
            onSubmit={handleConfirmRefund}
            className="flex-1 overflow-y-auto space-y-4 pr-1"
          >
            <fieldset disabled={refundModal.loading} className="space-y-4">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-300 block">
                  Selecciona la cantidad y el destino de cada repuesto:
                </label>

                {refundModal.sale.items.map((item) => {
                  const alreadyReturned = item.returnedQty || 0;
                  const maxAvailable = item.qty - alreadyReturned;
                  const selectedQty =
                    refundModal.returnQuantities[item.productId] || 0;
                  const currentDest =
                    refundModal.returnDestinations[item.productId] || "stock";

                  return (
                    <div
                      key={item.productId}
                      className={`p-3.5 rounded-2xl border transition-all space-y-2.5 ${
                        selectedQty > 0
                          ? currentDest === "merma"
                            ? "bg-rose-950/30 border-rose-500/60"
                            : "bg-emerald-950/20 border-emerald-500/50"
                          : "bg-[#10131E] border-white/5"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] text-[#D4AF37] font-bold uppercase block">
                            {item.marca}
                          </span>
                          <ProductIdentity
                            model={item.modelo}
                            category={item.categoria}
                            as="h4"
                            titleClassName="text-xs"
                          />
                          <div className="flex items-center gap-2 text-[11px] text-gray-400 mt-0.5">
                            <span>{item.calidad}</span>
                            <span>•</span>
                            <span>
                              Compradas: <strong>{item.qty}</strong>
                            </span>
                            {alreadyReturned > 0 && (
                              <span className="text-rose-400">
                                (Devueltas: {alreadyReturned})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Qty Controls */}
                        {maxAvailable <= 0 ? (
                          <span className="text-[11px] font-bold text-rose-400 px-2.5 py-1 bg-rose-500/10 rounded-lg">
                            Devuelto Totalmente
                          </span>
                        ) : (
                          <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Quitar una unidad a devolver de ${item.modelo}`}
                              disabled={selectedQty <= 0}
                              onClick={() =>
                                handleSetReturnQty(
                                  item.productId,
                                  -1,
                                  maxAvailable,
                                )
                              }
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-extrabold text-white">
                              {selectedQty}
                            </span>
                            <button
                              type="button"
                              aria-label={`Añadir una unidad a devolver de ${item.modelo}`}
                              disabled={selectedQty >= maxAvailable}
                              onClick={() =>
                                handleSetReturnQty(
                                  item.productId,
                                  1,
                                  maxAvailable,
                                )
                              }
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Destination Selector when selectedQty > 0 */}
                      {selectedQty > 0 && (
                        <div className="pt-2 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-gray-300">
                            ¿Estado del repuesto devuelto?
                          </span>
                          <div className="grid grid-cols-2 gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                handleSetItemDest(item.productId, "stock")
                              }
                              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                                currentDest === "stock"
                                  ? "bg-emerald-600 text-white shadow-lg"
                                  : "bg-white/5 text-gray-400 hover:text-white border border-white/10"
                              }`}
                            >
                              <span>🟢 Reintegrar a Stock</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleSetItemDest(item.productId, "merma")
                              }
                              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold flex items-center justify-center gap-1.5 transition-all ${
                                currentDest === "merma"
                                  ? "bg-rose-600 text-white shadow-lg"
                                  : "bg-white/5 text-gray-400 hover:text-white border border-white/10"
                              }`}
                            >
                              <span>🔴 Baja / Merma (Roto)</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Reason for Refund (Mandatory) */}
              <div>
                <label
                  htmlFor="refund-reason"
                  className="text-xs font-semibold text-gray-300 block mb-1"
                >
                  Motivo de la Devolución / Reembolso{" "}
                  <span className="text-rose-400">*</span>
                </label>
                <textarea
                  id="refund-reason"
                  maxLength={1000}
                  rows={2}
                  required
                  value={refundModal.reason}
                  onChange={(e) =>
                    setRefundModal((prev) => ({
                      ...prev,
                      reason: e.target.value,
                    }))
                  }
                  placeholder="Ej. Pantalla con flex dañado / Modelo incompatible traído por cliente..."
                  className="w-full px-3 py-2 bg-[#10131E] border border-white/10 rounded-xl text-white placeholder-gray-600 text-xs focus:outline-none focus:border-rose-400 transition-all resize-none"
                />
              </div>

              {/* Print Receipt Option */}
              <div>
                <label className="text-[11px] font-semibold text-gray-400 block mb-1">
                  Comprobante de Devolución
                </label>
                <div className="grid grid-cols-4 gap-1 bg-[#10131E] p-1 rounded-xl border border-white/10 text-[11px]">
                  <button
                    type="button"
                    aria-pressed={refundModal.printOption === "bluetooth"}
                    onClick={() =>
                      setRefundModal((prev) => ({
                        ...prev,
                        printOption: "bluetooth",
                      }))
                    }
                    className={`py-1 px-1 rounded-lg font-bold flex items-center justify-center gap-1 transition-all ${
                      refundModal.printOption === "bluetooth"
                        ? "bg-blue-600 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <Bluetooth className="w-3 h-3" />
                    <span>Bluetooth</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={refundModal.printOption === "usb"}
                    onClick={() =>
                      setRefundModal((prev) => ({
                        ...prev,
                        printOption: "usb",
                      }))
                    }
                    className={`py-1 px-1 rounded-lg font-bold flex items-center justify-center gap-1 transition-all ${
                      refundModal.printOption === "usb"
                        ? "bg-emerald-600 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <Usb className="w-3 h-3" />
                    <span>USB</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={refundModal.printOption === "system"}
                    onClick={() =>
                      setRefundModal((prev) => ({
                        ...prev,
                        printOption: "system",
                      }))
                    }
                    className={`py-1 px-1 rounded-lg font-bold flex items-center justify-center gap-1 transition-all ${
                      refundModal.printOption === "system"
                        ? "bg-purple-600 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <Printer className="w-3 h-3" />
                    <span>Sistema</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={refundModal.printOption === "none"}
                    onClick={() =>
                      setRefundModal((prev) => ({
                        ...prev,
                        printOption: "none",
                      }))
                    }
                    className={`py-1 px-1 rounded-lg font-bold flex items-center justify-center gap-1 transition-all ${
                      refundModal.printOption === "none"
                        ? "bg-gray-700 text-white"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    <span>Sin Ticket</span>
                  </button>
                </div>
              </div>

              {/* Refund Summary Box */}
              <div className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-500/30 space-y-2 text-xs">
                <div className="flex justify-between text-gray-300">
                  <span>Productos a devolver:</span>
                  <strong className="text-white">
                    {modalRefundTotals.itemsCount} uds{" "}
                    <span className="text-[10px] text-gray-400 font-normal">
                      ({modalRefundTotals.stockCount} a Stock /{" "}
                      {modalRefundTotals.mermaCount} a Merma)
                    </span>
                  </strong>
                </div>
                <div className="flex justify-between text-gray-300">
                  <span>Reembolso Total USD:</span>
                  <strong className="text-rose-400 text-sm font-extrabold">
                    -${modalRefundTotals.totalUSD.toFixed(2)} USD
                  </strong>
                </div>
                <div className="flex justify-between text-gray-400 text-[11px]">
                  <span>Equivalente en CUP:</span>
                  <span className="font-semibold text-rose-300">
                    -
                    {modalRefundTotals.totalCUP.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    CUP
                  </span>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={closeRefund}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold hover:bg-gray-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    refundModal.loading || modalRefundTotals.itemsCount === 0
                  }
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {refundModal.loading
                    ? "Procesando..."
                    : "Confirmar Devolución"}
                </button>
              </div>
            </fieldset>
          </form>
        </AdminDialog>
      )}

      {paymentConfirm && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <section
            ref={paymentDialog}
            role="dialog"
            aria-modal="true"
            aria-labelledby="payment-confirm-title"
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#D4AF37]/25 bg-[#10131E] p-5 sm:p-6"
          >
            <h2
              id="payment-confirm-title"
              className="text-lg font-bold text-white"
            >
              {paymentConfirm.paid
                ? "Marcar orden como pendiente"
                : "Confirmar cobro"}
            </h2>
            <p className="break-words text-sm text-gray-400">
              Orden{" "}
              <strong className="text-gray-200">
                #{paymentConfirm.orderNumber}
              </strong>{" "}
              · {paymentConfirm.clientName || "Consumidor final"}
            </p>
            <p className="text-sm leading-relaxed text-gray-300">
              {paymentConfirm.paid
                ? "La orden dejará de figurar como pagada. Esta acción no devuelve mercancía al inventario."
                : "Confirma que recibiste el pago antes de registrar el cobro."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                autoFocus
                disabled={!!paymentLoading}
                onClick={() => setPaymentConfirm(null)}
                className="min-h-11 flex-1 rounded-xl border border-white/10 px-3 text-sm text-gray-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!!paymentLoading}
                onClick={() =>
                  void handleTogglePaid(
                    paymentConfirm._id,
                    !paymentConfirm.paid,
                  )
                }
                className="min-h-11 flex-1 rounded-xl gold-gradient-bg px-3 text-sm font-bold text-black disabled:opacity-50"
              >
                {paymentLoading
                  ? "Guardando…"
                  : paymentConfirm.paid
                    ? "Marcar pendiente"
                    : "Confirmar cobro"}
              </button>
            </div>
          </section>
        </div>
      )}
      {/* Header */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-[#D4AF37]/15 backdrop-blur-xl bg-[#090A0F]/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <Link
              aria-label="Volver al panel de administración"
              href="/admin"
              className="flex items-center gap-2 text-[#D4AF37] hover:text-white transition-colors group"
            >
              <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              <span className="hidden text-sm font-bold lg:inline">
                Panel Admin
              </span>
            </Link>
            <h1 className="min-w-0 truncate text-sm font-extrabold text-white sm:text-base">
              Ventas y caja
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1.5">
            <History className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-xs font-bold text-gray-300">
              {totalSalesCount} ventas
            </span>
          </div>
        </div>
      </header>

      <OperationRecoveryNotice
        kind="refund"
        onRecovered={() => {
          closeRefund();
          void fetchSales();
        }}
      />
      <main className="flex-1 min-w-0 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4">
        <HistoryDaySummary daily={daily} loading={loading} />
        <CashClosePanel />
        <HistoryToolbar
          value={filters}
          onChange={changeFilters}
          brands={availableBrands}
        />
        <section
          className="min-w-0 space-y-3"
          aria-label="Resultados del historial"
          ref={resultsStart}
          style={{ scrollMarginTop: "6rem" }}
          aria-busy={refreshing}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
            <p role="status">
              {refreshing || filters.search !== searchQuery
                ? "Actualizando resultados…"
                : `${filteredCount} ${filteredCount === 1 ? "venta encontrada" : "ventas encontradas"} · Página ${page} de ${pageCount}`}
            </p>
            <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
              <span>
                Neto USD{" "}
                <strong className="text-emerald-300">
                  ${filteredSummary.totalUSD.toFixed(2)}
                </strong>
              </span>
              <span>
                Neto CUP{" "}
                <strong className="text-[#E5C158]">
                  {filteredSummary.totalCUP.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </strong>
              </span>
            </div>
          </div>
          {fetchError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs text-rose-300"
            >
              <span>{fetchError}</span>
              <button
                type="button"
                onClick={() => void fetchSales()}
                className="min-h-11 rounded-lg border border-rose-500/20 px-3 font-semibold"
              >
                Reintentar
              </button>
            </div>
          )}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }, (_, i) => (
                <div
                  key={i}
                  className="h-40 animate-pulse rounded-2xl border border-white/5 bg-white/[0.03]"
                />
              ))}
            </div>
          ) : sales.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#10131E]/60 px-4 py-10 text-center">
              <History className="mx-auto h-7 w-7 text-gray-600" />
              <h2 className="mt-3 text-sm font-bold text-gray-300">
                No hay ventas con estos filtros
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Prueba otro período o limpia la búsqueda.
              </p>
              <button
                type="button"
                onClick={() => changeFilters(DEFAULT_HISTORY_FILTERS)}
                className="mt-3 min-h-11 rounded-xl border border-white/10 px-4 text-xs font-semibold text-[#E5C158]"
              >
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div
              className={`grid min-w-0 gap-3 transition-opacity duration-150 motion-reduce:transition-none ${refreshing ? "opacity-60" : ""}`}
            >
              <div
                aria-hidden="true"
                className="hidden grid-cols-[180px_minmax(0,1fr)_180px] gap-x-5 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-2 text-[10px] font-semibold uppercase tracking-wider text-gray-500 lg:grid"
              >
                <span>Orden / cliente</span>
                <span>Productos y cantidades</span>
                <span className="text-right">Total / acciones</span>
              </div>
              {sales.map((sale) => (
                <SaleHistoryRow
                  key={sale._id}
                  sale={sale}
                  expanded={expandedOrder === sale._id}
                  busy={
                    !!paymentLoading ||
                    refreshing ||
                    filters.search !== searchQuery
                  }
                  onToggle={() =>
                    setExpandedOrder(
                      expandedOrder === sale._id ? null : sale._id,
                    )
                  }
                  onPayment={(sale) => {
                    paymentOpener.current =
                      document.activeElement as HTMLElement | null;
                    setPaymentConfirm(sale);
                  }}
                  onRefund={handleOpenRefundModal}
                  onPrint={handleReprint}
                />
              ))}
            </div>
          )}
          {pageCount > 1 && (
            <nav
              aria-label="Páginas del historial"
              className="flex items-center justify-between gap-2 pt-2"
            >
              <button
                type="button"
                disabled={
                  page === 1 || refreshing || filters.search !== searchQuery
                }
                onClick={() => {
                  setPage((p) => p - 1);
                  setExpandedOrder(null);
                  resultsStart.current?.scrollIntoView({ block: "start" });
                }}
                className="min-h-11 rounded-xl border border-white/10 px-4 text-xs font-semibold text-gray-300 disabled:opacity-30"
              >
                Anterior
              </button>
              <span className="text-xs text-gray-500">
                {page} / {pageCount}
              </span>
              <button
                type="button"
                disabled={
                  page === pageCount ||
                  refreshing ||
                  filters.search !== searchQuery
                }
                onClick={() => {
                  setPage((p) => p + 1);
                  setExpandedOrder(null);
                  resultsStart.current?.scrollIntoView({ block: "start" });
                }}
                className="min-h-11 rounded-xl border border-white/10 px-4 text-xs font-semibold text-[#E5C158] disabled:opacity-30"
              >
                Siguiente
              </button>
            </nav>
          )}
        </section>
      </main>
    </div>
  );
}
