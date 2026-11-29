import type { ProductCategory } from "./categories";
import type { RefundDestination } from "./refundDestinations";
export interface SaleItem {
  categoria?: ProductCategory;
  productId: string;
  marca: string;
  modelo: string;
  calidad: string;
  qty: number;
  returnedQty?: number;
  precioUSD: number;
  subtotalUSD: number;
}

export interface SaleRefundLog {
  categoria?: ProductCategory;
  productId: string;
  marca: string;
  modelo: string;
  calidad: string;
  qty: number;
  refundUSD: number;
  refundCUP: number;
  reason: string;
  destination: RefundDestination;
  createdAt: string;
}

export interface SaleRecord {
  _id: string;
  orderNumber: string;
  clientName: string;
  clientPhone?: string;
  items: SaleItem[];
  currency: "USD" | "CUP";
  exchangeRate: number;
  subtotalUSD: number;
  totalUSD: number;
  totalCUP: number;
  paid: boolean;
  notes: string;
  status?: "COMPLETED" | "PARTIALLY_REFUNDED" | "REFUNDED" | "CANCELLED";
  totalRefundedUSD?: number;
  totalRefundedCUP?: number;
  refunds?: SaleRefundLog[];
  createdAt: string;
}
