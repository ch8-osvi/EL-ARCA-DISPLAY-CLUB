"use client";
import OperationRecoveryNotice from "@/components/OperationRecoveryNotice";
import { requestOperation } from "@/lib/pendingOperation";

import { getQualityBadgeClass } from "@/lib/productBadges";
import SlidingSegment from "@/components/SlidingSegment";
import RouteLoading from "./loading";
import { useWhatsAppPhone } from "@/lib/useWhatsAppPhone";
import { checkAdminSession, loginAdmin } from "@/lib/auth-client";

import { useActiveExchangeRate } from "@/lib/useActiveExchangeRate";
import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Printer,
  CheckCircle2,
  ShieldAlert,
  Banknote,
  Layers,
} from "lucide-react";
import BrandFilter from "@/components/BrandFilter";
import ProductPrice from "@/components/ProductPrice";
import ProductIdentity from "@/components/ProductIdentity";
import CategoryFilter from "@/components/CategoryFilter";
import PosCheckoutControls from "@/components/PosCheckoutControls";
import SaleReceiptSender from "@/components/SaleReceiptSender";
import { customerPhone } from "@/lib/saleReceipt";
import { productCategory, type ProductCategory } from "@/lib/categories";
import { Product } from "@/lib/types";
import {
  TicketContent,
  printTicket,
  printViaBluetooth,
  printViaUsb,
} from "@/components/PrintTicket";
import {
  getBrandCounts,
  getSortedBrands,
  matchBrandFilter,
  sortProductsByPopularity,
} from "@/lib/brandUtils";
import { fuzzyMatchProduct, roundCupPrice } from "@/lib/searchUtils";

interface CartItem {
  imageId?: string | null;
  categoria?: ProductCategory;
  productId: string;
  marca: string;
  modelo: string;
  calidad: string;
  qty: number;
  precioUSD: number;
  stockAvailable: number;
}

