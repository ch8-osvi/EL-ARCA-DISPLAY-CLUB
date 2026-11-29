"use client";
import OperationRecoveryNotice from "@/components/OperationRecoveryNotice";
import { requestOperation } from "@/lib/pendingOperation";

import { getQualityBadgeClass } from "@/lib/productBadges";
import SlidingSegment from "@/components/SlidingSegment";
import RouteLoading from "./loading";
import AdminDialog from "@/components/AdminDialog";
import { checkAdminSession, loginAdmin } from "@/lib/auth-client";

import { useActiveExchangeRate } from "@/lib/useActiveExchangeRate";
import React, { useState, useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Boxes,
  Search,
  Plus,
  History,
  CheckCircle2,
  X,
  ShieldAlert,
  ArrowUpRight,
  ArrowDownRight,
  AlertOctagon,
  RotateCcw,
  Trash2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import BrandFilter from "@/components/BrandFilter";
import ProductPrice from "@/components/ProductPrice";
import ProductIdentity from "@/components/ProductIdentity";
import ProductImageEditor from "@/components/ProductImageEditor";
import CategoryFilter from "@/components/CategoryFilter";
import {
  CATEGORIES,
  productCategory,
  productQuality,
  productFormDefaults,
  type ProductCategory,
} from "@/lib/categories";
import { Product } from "@/lib/types";
import {
  getBrandCounts,
  getSortedBrands,
  matchBrandFilter,
  sortProductsByPopularity,
} from "@/lib/brandUtils";
import { fuzzyMatchProduct } from "@/lib/searchUtils";

interface ProductWithHidden extends Product {
  isHidden?: boolean;
}

interface StockHistoryRecord {
  _id: string;
  productId: string;
  productName: string;
  type: "entrada" | "salida" | "merma" | "retirado";
  qty: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdAt: string;
}

const INVENTORY_BATCH_SIZE = 40;

export default function InventoryPage() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [products, setProducts] = useState<ProductWithHidden[]>([]);
  const [mermas, setMermas] = useState<StockHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const inventoryLoaded = useRef(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLButtonElement>(null);
  const pendingKeyboardIndex = useRef<number | null>(null);
  const [resultWindow, setResultWindow] = useState({
    key: "",
    count: INVENTORY_BATCH_SIZE,
  });
  const addFormRef = useRef<HTMLFormElement>(null);
  const editFormRef = useRef<HTMLFormElement>(null);
  const adjustFormRef = useRef<HTMLFormElement>(null);
  const [currentView, setCurrentView] = useState<"STOCK" | "MERMAS">("STOCK");
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStock, setFilterStock] = useState<"ALL" | "AVAILABLE" | "OUT">(
    "ALL",
  );
  const [selectedBrand, setSelectedBrand] = useState("ALL");
  const [selectedCategory, setSelectedCategory] = useState<
    ProductCategory | "ALL"
  >("ALL");
  const changeCategory = (value: ProductCategory | "ALL") => {
    setSelectedCategory(value);
    setSelectedBrand("ALL");
  };
  const [exchangeRate, setExchangeRate] = useActiveExchangeRate();

  // Add Product Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCategory, setNewCategory] = useState<ProductCategory>("DISPLAY");
  const [newMarca, setNewMarca] = useState("");
  const [newModelo, setNewModelo] = useState("");
  const [newCalidadSelect, setNewCalidadSelect] = useState(
    productFormDefaults("DISPLAY").quality,
  );
  const [newCalidadCustom, setNewCalidadCustom] = useState("");
  const [newPrecio, setNewPrecio] = useState("");
  const [newStock, setNewStock] = useState("1");
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [newImageId, setNewImageId] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);

  // Edit Product Modal State
  const [editingProduct, setEditingProduct] =
    useState<ProductWithHidden | null>(null);
  const [editCategory, setEditCategory] = useState<ProductCategory>("DISPLAY");
  const [editMarca, setEditMarca] = useState("");
  const [editModelo, setEditModelo] = useState("");
  const [editCalidadSelect, setEditCalidadSelect] = useState(
    productFormDefaults("DISPLAY").quality,
  );
  const [editCalidadCustom, setEditCalidadCustom] = useState("");
  const [editPrecio, setEditPrecio] = useState("");
  const [editStock, setEditStock] = useState("");
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editImageId, setEditImageId] = useState<string | null>(null);

  // Add Stock Modal
  const [adjustModal, setAdjustModal] = useState<{
    open: boolean;
    product: ProductWithHidden | null;
  }>({ open: false, product: null });
  const [addQty, setAddQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState(
    "Entrada de stock proveedor",
  );
  const [adjustLoading, setAdjustLoading] = useState(false);

  // Movement History Modal
  const [historyModal, setHistoryModal] = useState<{
    open: boolean;
    product: ProductWithHidden | null;
    records: StockHistoryRecord[];
    loading: boolean;
  }>({ open: false, product: null, records: [], loading: false });
  const [historyError, setHistoryError] = useState("");
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyHasMore, setHistoryHasMore] = useState(false);
  const historyRetryAppend = useRef(false);
  const historyRequest = useRef(0);
  const closeHistory = () => {
    historyRequest.current++;
    setHistoryModal({
      open: false,
      product: null,
      records: [],
      loading: false,
    });
    setHistoryError("");
    setHistoryCursor(null);
    setHistoryHasMore(false);
  };

  // Delete Confirm Modal
  const [deleteConfirmModal, setDeleteConfirmModal] = useState<{
    open: boolean;
    product: ProductWithHidden | null;
    isDeleting: boolean;
  }>({ open: false, product: null, isDeleting: false });

  const [toastMessage, setToastMessage] = useState<{
    text: string;
    isError?: boolean;
  } | null>(null);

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

  const [inventoryError, setInventoryError] = useState("");
  const [mermasError, setMermasError] = useState("");
  const [mermasLoaded, setMermasLoaded] = useState(false);
  const inventoryVersion = useRef(0);
  const mermaVersion = useRef(0);
  const fetchMermas = async () => {
    const version = ++mermaVersion.current;
    try {
      const response = await fetch("/api/stock?type=merma", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.mermas))
        throw new Error("No se pudieron verificar las mermas.");
      if (version !== mermaVersion.current) return;
      setMermas(data.mermas);
      setMermasLoaded(true);
      setMermasError("");
    } catch {
      if (version === mermaVersion.current)
        setMermasError(
          "No se pudieron verificar las mermas. Los valores anteriores pueden estar desactualizados.",
        );
    }
  };
  const fetchInventory = async () => {
    const version = ++inventoryVersion.current;
    if (!inventoryLoaded.current) setLoading(true);
    // An unrelated stalled request must never hold back valid stock.
    void fetchMermas();
    try {
      const response = await fetch("/api/stock", {
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok || !data.success || !Array.isArray(data.products))
        throw new Error("Inventario inválido");
      if (version !== inventoryVersion.current) return;
      setProducts(data.products);
      inventoryLoaded.current = true;
      setInventoryError("");
    } catch {
      if (version === inventoryVersion.current)
        setInventoryError(
          "No se pudo verificar el inventario. Los valores anteriores pueden estar desactualizados.",
        );
    } finally {
      if (version === inventoryVersion.current) setLoading(false);
    }
  };
  useEffect(
    () => () => {
      inventoryVersion.current++;
      mermaVersion.current++;
    },
    [],
  );

  // Apply the database-confirmed snapshot, including updatedAt for the next edit.
  // Keep all other cards mounted, together with filters and the scroll position.
  const applySavedProduct = (product: ProductWithHidden | undefined) => {
    if (!product?.id) {
      void fetchInventory();
      return;
    }
    const saved = { ...product, calidad: productQuality(product.calidad) };
    setProducts((previous) =>
      previous.some((p) => p.id === saved.id)
        ? previous.map((p) => (p.id === saved.id ? saved : p))
        : [...previous, saved],
    );
  };

  const modalOpen =
    showAddModal ||
    !!editingProduct ||
    adjustModal.open ||
    historyModal.open ||
    deleteConfirmModal.open;
  const mutationPending =
    isSubmittingAdd ||
    isSubmittingEdit ||
    adjustLoading ||
    deleteConfirmModal.isDeleting;
  useEffect(() => {
    // AdminDialog owns focus for the forms; only history uses this overlay.
    if (!historyModal.open) return;
    const previous = document.activeElement;
    return () => {
      requestAnimationFrame(() => {
        if (previous instanceof HTMLElement && previous.isConnected)
          previous.focus({ preventScroll: true });
        else searchRef.current?.focus({ preventScroll: true });
      });
    };
  }, [historyModal.open]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.repeat) return;
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key === "F2"
      ) {
        event.preventDefault();
        if (!modalOpen) {
          setCurrentView("STOCK");
          requestAnimationFrame(() => {
            searchRef.current?.focus();
            searchRef.current?.select();
          });
        }
        return;
      }
      if (event.key === "Escape" && modalOpen) {
        event.preventDefault();
        if (mutationPending) return;
        setShowAddModal(false);
        setEditingProduct(null);
        setAdjustModal({ open: false, product: null });
        setHistoryModal((previous) => ({ ...previous, open: false }));
        setDeleteConfirmModal({
          open: false,
          product: null,
          isDeleting: false,
        });
        return;
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        event.key === "Enter" &&
        modalOpen
      ) {
        event.preventDefault();
        if (mutationPending) return;
        const form = editingProduct
          ? editFormRef.current
          : showAddModal
            ? addFormRef.current
            : adjustModal.open
              ? adjustFormRef.current
              : null;
        form?.requestSubmit();
        return;
      }
      if (
        modalOpen ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const cards = Array.from(
        resultsRef.current?.querySelectorAll<HTMLElement>(
          "[data-inventory-product]",
        ) || [],
      );
      const active = document.activeElement;
      const current = cards.findIndex((card) => card === active);
      if (active !== searchRef.current && current < 0) return;
      const next =
        active === searchRef.current
          ? event.key === "ArrowDown"
            ? cards[0]
            : cards[cards.length - 1]
          : cards[current + (event.key === "ArrowDown" ? 1 : -1)];
      if (next) {
        event.preventDefault();
        next.focus();
      } else if (
        current >= 0 &&
        event.key === "ArrowDown" &&
        loadMoreRef.current
      ) {
        event.preventDefault();
        pendingKeyboardIndex.current = current + 1;
        loadMoreRef.current.click();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isAuthenticated,
    modalOpen,
    mutationPending,
    editingProduct,
    showAddModal,
    adjustModal.open,
  ]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchInventory();
    }
  }, [isAuthenticated]);

  const handleOpenAdd = () => {
    const defaults = productFormDefaults(selectedCategory);
    setNewCategory(defaults.category);
    setNewCalidadSelect(defaults.quality);
    setNewCalidadCustom("");
    setNewMarca("");
    setNewModelo("");
    setNewPrecio("");
    setNewStock("1");
    setNewImageId(null);
    setImageBusy(false);
    setShowAddModal(true);
  };

  // Handle Add Single Product
  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingAdd || imageBusy || !newModelo.trim() || !newPrecio) return;

    const finalCalidad = productQuality(
      newCalidadSelect === "CUSTOM"
        ? newCalidadCustom.trim().toUpperCase() ||
            productFormDefaults(newCategory).quality
        : newCalidadSelect.trim().toUpperCase(),
    );

    const marcaTrimmed = (newMarca || "VARIOS").toUpperCase().trim();
    const modeloTrimmed = newModelo.trim();

    // Check duplicate
    const isDuplicate = products.some(
      (p) =>
        productCategory(p.categoria) === newCategory &&
        p.marca.toUpperCase() === marcaTrimmed &&
        p.modelo.toUpperCase() === modeloTrimmed.toUpperCase() &&
        productQuality(p.calidad.toUpperCase()) === finalCalidad,
    );

    if (isDuplicate) {
      triggerToast(
        "Error: Ya existe un producto con la misma Marca, Modelo y Calidad.",
        true,
      );
      return;
    }

    const newProd: Product = {
      id: "pending-product",
      categoria: newCategory,
      marca: marcaTrimmed,
      modelo: modeloTrimmed,
      calidad: finalCalidad,
      precio: Number(newPrecio),
      stock: Number(newStock),
      ...(newImageId ? { imageId: newImageId } : {}),
    };

    setIsSubmittingAdd(true);
    try {
      const res = await requestOperation("product-add", {
        action: "add",
        product: newProd,
      });
      const data = await res.json();
      if (res.ok && data.success) {
        triggerToast(`¡Producto ${modeloTrimmed} agregado con éxito!`);
        setShowAddModal(false);
        setNewMarca("");
        setNewModelo("");
        setNewCalidadSelect(productFormDefaults(newCategory).quality);
        setNewCalidadCustom("");
        setNewPrecio("");
        setNewStock("1");
        applySavedProduct(data.product);
      } else {
        triggerToast(data.error || "Error al guardar el producto", true);
      }
    } catch {
      triggerToast("Error de conexión al guardar producto", true);
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  // Open add stock modal
  const handleOpenAdjust = (prod: ProductWithHidden) => {
    setAdjustModal({ open: true, product: prod });
    setAddQty("1");
    setAdjustReason("Entrada de stock proveedor");
  };

  // Submit stock addition
  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModal.product || adjustLoading) return;

    const qtyNum = Number(addQty);
    if (!Number.isSafeInteger(qtyNum) || qtyNum < 1) {
      triggerToast("Ingresa una cantidad válida (mínimo 1)", true);
      return;
    }

    setAdjustLoading(true);
    try {
      const payload = {
        action: "add",
        productId: adjustModal.product.id,
        qty: qtyNum,
        reason: adjustReason,
      };
      const res = await requestOperation("stock", payload);

      const data = await res.json();
      if (res.ok && data.success) {
        triggerToast(
          data.replayed
            ? "Esta entrada ya estaba registrada; no se duplicó el stock"
            : `+${qtyNum} unidades añadidas a ${adjustModal.product.modelo}`,
        );
        setAdjustModal({ open: false, product: null });
        applySavedProduct(data.product);
      } else {
        triggerToast(data.error || "Error al actualizar stock", true);
      }
    } catch {
      triggerToast(
        "No pudimos confirmar la entrada. Puedes reintentar desde este formulario sin duplicar unidades; si lo cierras, revisa antes el historial.",
        true,
      );
    } finally {
      setAdjustLoading(false);
    }
  };

  // Completely delete product
  const triggerDeleteProduct = (prod: ProductWithHidden) => {
    setDeleteConfirmModal({ open: true, product: prod, isDeleting: false });
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmModal.product || deleteConfirmModal.isDeleting) return;

    setDeleteConfirmModal((prev) => ({ ...prev, isDeleting: true }));
    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete-permanent",
          confirmPermanent: true,
          id: deleteConfirmModal.product.id,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        triggerToast(
          `Producto ${deleteConfirmModal.product.modelo} eliminado permanentemente.`,
        );
        setProducts((previous) =>
          previous.filter((p) => p.id !== deleteConfirmModal.product!.id),
        );
        setDeleteConfirmModal({
          open: false,
          product: null,
          isDeleting: false,
        });
      } else {
        triggerToast(data.error || "Error al eliminar producto", true);
        setDeleteConfirmModal((prev) => ({ ...prev, isDeleting: false }));
      }
    } catch {
      triggerToast("Error de conexión al eliminar producto", true);
      setDeleteConfirmModal((prev) => ({ ...prev, isDeleting: false }));
    }
  };

  // Open Edit Product Modal
  const handleOpenEdit = (product: ProductWithHidden) => {
    setEditImageId(product.imageId || null);
    setImageBusy(false);
    setEditingProduct(product);
    setEditCategory(productCategory(product.categoria));
    setEditMarca(product.marca || "");
    setEditModelo(product.modelo || "");
    setEditPrecio(
      product.precio !== undefined ? product.precio.toString() : "0",
    );
    setEditStock(product.stock !== undefined ? product.stock.toString() : "0");

    const standardQualities = CATEGORIES.find(
      (category) => category.id === productCategory(product.categoria),
    )!.qualities;

    const currentUpper = productQuality(
      (product.calidad || "").toUpperCase().trim(),
    );
    if (standardQualities.includes(currentUpper)) {
      setEditCalidadSelect(currentUpper);
      setEditCalidadCustom("");
    } else {
      setEditCalidadSelect("CUSTOM");
      setEditCalidadCustom(product.calidad || "");
    }
  };

  // Save Product Edits
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct || isSubmittingEdit || imageBusy) return;

    const parsedPrecio = parseFloat(editPrecio);
    if (isNaN(parsedPrecio) || parsedPrecio < 0) {
      triggerToast(
        "Error: Ingresa un precio válido mayor o igual a 0 USD.",
        true,
      );
      return;
    }

    const parsedStock = Number(editStock);
    if (!Number.isSafeInteger(parsedStock) || parsedStock < 0) {
      triggerToast(
        "Error: Ingresa una cantidad de stock válida (mínimo 0).",
        true,
      );
      return;
    }

    if (!editModelo.trim()) {
      triggerToast("Error: El modelo no puede estar vacío.", true);
      return;
    }

    const finalCalidad = productQuality(
      editCalidadSelect === "CUSTOM"
        ? editCalidadCustom.trim().toUpperCase() || "ORIGINAL"
        : editCalidadSelect.trim().toUpperCase(),
    );

    const marcaTrimmed = (editMarca || "VARIOS").toUpperCase().trim();
    const modeloTrimmed = editModelo.toUpperCase().trim();

    setIsSubmittingEdit(true);

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update",
          id: editingProduct.id,
          ...(marcaTrimmed !== editingProduct.marca.trim().toUpperCase()
            ? { marca: marcaTrimmed }
            : {}),
          ...(modeloTrimmed !== editingProduct.modelo.trim().toUpperCase()
            ? { modelo: modeloTrimmed }
            : {}),
          ...(finalCalidad !== productQuality(editingProduct.calidad)
            ? { calidad: finalCalidad }
            : {}),
          ...(editCategory !== productCategory(editingProduct.categoria)
            ? { categoria: editCategory }
            : {}),
          ...(parsedPrecio !== editingProduct.precio
            ? { precio: parsedPrecio }
            : {}),
          ...(parsedStock !== editingProduct.stock
            ? { stock: parsedStock }
            : {}),
          expectedUpdatedAt: editingProduct.updatedAt,
          ...(editImageId !== (editingProduct.imageId || null)
            ? { imageId: editImageId }
            : {}),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        triggerToast(
          `Producto ${modeloTrimmed} actualizado: $${parsedPrecio} USD (Stock: ${parsedStock})`,
        );
        applySavedProduct(data.product);
        setEditingProduct(null);
      } else {
        triggerToast(
          data.error ||
            "No se guardaron los cambios. Revisa la conexión e inténtalo de nuevo.",
          true,
        );
      }
    } catch {
      triggerToast(
        "No se pudo confirmar el guardado. Revisa el inventario antes de reintentar.",
        true,
      );
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // View movement history for product
  const handleViewHistory = async (prod: ProductWithHidden, append = false) => {
    if (append && (!historyCursor || historyModal.loading)) return;
    const before = append ? historyCursor : null;
    const request = ++historyRequest.current;
    historyRetryAppend.current = append;
    setHistoryError("");
    if (append) setHistoryModal((prev) => ({ ...prev, loading: true }));
    else {
      setHistoryCursor(null);
      setHistoryHasMore(false);
      setHistoryModal({
        open: true,
        product: prod,
        records: [],
        loading: true,
      });
    }
    try {
      const res = await fetch(
        `/api/stock?productId=${encodeURIComponent(prod.id)}${before ? `&before=${encodeURIComponent(before)}` : ""}`,
        { cache: "no-store", signal: AbortSignal.timeout(12000) },
      );
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.history))
        throw new Error("No se pudo consultar el historial");
      if (request !== historyRequest.current) return;
      setHistoryCursor(typeof data.cursor === "string" ? data.cursor : null);
      setHistoryHasMore(data.hasMore === true);
      setHistoryModal((previous) =>
        !previous.open || previous.product?.id !== prod.id
          ? previous
          : {
              open: true,
              product: prod,
              records: append
                ? [...previous.records, ...data.history]
                : data.history,
              loading: false,
            },
      );
    } catch {
      if (request === historyRequest.current) {
        setHistoryError(
          "No se pudo verificar el historial de movimientos. Reintenta para consultar los registros.",
        );
        setHistoryModal((prev) => ({ ...prev, loading: false }));
      }
    }
  };

  const categoryProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          selectedCategory === "ALL" ||
          productCategory(p.categoria) === selectedCategory,
      ),
    [products, selectedCategory],
  );

  // Brand counts (most products first)
  const brandCounts = useMemo(() => {
    return getBrandCounts(categoryProducts);
  }, [categoryProducts]);

  // Brand list sorted by frequency (majority of models first)
  const brands = useMemo(() => {
    return ["ALL", ...getSortedBrands(categoryProducts)];
  }, [categoryProducts]);

  // Stock/brand toggles only filter an already sorted list.
  const orderedCategoryProducts = useMemo(
    () => sortProductsByPopularity(categoryProducts, brandCounts),
    [categoryProducts, brandCounts],
  );

  // Filtered & Sorted Products with Intelligent Fuzzy Search
  const filtered = useMemo(() => {
    const scoredList = (
      searchTerm.trim() ? categoryProducts : orderedCategoryProducts
    )
      .map((p) => {
        if (filterStock === "OUT" && p.stock > 0) return null;
        if (filterStock === "AVAILABLE" && p.stock <= 0) return null;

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
        (item): item is { product: ProductWithHidden; score: number } =>
          item !== null,
      );

    if (searchTerm.trim() !== "") {
      scoredList.sort((a, b) => b.score - a.score);
      return scoredList.map((item) => item.product);
    }

    return scoredList.map((item) => item.product);
  }, [
    categoryProducts,
    orderedCategoryProducts,
    filterStock,
    selectedBrand,
    searchTerm,
  ]);

  // Search/filter the whole catalog, but mount only a small batch of rich cards.
  // Derive a reset immediately on filter changes; avoid a stale page for one frame.
  const resultKey = JSON.stringify([
    selectedCategory,
    selectedBrand,
    filterStock,
    searchTerm,
  ]);
  if (resultWindow.key !== resultKey) {
    setResultWindow({ key: resultKey, count: INVENTORY_BATCH_SIZE });
  }
  const visibleCount = Math.min(
    filtered.length,
    resultWindow.key === resultKey ? resultWindow.count : INVENTORY_BATCH_SIZE,
  );
  const showMore = () => {
    if (document.activeElement === loadMoreRef.current)
      pendingKeyboardIndex.current = visibleCount;
    setResultWindow((previous) => ({
      key: resultKey,
      count: Math.min(
        filtered.length,
        (previous.key === resultKey ? previous.count : INVENTORY_BATCH_SIZE) +
          INVENTORY_BATCH_SIZE,
      ),
    }));
  };
  useEffect(() => {
    if (pendingKeyboardIndex.current === null) return;
    const card = resultsRef.current?.querySelectorAll<HTMLElement>(
      "[data-inventory-product]",
    )[pendingKeyboardIndex.current];
    pendingKeyboardIndex.current = null;
    card?.focus();
  }, [visibleCount, resultKey]);
  useEffect(() => {
    const button = loadMoreRef.current;
    if (
      !button ||
      loading ||
      currentView !== "STOCK" ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) showMore();
      },
      { rootMargin: "200px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, [resultKey, visibleCount, filtered.length, loading, currentView]);

  const totalMermaUnits = useMemo(() => {
    return mermas.reduce((acc, m) => acc + m.qty, 0);
  }, [mermas]);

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
      {toastMessage && (
        <div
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

      {/* Add New Single Product Modal */}
      {showAddModal && (
        <AdminDialog
          labelledBy="add-product-title"
          busy={isSubmittingAdd || imageBusy}
          onClose={() => setShowAddModal(false)}
          notice={toastMessage?.text}
          className="space-y-5"
        >
          <button
            type="button"
            aria-label="Cerrar formulario de producto"
            disabled={isSubmittingAdd}
            onClick={() => setShowAddModal(false)}
            className="absolute top-5 right-5 text-gray-400 hover:text-white"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="space-y-1">
            <h3 id="add-product-title" className="text-xl font-bold text-white">
              Agregar producto
            </h3>
            <p className="text-xs text-gray-400">
              Añade un repuesto individual al catálogo e inventario en tiempo
              real.
            </p>
          </div>

          <form
            ref={addFormRef}
            onSubmit={handleAddProduct}
            className="space-y-4"
          >
            <ProductImageEditor
              value={newImageId}
              onChange={setNewImageId}
              disabled={isSubmittingAdd}
              onBusyChange={setImageBusy}
            />
            <label className="block text-xs font-semibold text-gray-300">
              Categoría
              <select
                value={newCategory}
                onChange={(e) => {
                  const value = e.target.value as ProductCategory;
                  setNewCategory(value);
                  setNewCalidadSelect(productFormDefaults(value).quality);
                  setNewCalidadCustom("");
                }}
                className="mt-2 w-full rounded-xl border border-white/10 bg-[#10131E] p-3 text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <label
                htmlFor="inventory-field-1"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Marca
              </label>
              <input
                id="inventory-field-1"
                type="text"
                value={newMarca}
                onChange={(e) => setNewMarca(e.target.value)}
                placeholder="ej. SAMSUNG, iPHONE, XIAOMI"
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none"
                required
              />
            </div>

            <div>
              <label
                htmlFor="inventory-field-2"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Producto / modelo
              </label>
              <input
                id="inventory-field-2"
                type="text"
                value={newModelo}
                onChange={(e) => setNewModelo(e.target.value)}
                placeholder={
                  newCategory === "REPUESTO"
                    ? "Ej. Flex de carga Samsung A50"
                    : newCategory === "ACCESORIO"
                      ? "Ej. Pinza de precisión / Cable USB-C"
                      : "Ej. Samsung A50 / A505"
                }
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none"
                required
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 [&>div:first-child]:col-span-2 sm:[&>div:first-child]:col-span-1">
              <div>
                <label
                  htmlFor="inventory-field-3"
                  className="text-xs font-semibold text-gray-300 block mb-1"
                >
                  Calidad / especificación
                </label>
                <select
                  id="inventory-field-3"
                  value={newCalidadSelect}
                  aria-label="Calidad del nuevo producto"
                  onChange={(e) => setNewCalidadSelect(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#10131E] p-3 text-sm text-white"
                >
                  {CATEGORIES.find((c) => c.id === newCategory)!.qualities.map(
                    (q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ),
                  )}
                  {newCategory === "DISPLAY" && (
                    <option value="CUSTOM">
                      Otra calidad / especificación
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inventory-field-4"
                  className="text-xs font-semibold text-gray-300 block mb-1"
                >
                  Precio ($ USD)
                </label>
                <input
                  id="inventory-field-4"
                  type="number"
                  step="0.01"
                  value={newPrecio}
                  onChange={(e) => setNewPrecio(e.target.value)}
                  placeholder="ej. 18.00"
                  className="w-full px-3 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-xs focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="inventory-field-5"
                  className="text-xs font-semibold text-emerald-400 block mb-1"
                >
                  Stock Inicial
                </label>
                <input
                  id="inventory-field-5"
                  type="number"
                  min="0"
                  value={newStock}
                  onChange={(e) => setNewStock(e.target.value)}
                  placeholder="ej. 5"
                  className="w-full px-3 py-3 bg-[#10131E] border border-emerald-500/30 rounded-xl text-white text-xs focus:border-emerald-400 focus:outline-none font-bold"
                  required
                />
              </div>
            </div>

            {newCalidadSelect === "CUSTOM" && (
              <div>
                <label
                  htmlFor="inventory-field-6"
                  className="text-xs font-semibold text-amber-300 block mb-1"
                >
                  Escribe la calidad personalizada (ej. ORIGINAL C/M ESPECIAL):
                </label>
                <input
                  id="inventory-field-6"
                  type="text"
                  value={newCalidadCustom}
                  onChange={(e) => setNewCalidadCustom(e.target.value)}
                  placeholder="ej. ORIGINAL SERVICE PACK"
                  className="w-full px-4 py-3 bg-[#10131E] border border-amber-500/30 rounded-xl text-white text-sm focus:border-amber-400 focus:outline-none"
                  required
                />
              </div>
            )}

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                disabled={isSubmittingAdd}
                onClick={() => setShowAddModal(false)}
                className="flex-1 py-3 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold hover:bg-gray-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmittingAdd || imageBusy}
                className="flex-1 py-3 rounded-xl gold-gradient-bg text-black text-xs font-extrabold shadow-gold-glow flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmittingAdd ? "Guardando..." : "Guardar producto"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}

      {/* Adjust Stock Modal */}
      {adjustModal.open && adjustModal.product && (
        <AdminDialog
          labelledBy="adjust-stock-title"
          busy={adjustLoading}
          onClose={() => setAdjustModal({ open: false, product: null })}
          notice={toastMessage?.text}
          className="space-y-5"
        >
          <button
            disabled={adjustLoading}
            aria-label="Cerrar entrada de stock"
            onClick={() => setAdjustModal({ open: false, product: null })}
            className="absolute top-5 right-5 text-gray-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="space-y-1">
            <span className="text-[10px] font-bold text-[#E5C158] uppercase px-2 py-0.5 rounded-md bg-[#10131E] border border-white/10">
              {adjustModal.product.marca}
            </span>
            <h3
              id="adjust-stock-title"
              className="text-lg font-bold text-white leading-snug"
            >
              {adjustModal.product.modelo}
            </h3>
            <p className="text-xs text-gray-400">
              Calidad:{" "}
              <strong className="text-gray-300">
                {productQuality(adjustModal.product.calidad)}
              </strong>{" "}
              • Stock actual:{" "}
              <strong className="text-emerald-400">
                {adjustModal.product.stock} uds
              </strong>
            </p>
          </div>

          <form
            ref={adjustFormRef}
            onSubmit={handleConfirmAdjust}
            className="space-y-4"
          >
            <div>
              <label
                htmlFor="inventory-field-7"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Cantidad a Añadir (+ Unidades)
              </label>
              <input
                id="inventory-field-7"
                type="number"
                min="1"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none"
                required
                autoFocus
              />
            </div>

            <div>
              <label
                htmlFor="inventory-field-8"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Motivo / Nota de Entrada
              </label>
              <input
                id="inventory-field-8"
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Ej. Compra mayorista lote #12"
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="pt-2 flex gap-3">
              <button
                type="button"
                disabled={adjustLoading}
                onClick={() => setAdjustModal({ open: false, product: null })}
                className="flex-1 py-3 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold hover:bg-gray-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={adjustLoading}
                className="flex-1 py-3 rounded-xl gold-gradient-bg text-black text-xs font-extrabold shadow-gold-glow flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {adjustLoading ? "Guardando..." : "Confirmar Entrada"}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}

      {/* Movement History Modal */}
      {historyModal.open && historyModal.product && (
        <AdminDialog
          labelledBy="stock-history-title"
          busy={false}
          onClose={closeHistory}
          className="max-w-lg space-y-4"
        >
          <button
            type="button"
            aria-label="Cerrar historial de movimientos"
            onClick={closeHistory}
            className="absolute top-5 right-5 text-gray-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>

          <div>
            <span className="text-[10px] font-bold text-[#E5C158] uppercase">
              {historyModal.product.marca}
            </span>
            <h3
              id="stock-history-title"
              className="text-base font-bold text-white pr-7"
            >
              Historial de Movimientos: {historyModal.product.modelo}
            </h3>
            <p className="text-xs text-gray-400">
              Stock actual:{" "}
              <strong className="text-white">
                {historyModal.product.stock} uds
              </strong>
            </p>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {historyError && (
              <div
                role="alert"
                className="rounded-xl border border-amber-500/30 p-4 text-sm text-amber-100"
              >
                <p>{historyError}</p>
                <button
                  type="button"
                  onClick={() =>
                    void handleViewHistory(
                      historyModal.product!,
                      historyRetryAppend.current,
                    )
                  }
                  className="mt-2 underline"
                >
                  Reintentar movimientos
                </button>
              </div>
            )}
            {historyModal.loading && historyModal.records.length === 0 ? (
              <div
                role="status"
                className="py-12 text-center text-xs text-gray-400"
              >
                Cargando movimientos...
              </div>
            ) : historyModal.records.length === 0 &&
              historyError ? null : historyModal.records.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">
                No hay movimientos registrados para este repuesto.
              </div>
            ) : (
              historyModal.records.map((rec) => (
                <div
                  key={rec._id}
                  className="p-3 rounded-xl bg-[#10131E] border border-white/5 flex items-center justify-between text-xs gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        rec.type === "entrada"
                          ? "bg-emerald-500/20 text-emerald-400"
                          : rec.type === "merma"
                            ? "bg-rose-500/20 text-rose-400"
                            : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {rec.type === "entrada" ? (
                        <ArrowUpRight className="w-4 h-4" />
                      ) : rec.type === "merma" ? (
                        <AlertOctagon className="w-4 h-4" />
                      ) : (
                        <ArrowDownRight className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold ${
                            rec.type === "entrada"
                              ? "text-emerald-400"
                              : rec.type === "merma"
                                ? "text-rose-400"
                                : "text-amber-300"
                          }`}
                        >
                          {rec.type === "entrada"
                            ? `+${rec.qty} Entrada`
                            : rec.type === "merma"
                              ? `-${rec.qty} MERMA / ROTO`
                              : rec.type === "retirado"
                                ? `${rec.qty} Fuera de inventario`
                                : `-${rec.qty} Salida`}
                        </span>
                      </div>
                      <span className="text-[11px] text-gray-400 block">
                        {rec.reason}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[11px] text-gray-300 block font-semibold">
                      {rec.stockBefore} →{" "}
                      <strong className="text-white">{rec.stockAfter}</strong>{" "}
                      uds
                    </span>
                    <span className="text-[9px] text-gray-500">
                      {new Date(rec.createdAt).toLocaleDateString("es-CU")}
                    </span>
                  </div>
                </div>
              ))
            )}
            {historyModal.records.length > 0 && (
              <p role="status" className="text-xs text-gray-400">
                {historyModal.records.length} movimientos cargados
                {historyHasMore
                  ? " · Hay registros anteriores"
                  : " · Historial cargado completo"}
              </p>
            )}
            {historyHasMore && (
              <button
                type="button"
                disabled={historyModal.loading}
                onClick={() =>
                  void handleViewHistory(historyModal.product!, true)
                }
                className="w-full rounded-xl border border-white/20 px-3 py-2 text-sm disabled:opacity-50"
              >
                {historyModal.loading
                  ? "Cargando movimientos anteriores…"
                  : "Cargar movimientos anteriores"}
              </button>
            )}
          </div>
        </AdminDialog>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirmModal.open && deleteConfirmModal.product && (
        <AdminDialog
          labelledBy="delete-product-title"
          busy={deleteConfirmModal.isDeleting}
          onClose={() =>
            setDeleteConfirmModal({
              open: false,
              product: null,
              isDeleting: false,
            })
          }
          notice={toastMessage?.text}
          className="space-y-5"
        >
          <button
            type="button"
            aria-label="Cerrar confirmación de eliminación"
            disabled={deleteConfirmModal.isDeleting}
            onClick={() =>
              setDeleteConfirmModal({
                open: false,
                product: null,
                isDeleting: false,
              })
            }
            className="absolute top-5 right-5 text-gray-400 hover:text-white disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div>
              <h3
                id="delete-product-title"
                className="text-lg font-extrabold text-white"
              >
                ¿Eliminar Producto?
              </h3>
              <ProductIdentity
                model={`${deleteConfirmModal.product.marca} ${deleteConfirmModal.product.modelo}`}
                category={deleteConfirmModal.product.categoria}
                className="mt-3 rounded-xl border border-white/10 bg-[#10131E] p-3 text-left"
                titleClassName="text-sm"
              />
              <p className="text-xs text-gray-400 mt-2">
                Calidad: {deleteConfirmModal.product.calidad}. Esta acción no se
                puede deshacer. Se eliminará del catálogo y del inventario; sus
                ventas, devoluciones y movimientos anteriores se conservarán.
              </p>
              {deleteConfirmModal.product.stock > 0 && (
                <p className="mt-2 text-xs text-rose-300">
                  Se darán de baja sus {deleteConfirmModal.product.stock}{" "}
                  unidades actuales.
                </p>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              disabled={deleteConfirmModal.isDeleting}
              onClick={() =>
                setDeleteConfirmModal({
                  open: false,
                  product: null,
                  isDeleting: false,
                })
              }
              className="flex-1 py-3 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold hover:bg-gray-700 transition-colors disabled:opacity-40"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleteConfirmModal.isDeleting}
              className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-md shadow-rose-950/50 flex items-center justify-center gap-2 disabled:opacity-50 transition-all"
            >
              {deleteConfirmModal.isDeleting ? "Eliminando..." : "Sí, Eliminar"}
            </button>
          </div>
        </AdminDialog>
      )}

      {/* Edit Product Modal */}
      {editingProduct && (
        <AdminDialog
          labelledBy="edit-product-title"
          busy={isSubmittingEdit || imageBusy}
          onClose={() => setEditingProduct(null)}
          notice={toastMessage?.text}
          className="space-y-5"
        >
          <button
            disabled={isSubmittingEdit}
            aria-label="Cerrar edición de producto"
            onClick={() => setEditingProduct(null)}
            className="absolute top-5 right-5 text-gray-400 hover:text-white"
          >
            <X className="w-6 h-6" />
          </button>

          <div className="space-y-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 rounded-lg bg-[#D4AF37]/20 text-[#E5C158] border border-[#D4AF37]/30">
                <Pencil className="w-4 h-4" />
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-[#E5C158]">
                {editingProduct.marca}
              </span>
            </div>
            <h3
              id="edit-product-title"
              className="text-xl font-bold text-white"
            >
              Editar producto
            </h3>
            <p className="text-xs text-gray-400">
              Ajusta el precio, stock o datos técnicos del producto en tiempo
              real.
            </p>
          </div>

          <form
            ref={editFormRef}
            onSubmit={handleSaveEdit}
            className="space-y-4"
          >
            <ProductImageEditor
              value={editImageId}
              onChange={setEditImageId}
              disabled={isSubmittingEdit}
              onBusyChange={setImageBusy}
            />
            <label className="block text-xs font-semibold text-gray-300">
              Categoría
              <select
                value={editCategory}
                onChange={(e) => {
                  const value = e.target.value as ProductCategory;
                  setEditCategory(value);
                  setEditCalidadSelect(productFormDefaults(value).quality);
                  setEditCalidadCustom("");
                }}
                className="mt-2 w-full rounded-xl border border-white/10 bg-[#10131E] p-3 text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <label
                htmlFor="inventory-field-9"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Marca
              </label>
              <input
                id="inventory-field-9"
                type="text"
                value={editMarca}
                onChange={(e) => setEditMarca(e.target.value.toUpperCase())}
                placeholder="ej. SAMSUNG, XIAOMI"
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none uppercase font-mono"
                required
              />
            </div>

            <div>
              <label
                htmlFor="inventory-field-10"
                className="text-xs font-semibold text-gray-300 block mb-1"
              >
                Producto / modelo
              </label>
              <input
                id="inventory-field-10"
                type="text"
                value={editModelo}
                onChange={(e) => setEditModelo(e.target.value.toUpperCase())}
                placeholder={
                  editCategory === "REPUESTO"
                    ? "Ej. Flex de carga Samsung A50"
                    : editCategory === "ACCESORIO"
                      ? "Ej. Pinza de precisión / Cable USB-C"
                      : "Ej. Samsung A50 / A505"
                }
                className="w-full px-4 py-3 bg-[#10131E] border border-white/10 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none uppercase font-mono"
                required
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 [&>div:first-child]:col-span-2 sm:[&>div:first-child]:col-span-1">
              <div>
                <label
                  htmlFor="inventory-field-11"
                  className="text-xs font-semibold text-gray-300 block mb-1"
                >
                  Calidad
                </label>
                <select
                  id="inventory-field-11"
                  value={editCalidadSelect}
                  aria-label="Calidad del producto"
                  onChange={(e) => setEditCalidadSelect(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#10131E] p-3 text-sm text-white"
                >
                  {CATEGORIES.find((c) => c.id === editCategory)!.qualities.map(
                    (q) => (
                      <option key={q} value={q}>
                        {q}
                      </option>
                    ),
                  )}
                  {(editCategory === "DISPLAY" ||
                    editCalidadSelect === "CUSTOM") && (
                    <option value="CUSTOM">
                      {editCategory === "DISPLAY"
                        ? "Otra calidad / especificación"
                        : `Calidad actual: ${editCalidadCustom}`}
                    </option>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="inventory-field-12"
                  className="text-xs font-semibold text-[#E5C158] block mb-1"
                >
                  Precio ($ USD)
                </label>
                <input
                  id="inventory-field-12"
                  type="number"
                  step="0.01"
                  min="0"
                  value={editPrecio}
                  onChange={(e) => setEditPrecio(e.target.value)}
                  placeholder="ej. 18.00"
                  className="w-full px-3 py-3 bg-[#10131E] border border-[#D4AF37]/50 rounded-xl text-white text-xs focus:border-[#D4AF37] focus:outline-none font-bold text-[#F3E0A9]"
                  required
                  autoFocus
                />
              </div>

              <div>
                <label
                  htmlFor="inventory-field-13"
                  className="text-xs font-semibold text-emerald-400 block mb-1"
                >
                  Stock (Uds.)
                </label>
                <input
                  id="inventory-field-13"
                  type="number"
                  min="0"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  placeholder="ej. 5"
                  className="w-full px-3 py-3 bg-[#10131E] border border-emerald-500/30 rounded-xl text-white text-xs focus:border-emerald-400 focus:outline-none font-bold"
                  required
                />
              </div>
            </div>

            {editCalidadSelect === "CUSTOM" && (
              <div>
                <label
                  htmlFor="inventory-field-14"
                  className="text-xs font-semibold text-amber-300 block mb-1"
                >
                  Calidad Personalizada:
                </label>
                <input
                  id="inventory-field-14"
                  type="text"
                  value={editCalidadCustom}
                  onChange={(e) => setEditCalidadCustom(e.target.value)}
                  placeholder="ej. ORIGINAL CON MARCO C/M"
                  className="w-full px-4 py-3 bg-[#10131E] border border-amber-500/40 rounded-xl text-white text-sm focus:border-[#D4AF37] focus:outline-none"
                  required
                />
              </div>
            )}

            <div className="pt-2 flex justify-end gap-3">
              <button
                type="button"
                disabled={isSubmittingEdit}
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 text-xs font-bold hover:bg-gray-700 transition-colors"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={isSubmittingEdit || imageBusy}
                className="px-5 py-2.5 rounded-xl gold-gradient-bg text-black text-xs font-extrabold shadow-gold-glow flex items-center gap-2 hover:scale-[1.02] transition-transform disabled:opacity-50"
              >
                {isSubmittingEdit ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Guardando...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Guardar Cambios</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </AdminDialog>
      )}

      {/* Top Navbar */}
      <header className="sticky top-0 z-40 w-full glass-panel border-b border-[#D4AF37]/15 backdrop-blur-xl bg-[#090A0F]/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <Link
            href="/admin"
            className="flex items-center gap-2 text-[#D4AF37] hover:text-white transition-colors group"
          >
            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-bold">Panel Admin</span>
          </Link>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#E5C158]/10 border border-[#D4AF37]/30">
            <Boxes className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-xs font-bold text-[#E5C158]">
              {products.length} Modelos Totales
            </span>
          </div>
        </div>
      </header>

      {(inventoryError || mermasError) && (
        <section
          role="alert"
          className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-7xl rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-100"
        >
          {inventoryError && (
            <p>
              {inventoryError}{" "}
              <button
                type="button"
                onClick={() => void fetchInventory()}
                className="min-h-11 underline"
              >
                Reintentar inventario
              </button>
            </p>
          )}
          {mermasError && (
            <p>
              {mermasError}{" "}
              <button
                type="button"
                onClick={() => void fetchMermas()}
                className="min-h-11 underline"
              >
                Reintentar mermas
              </button>
            </p>
          )}
        </section>
      )}
      <OperationRecoveryNotice
        kind="product-add"
        onRecovered={(data) => {
          setShowAddModal(false);
          applySavedProduct(data.product);
        }}
      />
      <OperationRecoveryNotice
        kind="stock"
        onRecovered={(data) => {
          setAdjustModal({ open: false, product: null });
          applySavedProduct(data.product);
        }}
      />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Header Title & Action Buttons */}
        <section className="glass-panel rounded-2xl sm:rounded-3xl p-5 sm:p-6 border border-emerald-500/30 relative overflow-hidden flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
          <div className="space-y-1.5 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-bold text-emerald-300">
              <Boxes className="w-3.5 h-3.5 text-emerald-400" />
              Control de Almacén & Bodega
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-white">
              Control de Inventario & Stock
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed">
              Monitorea el inventario vendible en tiempo real, añade nuevas
              unidades de proveedores y consulta el registro de mermas y
              repuestos defectuosos.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center">
            <button
              id="btn-open-add-product"
              type="button"
              onClick={handleOpenAdd}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-600/15 px-4 text-xs font-bold text-emerald-300 transition-colors hover:bg-emerald-600/25"
            >
              <Plus aria-hidden="true" className="h-4 w-4 shrink-0" />
              Agregar Producto
            </button>
            <SlidingSegment
              value={currentView}
              label="Vista del inventario"
              onChange={setCurrentView}
              className="w-full sm:w-[344px]"
              options={[
                {
                  value: "STOCK",
                  id: "btn-view-stock",
                  label: (
                    <>
                      <Boxes aria-hidden="true" className="h-4 w-4 shrink-0" />
                      <span>Stock Activo</span>
                    </>
                  ),
                },
                {
                  value: "MERMAS",
                  id: "btn-view-mermas",
                  label: (
                    <>
                      <AlertOctagon
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0"
                      />
                      <span>
                        Mermas y Bajas{" "}
                        <span className="ml-1 inline-block min-w-5 rounded bg-black/10 px-1 py-0.5 tabular-nums">
                          {totalMermaUnits}
                        </span>
                      </span>
                    </>
                  ),
                },
              ]}
            />
          </div>
        </section>

        <div
          key={currentView}
          data-inventory-view={currentView}
          className="inventory-view-motion space-y-6"
        >
          {/* ------------------------------------------------------------- */}
          {currentView === "STOCK" && (
            <CategoryFilter
              loading={loading}
              products={products}
              value={selectedCategory}
              onChange={changeCategory}
            />
          )}
          {/* VIEW 1: ACTIVE INVENTORY & STOCK */}
          {/* ------------------------------------------------------------- */}
          {currentView === "STOCK" && (
            <>
              {/* Search & Stock Filter Bar */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <div className="relative flex-1 w-full">
                    <Search className="w-4 h-4 text-[#D4AF37] absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={searchTerm}
                      ref={searchRef}
                      aria-label="Buscar en inventario"
                      aria-keyshortcuts="Control+F2 Meta+F2"
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Buscar por modelo o calidad para ajustar stock..."
                      className="h-11 w-full pl-10 pr-4 py-2.5 bg-[#10131E] border border-white/10 rounded-xl text-white placeholder-gray-500 text-sm focus:outline-none focus:border-[#D4AF37] transition-all"
                    />
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <button
                      onClick={() => setFilterStock("ALL")}
                      aria-pressed={filterStock === "ALL"}
                      className={`h-11 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                        filterStock === "ALL"
                          ? "gold-gradient-bg text-black shadow-gold-glow"
                          : "bg-[#10131E] text-gray-400 hover:text-white border border-white/10"
                      }`}
                    >
                      Todos
                    </button>
                    <button
                      onClick={() => setFilterStock("AVAILABLE")}
                      aria-pressed={filterStock === "AVAILABLE"}
                      className={`h-11 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                        filterStock === "AVAILABLE"
                          ? "bg-emerald-600 text-white shadow-md"
                          : "bg-[#10131E] text-gray-400 hover:text-white border border-white/10"
                      }`}
                    >
                      Disponibles
                    </button>
                    <button
                      onClick={() => setFilterStock("OUT")}
                      aria-pressed={filterStock === "OUT"}
                      className={`h-11 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                        filterStock === "OUT"
                          ? "bg-rose-600 text-white shadow-md"
                          : "bg-[#10131E] text-gray-400 hover:text-white border border-white/10"
                      }`}
                    >
                      Agotados
                    </button>
                  </div>
                </div>
                <p className="text-[10px] leading-relaxed text-gray-400">
                  Ctrl + F2: buscar · ↑/↓: recorrer · Enter: editar · Ctrl +
                  Enter: guardar · Esc: cerrar
                </p>
                {/* Brand Filter */}
                <BrandFilter
                  brands={brands.filter((b) => b !== "ALL")}
                  selectedBrand={selectedBrand}
                  onBrandSelect={setSelectedBrand}
                  brandCounts={brandCounts}
                  totalCount={categoryProducts.length}
                />
              </div>

              {/* Inventory Cards Grid */}
              {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {[...Array(8)].map((_, i) => (
                    <div
                      key={i}
                      className="glass-card rounded-2xl p-4 border border-white/5 flex flex-col justify-between min-h-[195px] animate-pulse"
                    >
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                          <div className="w-16 h-5 bg-white/10 rounded-md"></div>
                          <div className="w-12 h-5 bg-white/10 rounded-md"></div>
                        </div>
                        <div className="w-4/5 h-5 bg-white/10 rounded mt-1"></div>
                      </div>
                      <div className="mt-3.5 pt-2.5 border-t border-white/5 space-y-2.5">
                        <div className="h-8 bg-white/10 rounded-xl"></div>
                        <div className="flex items-center justify-between px-1">
                          <div className="w-16 h-3 bg-white/10 rounded"></div>
                          <div className="w-12 h-4 bg-white/10 rounded"></div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-8 bg-white/10 rounded-xl"></div>
                          <div className="w-8 h-8 bg-white/10 rounded-xl"></div>
                          <div className="w-8 h-8 bg-white/10 rounded-xl"></div>
                          <div className="w-8 h-8 bg-white/10 rounded-xl"></div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : filtered.length === 0 ? (
                <div className="glass-panel rounded-3xl p-16 text-center space-y-2 border border-white/10">
                  <Boxes className="w-8 h-8 text-gray-600 mx-auto" />
                  <p className="text-gray-300 font-bold text-sm">
                    No se encontraron productos
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-xs text-gray-400" role="status">
                    Mostrando {visibleCount} de {filtered.length} productos
                  </p>
                  <div
                    ref={resultsRef}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
                  >
                    {filtered.slice(0, visibleCount).map((prod) => {
                      return (
                        <div
                          key={prod.id}
                          data-inventory-product={prod.id}
                          tabIndex={0}
                          aria-label={`${prod.marca} ${prod.modelo}, ${productQuality(prod.calidad)}. Enter para editar`}
                          onKeyDown={(event) => {
                            if (
                              event.key === "Enter" &&
                              event.target === event.currentTarget &&
                              !event.ctrlKey &&
                              !event.metaKey &&
                              !event.altKey
                            ) {
                              event.preventDefault();
                              handleOpenEdit(prod);
                            }
                          }}
                          className={`glass-card inventory-product-card rounded-2xl p-4 border flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] ${
                            prod.stock <= 0
                              ? "border-rose-500/30 opacity-75"
                              : prod.stock <= 2
                                ? "border-amber-500/30"
                                : "border-white/10"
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
                                {productQuality(prod.calidad)}
                              </span>
                            </div>

                            <ProductIdentity
                              imageId={prod.imageId}
                              model={prod.modelo}
                              category={prod.categoria}
                              titleClassName="text-sm"
                            />
                          </div>

                          <div className="mt-3.5 pt-2.5 border-t border-white/5 space-y-2.5">
                            {/* Dual Currency Price (CUP & USD) */}
                            <ProductPrice
                              priceUSD={prod.precio}
                              exchangeRate={exchangeRate}
                              compact
                            />

                            {/* Stock Actual */}
                            <div className="flex items-center justify-between text-xs px-1">
                              <span className="text-gray-400">
                                Stock Actual:
                              </span>
                              <span
                                className={`font-extrabold ${
                                  prod.stock <= 0
                                    ? "text-rose-400"
                                    : prod.stock <= 2
                                      ? "text-amber-400"
                                      : "text-emerald-400"
                                }`}
                              >
                                {prod.stock <= 0
                                  ? "Agotado (0)"
                                  : `${prod.stock} ${prod.stock === 1 ? "unidad" : "unidades"}`}
                              </span>
                            </div>

                            {/* Botones de Acciones */}
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleOpenAdjust(prod)}
                                className="flex-1 py-2 px-3 rounded-xl gold-gradient-bg text-black font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-gold-glow hover:scale-[1.02] transition-transform"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Stock</span>
                              </button>
                              <button
                                onClick={() => handleOpenEdit(prod)}
                                className="p-2 rounded-xl bg-white/5 hover:bg-[#D4AF37]/20 text-gray-400 hover:text-[#E5C158] transition-colors"
                                title="Editar producto"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleViewHistory(prod)}
                                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                                title="Ver movimientos de stock"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => triggerDeleteProduct(prod)}
                                className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-gray-400 hover:text-rose-400 transition-colors"
                                title="Eliminar permanentemente del sistema"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {visibleCount < filtered.length && (
                    <button
                      ref={loadMoreRef}
                      data-inventory-more
                      type="button"
                      onClick={showMore}
                      className="w-full rounded-xl border border-white/10 bg-[#10131E] px-4 py-3 text-sm font-bold text-[#E5C158] hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
                    >
                      Mostrar más productos ({filtered.length - visibleCount}{" "}
                      restantes)
                    </button>
                  )}
                </>
              )}
            </>
          )}

          {/* ------------------------------------------------------------- */}
          {/* VIEW 2: MERMAS & DEFECTIVE PARTS AUDIT */}
          {/* ------------------------------------------------------------- */}
          {currentView === "MERMAS" && (
            <div className="space-y-4">
              <div className="glass-panel rounded-2xl p-5 border border-rose-500/30 bg-rose-950/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-extrabold text-rose-300 flex items-center gap-2">
                    <AlertOctagon className="w-5 h-5 text-rose-400" />
                    Registro de Mermas, Roturas y Garantías
                  </h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Estos repuestos fueron devueltos por fallas/rotura y fueron
                    dados de baja permanentemente del inventario vendible.
                  </p>
                </div>
                <div className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-center shrink-0">
                  <span className="text-xs font-bold text-gray-300 block">
                    Total Piezas en Merma
                  </span>
                  <span className="text-xl font-extrabold text-rose-400 block">
                    {mermasLoaded ? `${totalMermaUnits} uds` : "Sin verificar"}
                  </span>
                </div>
              </div>

              {!mermasLoaded ? (
                <p
                  role="status"
                  className="rounded-xl border border-white/10 p-4 text-sm text-gray-300"
                >
                  {mermasError
                    ? "Consulta no disponible. Reintenta para verificar las mermas."
                    : "Verificando mermas…"}
                </p>
              ) : mermas.length === 0 ? (
                <div className="glass-panel rounded-3xl p-16 text-center space-y-2 border border-white/10">
                  <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                  <h4 className="text-sm font-bold text-white">
                    No hay mermas registradas
                  </h4>
                  <p className="text-xs text-gray-400">
                    Cuando proceses una devolución seleccionando "Baja / Merma
                    (Roto)", aparecerá registrada aquí automáticamente.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {mermas.map((m) => (
                    <div
                      key={m._id}
                      className="glass-card rounded-2xl p-4 border border-rose-500/30 bg-black/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400 font-extrabold shrink-0">
                          <AlertOctagon className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-extrabold text-sm text-white">
                              {m.productName}
                            </span>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              {m.qty} {m.qty === 1 ? "unidad" : "unidades"}
                            </span>
                          </div>
                          <span className="text-xs text-gray-400 block mt-0.5">
                            <strong>Motivo / Auditoría:</strong> {m.reason}
                          </span>
                        </div>
                      </div>

                      <div className="text-left sm:text-right shrink-0 border-t sm:border-t-0 pt-2 sm:pt-0 border-white/5">
                        <span className="text-xs text-gray-400 block">
                          Registrado el{" "}
                          {new Date(m.createdAt).toLocaleDateString("es-CU")} a
                          las{" "}
                          {new Date(m.createdAt).toLocaleTimeString("es-CU", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
