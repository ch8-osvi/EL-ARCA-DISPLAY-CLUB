"use client";
import ProductPrice from "@/components/ProductPrice";
import { useActiveExchangeRate } from "@/lib/useActiveExchangeRate";
import ProductIdentity from "@/components/ProductIdentity";
import AdminNotice, { useAdminNotice } from "@/components/AdminNotice";
import { checkAdminSession, loginAdmin } from "@/lib/auth-client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import RouteLoading from "./loading";
import Link from "next/link";
import {
  ArrowLeft,
  EyeOff,
  RotateCcw,
  ShieldAlert,
  X,
  Plus,
  Search,
} from "lucide-react";
import { sortProductsByPopularity } from "@/lib/brandUtils";
import { fuzzyMatchProduct } from "@/lib/searchUtils";

interface HiddenProduct {
  categoria?: string;
  _id?: string;
  id: string;
  marca: string;
  modelo: string;
  calidad: string;
  precio: number;
  stock: number;
  isHidden: boolean;
}

export default function OcultosPage() {
  const [exchangeRate] = useActiveExchangeRate();
  const [hiddenProducts, setHiddenProducts] = useState<HiddenProduct[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const {
    notice: toastMessage,
    show: triggerToast,
    dismiss: dismissToast,
  } = useAdminNotice();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const restoreBusy = useRef(false);

  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    void checkAdminSession().then((value) => {
      setIsAuthenticated(value);
      setCheckingSession(false);
    });
  }, []);

  const fetchHidden = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/products/hidden", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.products))
        throw new Error(
          data.error || "No se pudo verificar la lista de productos ocultos",
        );
      setHiddenProducts(sortProductsByPopularity(data.products));
      setFetchError("");
      dismissToast();
    } catch (err) {
      console.error("Error fetching hidden products:", err);
      setFetchError(
        "No se pudieron cargar los productos ocultos. La lista mostrada puede estar incompleta.",
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) fetchHidden();
  }, [isAuthenticated]);

  const filteredHiddenProducts = useMemo(() => {
    if (!searchTerm.trim()) return hiddenProducts;
    const scored = hiddenProducts
      .map((p) => {
        const { match, score } = fuzzyMatchProduct(p, searchTerm);
        if (!match) return null;
        return { product: p, score };
      })
      .filter(
        (item): item is { product: HiddenProduct; score: number } =>
          item !== null,
      );

    scored.sort((a, b) => b.score - a.score);
    return scored.map((item) => item.product);
  }, [hiddenProducts, searchTerm]);

  const handleDirectRestore = async (product: HiddenProduct) => {
    if (restoreBusy.current || fetchError) return;
    restoreBusy.current = true;
    setRestoringId(product.id);
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unhide",
          id: product.id,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setHiddenProducts((prev) => prev.filter((p) => p.id !== product.id));
        triggerToast(
          `${product.modelo}: visibilidad restaurada. Las existencias no se modificaron.`,
        );
      } else {
        triggerToast(data.error || "No se pudo restaurar el producto", true);
        if (res.status >= 500 || data.outcome === "unknown")
          setFetchError(
            "No se pudo confirmar la recuperación. Actualiza la lista para comprobar el resultado.",
          );
      }
    } catch {
      triggerToast(
        "No pudimos confirmar la recuperación. Actualiza la lista antes de reintentar.",
        true,
      );
      setFetchError(
        "Hay una recuperación pendiente de comprobar. Actualiza la lista antes de continuar.",
      );
    } finally {
      setRestoringId(null);
      restoreBusy.current = false;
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
      {/* Toast */}
      <AdminNotice notice={toastMessage} onDismiss={dismissToast} />

      {/* Simple Header */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-[#D4AF37]/15 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-[#D4AF37] hover:text-white transition-colors group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">Volver al Panel</span>
          </Link>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30">
            <EyeOff className="w-3.5 h-3.5 text-rose-400" />
            <span className="text-xs font-bold text-rose-300">
              {loading
                ? "Verificando…"
                : fetchError
                  ? "Lista sin verificar"
                  : `${hiddenProducts.length} Ocultos con existencias`}
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {fetchError && (
          <div
            role="alert"
            className="rounded-xl border border-amber-500/30 p-4 text-sm text-amber-100"
          >
            <p>{fetchError}</p>
            <button
              type="button"
              disabled={loading}
              onClick={() => void fetchHidden()}
              className="mt-2 underline"
            >
              Reintentar carga
            </button>
          </div>
        )}
        {/* Page Header */}
        <section className="glass-panel rounded-3xl p-6 sm:p-8 border border-rose-500/20 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-rose-500/5 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-300">
              <EyeOff className="w-3.5 h-3.5" />
              Archivo de Productos Ocultos
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
              Productos Ocultos y Apartados
            </h1>
            <p className="text-sm text-gray-400 max-w-xl">
              Productos apartados o pausados temporalmente del catálogo público.
              Puedes reactivarlos con un solo clic conservando su stock actual.
            </p>
          </div>
        </section>

        {/* Search Bar for Hidden Products */}
        {!loading && hiddenProducts.length > 0 && (
          <div className="relative w-full max-w-xl">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
              <Search className="w-4 h-4 text-rose-400" />
            </div>
            <input
              id="input-search-hidden"
              aria-label="Buscar productos ocultos"
              maxLength={200}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por modelo, marca o código... (ej. sansun a03, redminote11, a04e)"
              className="w-full pl-11 pr-10 py-3 bg-[#10131E] border border-rose-500/25 rounded-2xl text-white placeholder-gray-400 text-sm focus:outline-none focus:border-rose-400 focus:ring-1 focus:ring-rose-400/20 transition-all shadow-inner"
            />
            {searchTerm && (
              <button
                id="btn-clear-search-hidden"
                onClick={() => setSearchTerm("")}
                className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-white"
                title="Limpiar búsqueda"
              >
                <X className="w-4 h-4 bg-gray-800 rounded-full p-0.5" />
              </button>
            )}
          </div>
        )}

        {/* Products Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="glass-card rounded-2xl p-4 border border-rose-500/10 flex flex-col gap-3 animate-pulse min-h-[160px]"
              >
                <div className="flex items-center justify-between">
                  <div className="w-16 h-5 bg-rose-500/20 rounded-full"></div>
                  <div className="w-10 h-3 bg-white/10 rounded"></div>
                </div>
                <div className="flex-1 mt-2">
                  <div className="w-14 h-3 bg-[#D4AF37]/30 rounded block mb-2"></div>
                  <div className="w-3/4 h-5 bg-white/10 rounded"></div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/5">
                  <div className="w-16 h-5 bg-white/10 rounded-lg"></div>
                  <div className="w-12 h-5 bg-white/10 rounded"></div>
                </div>
                <div className="h-8 bg-emerald-500/10 rounded-xl w-full mt-2"></div>
              </div>
            ))}
          </div>
        ) : hiddenProducts.length === 0 &&
          fetchError ? null : hiddenProducts.length === 0 ? (
          <div className="glass-panel rounded-3xl py-20 px-6 text-center space-y-4 border border-white/10">
            <div className="w-16 h-16 rounded-2xl bg-[#171B2B] border border-white/10 flex items-center justify-center mx-auto text-gray-500">
              <EyeOff className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-bold text-white">
              Sin ocultos con existencias
            </h3>
            <p className="text-gray-400 text-sm">
              No hay productos ocultos con existencias. Los agotados se revisan
              en Inventario.
            </p>
          </div>
        ) : filteredHiddenProducts.length === 0 ? (
          <div className="glass-panel rounded-3xl py-14 px-6 text-center space-y-3 border border-white/10 max-w-md mx-auto">
            <h3 className="text-base font-bold text-white">
              No hay coincidencias
            </h3>
            <p className="text-gray-400 text-xs">
              No se encontraron productos ocultos para "{searchTerm}".
            </p>
            <button
              onClick={() => setSearchTerm("")}
              className="px-4 py-2 rounded-xl bg-[#171B2B] text-rose-300 border border-rose-500/30 text-xs font-bold"
            >
              Limpiar búsqueda
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {filteredHiddenProducts.map((product) => (
              <div
                key={product.id}
                className="glass-card rounded-2xl p-4 border border-rose-500/20 flex flex-col gap-3"
              >
                {/* Hidden badge */}
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                    <EyeOff className="w-2.5 h-2.5" />
                    Oculto
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono">
                    {product.id}
                  </span>
                </div>

                {/* Brand */}
                <div>
                  <span className="text-[10px] font-extrabold tracking-widest text-[#D4AF37] uppercase block">
                    {product.marca}
                  </span>
                  <ProductIdentity
                    model={product.modelo}
                    category={product.categoria}
                    className="mt-1"
                    titleClassName="text-sm"
                  />
                </div>

                {/* Quality, Stock & Price */}
                <div className="flex items-center justify-between mt-auto pt-2 border-t border-white/5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] bg-[#171B2B] text-gray-300 px-2 py-0.5 rounded-lg border border-white/10 font-semibold">
                      {product.calidad}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                        product.stock > 0
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      }`}
                    >
                      {product.stock > 0 ? `${product.stock} uds` : "0 uds"}
                    </span>
                  </div>
                </div>

                <ProductPrice
                  priceUSD={product.precio}
                  exchangeRate={exchangeRate}
                  primaryCurrency="USD"
                  compact
                />

                {/* Actions */}
                <div className="flex gap-2">
                  <button
                    onClick={() => handleDirectRestore(product)}
                    disabled={restoringId !== null || !!fetchError}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all hover:scale-[1.02] disabled:opacity-50"
                  >
                    <RotateCcw
                      className={`w-3.5 h-3.5 ${restoringId === product.id ? "animate-spin" : ""}`}
                    />
                    {restoringId === product.id
                      ? "Reactivando..."
                      : "Reactivar en Catálogo"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-white/10 bg-[#06070B] py-6 mt-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="text-xs text-gray-500">
            EL ARCA <span className="text-[#D4AF37]">DISPLAY CLUB</span> — Panel
            de Administración
          </span>
        </div>
      </footer>
    </div>
  );
}