export default function PosPage() {
  const businessPhone = useWhatsAppPhone();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [catalogError, setCatalogError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const catalogRequest = useRef(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedBrand, setSelectedBrand] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState<
    ProductCategory | "ALL"
  >("ALL");
  const changeCategory = (value: ProductCategory | "ALL") => {
    setSelectedCategory(value);
    setSelectedBrand("ALL");
  };

  // Cart State
  const [cart, setCart] = useState<CartItem[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const productsLoaded = useRef(false);
  const checkoutBusy = useRef(false);
  const [currency, setCurrency] = useState<"USD" | "CUP">("USD");
  const [exchangeRate, setExchangeRate] = useActiveExchangeRate();
  const [isEditingRate, setIsEditingRate] = useState(false);
  const [tempRate, setTempRate] = useState<string>("");
  const [savingRate, setSavingRate] = useState(false);
  const rateBusy = useRef(false);
  const [isPaid, setIsPaid] = useState(true);
  const [notes, setNotes] = useState("");
  const [copies, setCopies] = useState<number>(1);
  const [printMode, setPrintMode] = useState<"bluetooth" | "usb" | "system">(
    "bluetooth",
  );

  // Status & Modal states
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [toastMessage, setToastMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);
  const [completedOrder, setCompletedOrder] = useState<any | null>(null);

  const triggerToast = (text: string, isError = false) => {
    setToastMessage({ text, isError });
    setTimeout(() => setToastMessage(null), 4500);
  };

  // Auth check
  useEffect(() => {
    void checkAdminSession().then((value) => {
      setIsAuthenticated(value);
      setCheckingSession(false);
    });
  }, []);

  // Fetch products & exchange rate
  const fetchProductsAndRate = async (refreshRate = false) => {
    const request = ++catalogRequest.current;
    setRefreshing(true);
    if (refreshRate) window.dispatchEvent(new Event("exchange-rate-changed"));
    if (!productsLoaded.current) setLoading(true);
    try {
      const prodRes = await fetch("/api/products", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const prodData = await prodRes.json();
      if (!prodRes.ok || !prodData.success || !Array.isArray(prodData.products))
        throw new Error("No se pudo verificar el catálogo");
      if (request === catalogRequest.current) {
        setProducts(prodData.products);
        productsLoaded.current = true;
        setCatalogError("");
      }
    } catch (err) {
      console.error("Error fetching POS data:", err);
      if (request === catalogRequest.current)
        setCatalogError(
          productsLoaded.current
            ? "No se pudo actualizar el catálogo. Los precios y existencias mostrados pueden estar desactualizados."
            : "No se pudo cargar el catálogo. Reintenta para consultar las existencias.",
        );
    } finally {
      if (request === catalogRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchProductsAndRate();
    }
  }, [isAuthenticated]);

  // Save exchange rate update
  const handleSaveRate = async () => {
    if (rateBusy.current) return;
    const num = Number(tempRate);
    if (!Number.isFinite(num) || num < 1) {
      triggerToast("Ingresa una tasa válida mayor a 0", true);
      return;
    }

    rateBusy.current = true;
    setSavingRate(true);
    try {
      const response = await fetch("/api/exchange-rate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rate: num }),
        signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok || !data.success)
        throw new Error(data.error || "No se pudo guardar la tasa");
      setExchangeRate(data.rate);
      setIsEditingRate(false);
      window.dispatchEvent(new Event("exchange-rate-changed"));
      try {
        localStorage.setItem("el_arca_rate_updated", String(Date.now()));
      } catch {}
      triggerToast("Tasa CUP guardada: " + data.rate);
    } catch (err) {
      triggerToast(
        err instanceof Error ? err.message : "Error guardando tasa",
        true,
      );
    } finally {
      rateBusy.current = false;
      setSavingRate(false);
    }
  };

  // Available products with stock > 0
  const allAvailableProducts = useMemo(() => {
    return products.filter((p) => p.stock > 0);
  }, [products]);
  const availableProducts = useMemo(
    () =>
      allAvailableProducts.filter(
        (p) =>
          selectedCategory === "ALL" ||
          productCategory(p.categoria) === selectedCategory,
      ),
    [allAvailableProducts, selectedCategory],
  );

  // Brand frequencies (most products first)
  const brandCounts = useMemo(() => {
    return getBrandCounts(availableProducts);
  }, [availableProducts]);

  // Brand list sorted by frequency (majority of models first)
  const brands = useMemo(() => {
    return ["ALL", ...getSortedBrands(availableProducts)];
  }, [availableProducts]);

  // Filtered & Sorted products with Intelligent Fuzzy Search
  const filteredProducts = useMemo(() => {
    const scoredList = availableProducts
      .map((p) => {
        if (!matchBrandFilter(p.marca, selectedBrand)) {
          return null;
        }
        if (searchTerm.trim() !== "") {
          const { match, score } = fuzzyMatchProduct(p, searchTerm);
          if (!match) return null;
          return { product: p, score };
        }
        return { product: p, score: 0 };
      })
      .filter(
        (item): item is { product: Product; score: number } => item !== null,
      );

    if (searchTerm.trim() !== "") {
      scoredList.sort((a, b) => b.score - a.score);
      return scoredList.map((item) => item.product);
    }

    return sortProductsByPopularity(
      scoredList.map((item) => item.product),
      brandCounts,
    );
  }, [availableProducts, selectedBrand, searchTerm, brandCounts]);

  // Cart operations
  const addToCart = (product: Product) => {
    if (checkoutBusy.current) return;
    if (product.stock <= 0) {
      triggerToast(`Sin stock para ${product.modelo}`, true);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          triggerToast(`Stock máximo alcanzado (${product.stock} uds)`, true);
          return prev;
        }
        return prev.map((item) =>
          item.productId === product.id ? { ...item, qty: item.qty + 1 } : item,
        );
      } else {
        return [
          ...prev,
          {
            productId: product.id,
            imageId: product.imageId,
            marca: product.marca,
            modelo: product.modelo,
            calidad: product.calidad,
            categoria: productCategory(product.categoria),
            qty: 1,
            precioUSD: product.precio,
            stockAvailable: product.stock,
          },
        ];
      }
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    if (checkoutBusy.current) return;
    setCart(
      (prev) =>
        prev
          .map((item) => {
            if (item.productId === productId) {
              const newQty = item.qty + delta;
              if (newQty > item.stockAvailable) {
                triggerToast(
                  `Stock disponible: ${item.stockAvailable} uds`,
                  true,
                );
                return item;
              }
              return newQty > 0 ? { ...item, qty: newQty } : null;
            }
            return item;
          })
          .filter(Boolean) as CartItem[],
    );
  };

  const removeFromCart = (productId: string) => {
    if (checkoutBusy.current) return;
    setCart((prev) => prev.filter((item) => item.productId !== productId));
  };

  const resetCart = () => {
    setCart([]);
    setClientName("");
    setClientPhone("");
    setNotes("");
  };
  const clearCart = () => {
    if (!checkoutBusy.current) resetCart();
  };

  // Calculations
  const subtotalUSD = useMemo(() => {
    return Number(
      cart
        .reduce(
          (acc, item) => acc + Number((item.precioUSD * item.qty).toFixed(2)),
          0,
        )
        .toFixed(2),
    );
  }, [cart]);

  const totalUSD = subtotalUSD;
  const totalCUP = useMemo(() => {
    return roundCupPrice(subtotalUSD, exchangeRate);
  }, [subtotalUSD, exchangeRate]);

  const totalItemsCount = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.qty, 0);
  }, [cart]);

  // Print helper supporting Bluetooth, USB and System
  const executePrintTicket = async (orderData: any) => {
    const ticketData = {
      businessPhone,
      orderNumber: orderData.orderNumber,
      clientName: orderData.clientName,
      items: orderData.items,
      currency: orderData.currency,
      exchangeRate: orderData.exchangeRate,
      subtotalUSD: orderData.subtotalUSD,
      totalUSD: orderData.totalUSD,
      totalCUP: orderData.totalCUP,
      paid: orderData.paid,
      notes: orderData.notes,
      createdAt: orderData.createdAt,
    };

    if (printMode === "bluetooth") {
      triggerToast("Buscando impresora Bluetooth...");
      const res = await printViaBluetooth(ticketData, copies);
      if (res.success) {
        triggerToast("¡Ticket impreso por Bluetooth exitosamente!");
      } else {
        triggerToast(
          res.error || "Error en Bluetooth, usando ventana de impresión...",
          true,
        );
        printTicket(ticketData, copies);
      }
    } else if (printMode === "usb") {
      triggerToast("Conectando a puerto USB/Serial...");
      const res = await printViaUsb(ticketData, copies);
      if (res.success) {
        triggerToast("¡Ticket impreso por USB exitosamente!");
      } else {
        triggerToast(
          res.error || "Error en USB, usando ventana de impresión...",
          true,
        );
        printTicket(ticketData, copies);
      }
    } else {
      printTicket(ticketData, copies);
    }
  };

  // Submit Order
  const handleCheckout = async (autoPrint = false) => {
    if (isSubmitting || checkoutBusy.current) return;
    if (cart.length === 0) {
      triggerToast("El carrito está vacío", true);
      return;
    }

    if (!exchangeRate) {
      triggerToast(
        "No hay una tasa activa disponible. Configúrala antes de facturar.",
        true,
      );
      return;
    }
    let normalizedPhone = "";
    try {
      normalizedPhone = customerPhone(clientPhone);
    } catch (error) {
      triggerToast(
        error instanceof Error ? error.message : "WhatsApp inválido",
        true,
      );
      return;
    }
    checkoutBusy.current = true;
    setIsSubmitting(true);
    try {
      const payload = {
        action: "create",
        clientName,
        clientPhone: normalizedPhone,
        items: cart,
        currency,
        exchangeRate: exchangeRate,
        paid: isPaid,
        notes,
      };

      const res = await requestOperation("sale", payload);

      const data = await res.json();
      if (!res.ok || !data.success) {
        triggerToast(data.error || "Error al procesar la venta", true);
        setIsSubmitting(false);
        return;
      }

      const orderData = data.sale;
      setCompletedOrder(orderData);
      triggerToast(`¡Venta #${orderData.orderNumber} registrada con éxito!`);

      // Refresh product stock list in background
      fetchProductsAndRate(true);

      // Print ticket if requested
      if (autoPrint) {
        setTimeout(() => {
          executePrintTicket(orderData);
        }, 200);
      }

      // Reset cart
      resetCart();
    } catch (err) {
      console.error("Error during checkout:", err);
      triggerToast(
        "No pudimos confirmar la venta. Revisa el historial o reintenta con la misma orden; antes de cambiarla o salir, comprueba si ya fue registrada.",
        true,
      );
    } finally {
      checkoutBusy.current = false;
      setIsSubmitting(false);
    }
  };

  if (checkingSession) return <RouteLoading />;

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#090A0F] text-white flex flex-col justify-center items-center p-4">
        <div className="glass-panel rounded-3xl p-8 border border-rose-500/30 space-y-4 text-center max-w-sm">
          <ShieldAlert className="w-12 h-12 text-rose-400 mx-auto" />
          <h1 className="text-xl font-extrabold text-white">Acceso Denegado</h1>
          <p className="text-sm text-gray-400">
            Debes iniciar sesión en el panel de administración primero.
          </p>
          <Link
            href="/admin"
            className="block px-5 py-2.5 rounded-xl gold-gradient-bg text-black font-extrabold text-sm text-center shadow-gold-glow"
          >
            Ir al Panel Admin
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090A0F] text-white flex flex-col w-full overflow-x-hidden">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-[100] glass-panel px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce border ${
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

      {/* Hidden Ticket Container for direct printing */}
      <div style={{ display: "none" }}>
        {exchangeRate !== null && (
          <TicketContent
            businessPhone={businessPhone}
            orderNumber={completedOrder?.orderNumber || "PREVIEW"}
            clientName={
              clientName || completedOrder?.clientName || "Consumidor Final"
            }
            items={
              cart.length > 0
                ? cart.map((i) => ({ ...i, subtotalUSD: i.precioUSD * i.qty }))
                : completedOrder?.items || []
            }
            currency={currency}
            exchangeRate={exchangeRate}
            subtotalUSD={subtotalUSD || completedOrder?.subtotalUSD || 0}
            totalUSD={totalUSD || completedOrder?.totalUSD || 0}
            totalCUP={totalCUP || completedOrder?.totalCUP || 0}
            paid={isPaid}
            notes={notes}
            createdAt={completedOrder?.createdAt || new Date()}
          />
        )}
      </div>

      {/* POS Top Navbar */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-[#D4AF37]/20 backdrop-blur-xl bg-[#090A0F]/90">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-20 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-4 shrink-0 min-w-0">
            <Link
              href="/admin"
              className="p-1 sm:p-2 -ml-1 flex items-center gap-1.5 text-[#D4AF37] hover:text-white transition-colors group shrink-0"
              title="Volver al Panel Admin"
            >
              <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
              <span className="text-sm font-bold hidden md:inline">
                Panel Admin
              </span>
            </Link>
            <div className="h-6 w-px bg-white/10 hidden md:block" />
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl gold-gradient-bg p-[1px] hidden xs:flex items-center justify-center shadow-gold-glow shrink-0">
                <div className="w-full h-full bg-[#10131E] rounded-[11px] flex items-center justify-center">
                  <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#D4AF37]" />
                </div>
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-white leading-tight truncate">
                  <span className="hidden sm:inline">Punto de Venta </span>
                  <span className="gold-gradient-text">POS</span>
                </h1>
                <p className="text-[10px] text-gray-400 hidden lg:block">
                  Control de Caja & Facturación
                </p>
              </div>
            </div>
          </div>

          {/* Quick links & Exchange rate pill */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Live Currency Selector [ USD | CUP ] */}
            <SlidingSegment
              value={currency}
              label="Moneda de los precios y de la orden"
              compact
              disabled={isSubmitting}
              options={[
                { value: "USD", label: "USD", id: "btn-pos-currency-usd" },
                { value: "CUP", label: "CUP", id: "btn-pos-currency-cup" },
              ]}
              onChange={setCurrency}
              className="w-28 border-[#D4AF37]/30"
            />

            {/* Exchange Rate Badge */}
            <div className="flex items-center bg-[#10131E] border border-[#D4AF37]/30 rounded-xl px-2 sm:px-3 py-1 sm:py-1.5 gap-1.5 sm:gap-2">
              <Banknote className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400 shrink-0" />
              {!isEditingRate ? (
                <button
                  type="button"
                  aria-label="Editar tasa CUP"
                  onClick={() => {
                    setTempRate(exchangeRate?.toString() || "");
                    setIsEditingRate(true);
                  }}
                  className="cursor-pointer flex items-center gap-1 text-[11px] sm:text-xs"
                  title="Clic para modificar tasa CUP"
                >
                  <span className="text-gray-400 text-[10px] hidden md:inline">
                    1 USD =
                  </span>
                  <span className="font-extrabold text-emerald-300 underline decoration-dotted whitespace-nowrap">
                    {exchangeRate ? `${exchangeRate} CUP` : "Sin tasa"}
                  </span>
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    aria-label="Nueva tasa CUP por USD"
                    min={1}
                    disabled={savingRate}
                    value={tempRate}
                    onChange={(e) => setTempRate(e.target.value)}
                    className="w-14 sm:w-16 px-1 py-0.5 bg-black/50 border border-emerald-500/50 rounded text-xs text-white text-center focus:outline-none"
                    autoFocus
                  />
                  <button
                    disabled={savingRate}
                    aria-label="Guardar tasa CUP"
                    onClick={handleSaveRate}
                    className="px-1.5 sm:px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-black font-bold text-[10px] rounded"
                  >
                    {savingRate ? "…" : "OK"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main 2-Column POS Layout */}
      <OperationRecoveryNotice
        kind="sale"
        onRecovered={(data) => {
          if (data.sale) setCompletedOrder(data.sale);
          resetCart();
          void fetchProductsAndRate(true);
        }}
      />
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 min-w-0">
        {/* Left Column: Product Selection & Catalog (7 Cols) */}
        <section className="lg:col-span-7 flex flex-col space-y-4 min-w-0">
          {(catalogError || !exchangeRate) && (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100"
            >
              {catalogError && <p>{catalogError}</p>}
              {!exchangeRate && (
                <p>
                  La tasa activa aún no está disponible. Verifícala o
                  configúrala antes de facturar.
                </p>
              )}
              <button
                type="button"
                disabled={refreshing}
                onClick={() => void fetchProductsAndRate(true)}
                className="mt-2 underline disabled:opacity-50"
              >
                {refreshing ? "Verificando…" : "Reintentar catálogo y tasa"}
              </button>
            </div>
          )}
          <CategoryFilter
            loading={loading}
            products={allAvailableProducts}
            value={selectedCategory}
            onChange={changeCategory}
          />
          {/* Search & Brand Filter */}
          <div className="glass-panel rounded-2xl p-4 border border-white/10 space-y-3 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-3.5" />
              <input
                type="text"
                aria-label="Buscar productos para la venta"
                maxLength={200}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por modelo, repuesto o calidad (ej. A55, InCell, Samsung)..."
                className="w-full pl-10 pr-4 py-2.5 bg-[#10131E] border border-white/10 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-[#D4AF37] transition-all"
              />
            </div>

            {/* Brand Chips */}
            <BrandFilter
              brands={brands.filter((b) => b !== "ALL")}
              selectedBrand={selectedBrand}
              onBrandSelect={setSelectedBrand}
              brandCounts={brandCounts}
              totalCount={availableProducts.length}
            />
          </div>

          {/* Product Cards Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 content-start auto-rows-max h-[520px] sm:h-[540px] lg:h-[560px] max-h-[580px] overflow-hidden pr-2 pb-4">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="glass-card rounded-2xl p-4 border border-white/5 flex flex-col justify-between min-h-[135px] animate-pulse"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="w-16 h-5 bg-white/10 rounded-md"></div>
                      <div className="w-12 h-5 bg-white/10 rounded-md"></div>
                    </div>
                    <div className="w-3/4 h-5 bg-white/10 rounded mt-1"></div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="w-14 h-3 bg-white/10 rounded mb-1"></div>
                      <div className="w-20 h-5 bg-white/10 rounded mb-1"></div>
                      <div className="w-16 h-3 bg-white/10 rounded"></div>
                    </div>
                    <div className="w-20 h-8 bg-white/10 rounded-xl"></div>
                  </div>
                </div>
              ))}
            </div>
          ) : catalogError &&
            !productsLoaded.current ? null : filteredProducts.length === 0 ? (
            <div className="glass-panel rounded-2xl p-12 text-center space-y-2 border border-white/10">
              <Layers className="w-8 h-8 text-gray-500 mx-auto" />
              <p className="text-gray-300 font-bold text-sm">
                No se encontraron productos con stock
              </p>
              <p className="text-xs text-gray-500">
                Verifica la búsqueda o agrega más stock desde el módulo de
                Inventario.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 content-start auto-rows-max h-[520px] sm:h-[540px] lg:h-[560px] max-h-[580px] overflow-y-auto pr-2 pb-4">
              {filteredProducts.map((prod) => {
                const inCart = cart.find((c) => c.productId === prod.id);
                const availableAfterCart =
                  prod.stock - (inCart ? inCart.qty : 0);
                return (
                  <div
                    key={prod.id}
                    className={`glass-card rounded-2xl p-4 border transition-all duration-200 flex flex-col justify-between min-h-[135px] ${
                      inCart
                        ? "border-[#D4AF37]/50 bg-[#121626]"
                        : "border-white/10 hover:border-white/20"
                    }`}
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-[10px] font-bold text-[#E5C158] uppercase px-2 py-0.5 rounded-md bg-[#10131E] border border-white/10">
                          {prod.marca}
                        </span>
                        <span
                          className={`max-w-full rounded-md px-2 py-0.5 text-[10px] font-semibold [overflow-wrap:anywhere] ${getQualityBadgeClass(prod.calidad)}`}
                        >
                          {prod.calidad}
                        </span>
                      </div>
                      <ProductIdentity
                        model={prod.modelo}
                        imageId={prod.imageId}
                        category={prod.categoria}
                        titleClassName="text-sm"
                      />
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-white/5">
                      <span className="text-[10px] text-gray-400 block mb-1.5">
                        Stock:{" "}
                        <strong className="text-gray-200">
                          {availableAfterCart}
                        </strong>
                      </span>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <ProductPrice
                          priceUSD={prod.precio}
                          exchangeRate={exchangeRate}
                          primaryCurrency={currency}
                          compact
                          inlineAction
                        />

                        <button
                          onClick={() => addToCart(prod)}
                          disabled={isSubmitting || availableAfterCart <= 0}
                          className={`ml-auto shrink-0 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                            availableAfterCart <= 0
                              ? "bg-gray-800 text-gray-500 cursor-not-allowed"
                              : "gold-gradient-bg text-black shadow-gold-glow hover:scale-105 active:scale-95"
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5 stroke-[3]" />
                          <span>
                            {inCart ? `Agregar (${inCart.qty})` : "Vender"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Active Cart & Checkout (5 Cols) */}
        <section className="min-w-0 w-full max-w-2xl justify-self-center lg:col-span-5">
          <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-[#D4AF37]/30 space-y-3 lg:sticky lg:top-24">
            {completedOrder && (
              <div className="space-y-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" />
                      Venta registrada
                    </p>
                    <p className="mt-1 text-lg font-extrabold text-white">
                      Orden #{completedOrder.orderNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCompletedOrder(null)}
                    className="rounded-lg px-2 py-1 text-xs text-gray-400 hover:bg-white/5 hover:text-white"
                  >
                    Ocultar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => executePrintTicket(completedOrder)}
                  className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-gray-200 hover:bg-white/5"
                >
                  <Printer className="h-4 w-4" />
                  Reimprimir esta orden
                </button>
                <SaleReceiptSender
                  key={completedOrder._id}
                  saleId={completedOrder._id}
                  initialPhone={completedOrder.clientPhone}
                />
              </div>
            )}
            {/* Cart Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5 text-[#D4AF37]" />
                <h2 className="text-base font-bold text-white">Orden Actual</h2>
                <span className="px-2 py-0.5 rounded-full bg-[#E5C158]/20 text-[#E5C158] font-extrabold text-xs">
                  {totalItemsCount}
                </span>
              </div>
              {cart.length > 0 && (
                <button
                  onClick={clearCart}
                  disabled={isSubmitting}
                  className="text-xs text-rose-400 hover:text-rose-300 font-semibold transition-colors flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Vaciar
                </button>
              )}
            </div>

            {/* Cart Item List */}
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {cart.length === 0 ? (
                <div className="py-4 text-center space-y-1.5">
                  <ShoppingCart className="w-8 h-8 text-gray-600 mx-auto" />
                  <p className="text-xs text-gray-400">
                    Selecciona repuestos para iniciar la venta
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.productId}
                    className="p-3 rounded-xl bg-[#10131E] border border-white/5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-bold text-[#D4AF37] uppercase">
                          {item.marca}
                        </span>
                        <span className="text-[9px] text-gray-400">
                          {item.calidad}
                        </span>
                      </div>
                      <ProductIdentity
                        model={item.modelo}
                        imageId={item.imageId}
                        category={item.categoria}
                        as="h4"
                        titleClassName="text-xs"
                      />
                      <span className="text-xs font-extrabold text-[#F3E0A9]">
                        ${(item.precioUSD * item.qty).toFixed(2)}{" "}
                        <span className="text-[10px] text-gray-500 font-normal">
                          (${item.precioUSD} c/u)
                        </span>
                      </span>
                    </div>

                    {/* Qty Controls */}
                    <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-lg p-1">
                      <button
                        onClick={() => updateCartQty(item.productId, -1)}
                        disabled={isSubmitting}
                        aria-label={`Quitar una unidad de ${item.modelo}`}
                        className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-bold text-white">
                        {item.qty}
                      </span>
                      <button
                        onClick={() => updateCartQty(item.productId, 1)}
                        disabled={isSubmitting}
                        aria-label={`Añadir una unidad de ${item.modelo}`}
                        className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>

                    <button
                      onClick={() => removeFromCart(item.productId)}
                      disabled={isSubmitting}
                      className="text-gray-500 hover:text-rose-400 p-1"
                      title="Eliminar de la orden"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <PosCheckoutControls
              value={{
                clientName,
                clientPhone,
                currency,
                paid: isPaid,
                notes,
                copies,
                printMode,
              }}
              onChange={(patch) => {
                if (patch.clientName !== undefined)
                  setClientName(patch.clientName);
                if (patch.clientPhone !== undefined)
                  setClientPhone(patch.clientPhone);
                if (patch.currency !== undefined) setCurrency(patch.currency);
                if (patch.paid !== undefined) setIsPaid(patch.paid);
                if (patch.notes !== undefined) setNotes(patch.notes);
                if (patch.copies !== undefined) setCopies(patch.copies);
                if (patch.printMode !== undefined)
                  setPrintMode(patch.printMode);
              }}
              subtotalUSD={subtotalUSD}
              totalCUP={totalCUP}
              rate={exchangeRate}
              itemCount={totalItemsCount}
              submitting={isSubmitting}
              onCheckout={handleCheckout}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
