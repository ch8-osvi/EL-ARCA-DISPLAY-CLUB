export type CashEvent = {
  at: Date;
  usd: number;
  cup: number;
  kind: "payment" | "payment-reversal" | "refund" | "cancellation" | "legacy";
};
type CashSale = {
  paid?: boolean;
  status?: string;
  totalUSD: number;
  totalCUP: number;
  totalRefundedUSD?: number;
  totalRefundedCUP?: number;
  createdAt?: Date;
  cashEvents?: CashEvent[];
};
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const balance = (sale: CashSale, currency: "USD" | "CUP") =>
  sale.paid && !["CANCELLED", "REFUNDED"].includes(sale.status || "")
    ? Math.max(
        0,
        cents(
          sale[`total${currency}`] - (sale[`totalRefunded${currency}`] || 0),
        ),
      )
    : 0;

/** Append dated cash changes without rewriting previous collections or legacy sales. */
export function nextCashEvents(
  previous: CashSale | null,
  current: CashSale,
  now = new Date(),
): CashEvent[] {
  const events = previous?.cashEvents ? [...previous.cashEvents] : [];
  if (
    previous &&
    previous.cashEvents === undefined &&
    (balance(previous, "USD") || balance(previous, "CUP"))
  ) {
    events.push({
      at: previous.createdAt || now,
      usd: balance(previous, "USD"),
      cup: balance(previous, "CUP"),
      kind: "legacy",
    });
  }
  const usd = cents(
    balance(current, "USD") - (previous ? balance(previous, "USD") : 0),
  );
  const cup = cents(
    balance(current, "CUP") - (previous ? balance(previous, "CUP") : 0),
  );
  if (usd || cup)
    events.push({
      at: now,
      usd,
      cup,
      kind:
        current.status === "CANCELLED"
          ? "cancellation"
          : current.paid !== previous?.paid
            ? current.paid
              ? "payment"
              : "payment-reversal"
            : "refund",
    });
  return events;
}
