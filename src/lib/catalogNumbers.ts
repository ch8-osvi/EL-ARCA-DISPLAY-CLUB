/** Parse spreadsheet amounts without silently stripping signs or rounding stock. */
export function parseCatalogNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" || !value.trim()) return NaN;
  const text = value
    .trim()
    .replace(/^([+-]?)\s*(?:(?:USD|CUP)\s*\$?|\$\s*(?:USD|CUP)?)\s*/i, "$1")
    .replace(/\s*(?:(?:USD|CUP)\s*\$?|\$\s*(?:USD|CUP)?)$/i, "")
    .trim();
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(text))
    return Number(text.replace(",", "."));
  if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(text))
    return Number(text.replace(/\./g, "").replace(",", "."));
  if (/^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(text))
    return Number(text.replace(/,/g, ""));
  if (/^[+-]?\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?:[.,]\d+)?$/.test(text))
    return Number(text.replace(/\s/g, "").replace(",", "."));
  return NaN;
}
