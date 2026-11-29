import { Sale } from "./models/Sale";
import { fuzzyMatchGeneric } from "./searchUtils";
import { getHavanaDateKey, getHavanaDaysAgoKey } from "./dateUtils";
export class HistoryQueryError extends Error {}
export async function salesHistoryPage(params: URLSearchParams) {
  const page = Number(params.get("page") || 1),
    size = Number(params.get("size") || 25);
  const q = (params.get("q") || "").trim();
  const status = params.get("status") || "ALL",
    period = params.get("period") || "ALL",
    currency = params.get("currency") || "ALL",
    brand = params.get("brand") || "ALL",
    sort = params.get("sort") || "RECENT";
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > 100000 ||
    ![25, 50].includes(size) ||
    q.length > 200 ||
    brand.length > 200 ||
    !["ALL", "PAID", "PENDING", "REFUNDED", "CANCELLED"].includes(status) ||
    !["ALL", "TODAY", "YESTERDAY", "WEEK", "MONTH"].includes(period) ||
    !["ALL", "USD", "CUP"].includes(currency) ||
    !["RECENT", "OLDEST", "AMOUNT_DESC", "AMOUNT_ASC"].includes(sort)
  )
    throw new HistoryQueryError("Filtros de historial inválidos");
  const filter: Record<string, any> = {};
  if (currency !== "ALL") filter.currency = currency;
  if (status === "PAID") {
    filter.paid = true;
    filter.status = { $nin: ["CANCELLED", "REFUNDED"] };
  }
  if (status === "PENDING") {
    filter.paid = false;
    filter.status = { $nin: ["CANCELLED", "REFUNDED"] };
    filter.$expr = {
      $gt: [
        { $subtract: ["$totalUSD", { $ifNull: ["$totalRefundedUSD", 0] }] },
        0,
      ],
    };
  }
  if (status === "REFUNDED")
    filter.status = { $in: ["REFUNDED", "PARTIALLY_REFUNDED"] };
  if (status === "CANCELLED") filter.status = "CANCELLED";
  if (brand !== "ALL")
    filter["items.marca"] = new RegExp(
      "^\\s*" + brand.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*$",
      "i",
    );
  if (period !== "ALL") {
    const today = getHavanaDateKey();
    const day = {
      $dateToString: {
        date: "$createdAt",
        format: "%Y-%m-%d",
        timezone: "America/Havana",
      },
    };
    const condition =
      period === "TODAY"
        ? { $eq: [day, today] }
        : period === "YESTERDAY"
          ? { $eq: [day, getHavanaDaysAgoKey(1)] }
          : period === "WEEK"
            ? { $gte: [day, getHavanaDaysAgoKey(7)] }
            : { $eq: [{ $substrBytes: [day, 0, 7] }, today.slice(0, 7)] };
    filter.$expr = filter.$expr
      ? { $and: [filter.$expr, condition] }
      : condition;
  }
  const sortSpec: Record<string, 1 | -1> =
    sort === "OLDEST"
      ? { createdAt: 1, _id: 1 }
      : sort === "AMOUNT_DESC"
        ? { totalUSD: -1, createdAt: -1, _id: -1 }
        : sort === "AMOUNT_ASC"
          ? { totalUSD: 1, createdAt: -1, _id: -1 }
          : { createdAt: -1, _id: -1 };
  const [totalCount, rawBrands] = await Promise.all([
    Sale.countDocuments({}),
    Sale.distinct("items.marca"),
  ]);
  const summary = {
    totalUSD: 0,
    totalCUP: 0,
    paidUSD: 0,
    paidCUP: 0,
    pendingUSD: 0,
    pendingCUP: 0,
  };
  let matched = 0;
  let selected: string[] = [];
  let lastPage: string[] = [];
  // Keep the existing fuzzy matcher, including typos and accent handling. Scan a
  // slim server cursor, never send every invoice to the browser or truncate search.
  const cursor = Sale.find(filter)
    .select(
      "orderNumber clientName clientPhone currency items.modelo items.marca items.calidad refunds.reason totalUSD totalCUP totalRefundedUSD totalRefundedCUP paid status createdAt",
    )
    .sort(sortSpec)
    .lean()
    .cursor();
  for await (const sale of cursor) {
    if (
      q &&
      !fuzzyMatchGeneric(
        [
          sale.orderNumber,
          sale.clientName,
          sale.clientPhone,
          ...sale.items.flatMap((i) => [i.modelo, i.marca, i.calidad]),
          ...(sale.refunds || []).map((r) => r.reason),
        ],
        q,
      )
    )
      continue;
    if (matched % size === 0) lastPage = [];
    lastPage.push(String(sale._id));
    if (matched >= (page - 1) * size && matched < page * size)
      selected.push(String(sale._id));
    matched++;
    if (sale.status === "CANCELLED") continue;
    const c = sale.currency === "CUP" ? "CUP" : "USD";
    const amount = Math.max(
      0,
      (c === "CUP" ? sale.totalCUP : sale.totalUSD) -
        (c === "CUP" ? sale.totalRefundedCUP || 0 : sale.totalRefundedUSD || 0),
    );
    summary[`total${c}`] += amount;
    summary[`${sale.paid ? "paid" : "pending"}${c}`] += amount;
  }
  const pageCount = Math.max(1, Math.ceil(matched / size));
  const actualPage = Math.min(page, pageCount);
  if (page > pageCount) selected = lastPage;
  const documents = selected.length
    ? await Sale.find({ _id: { $in: selected } })
        .select("-cashEvents")
        .lean()
    : [];
  const byId = new Map(documents.map((s) => [String(s._id), s]));
  return {
    success: true,
    sales: selected.map((id) => byId.get(id)).filter(Boolean),
    totalCount,
    filteredCount: matched,
    page: actualPage,
    pageCount,
    pageSize: size,
    brands: [
      ...new Set(
        rawBrands
          .filter((b) => typeof b === "string")
          .map((b) => String(b).trim().toUpperCase())
          .filter(Boolean),
      ),
    ].sort(),
    filteredSummary: Object.fromEntries(
      Object.entries(summary).map(([k, v]) => [
        k,
        Math.round((v + Number.EPSILON) * 100) / 100,
      ]),
    ),
  };
}
