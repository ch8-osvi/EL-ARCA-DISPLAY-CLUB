export class PaginationError extends Error {}
export function adminPage(value: string | null) {
  if (value === null || value === "") return 1;
  const page = Number(value);
  if (
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000
  )
    throw new PaginationError(
      "Página inválida: usa un entero entre 1 y 10.000",
    );
  return page;
}
