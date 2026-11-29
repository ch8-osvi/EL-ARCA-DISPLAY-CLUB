"use client";
import {
  printRefundTicket,
  printRefundViaBluetooth,
  printRefundViaUsb,
  type RefundTicketData,
} from "@/components/PrintTicket";

/** Printing is an output of an already committed refund; this never changes sales. */
export async function requestRefundPrint(
  data: RefundTicketData,
  mode: "bluetooth" | "usb" | "system",
): Promise<{ success: boolean; error?: string }> {
  try {
    if (mode === "system") {
      printRefundTicket(data);
      return { success: true };
    }
    return await (mode === "bluetooth"
      ? printRefundViaBluetooth(data)
      : printRefundViaUsb(data));
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "No se pudo solicitar la impresión",
    };
  }
}
