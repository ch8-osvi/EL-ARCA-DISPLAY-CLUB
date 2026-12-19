import type { WorkBook } from "xlsx";
import type { Product } from "./types";
import {
  CATEGORIES,
  productCategory,
  productDisplayModel,
  type ProductCategory,
} from "./categories";
import { getCanonicalBrand } from "./brandUtils";
import { parseCatalogNumber } from "./catalogNumbers";

function categorySheet(products: Product[]) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const s = (style: any) => style;

  const BRAND_HEADER = s({
    font: { bold: true, sz: 12, color: { rgb: "FFFFFF" }, name: "Arial" },
    fill: { patternType: "solid", fgColor: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center" },
  });

  const COL_HDR = s({
    font: { bold: true, sz: 11, color: { rgb: "000000" }, name: "Arial" },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  });

  const PRICE_HDR = s({
    font: { bold: true, sz: 11, color: { rgb: "5B9BD5" }, name: "Arial" },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  });

  const DATA = s({
    font: { sz: 11, color: { rgb: "000000" }, name: "Arial" },
    alignment: { horizontal: "center", vertical: "center", wrapText: true },
  });

  const PRICE_DATA = s({
    font: { bold: true, sz: 11, color: { rgb: "5B9BD5" }, name: "Arial" },
    alignment: { horizontal: "center", vertical: "center" },
    numFmt: "$#,##0.00",
  });

  const COLS = ["A", "B", "C", "D", "E", "F", "G", "H", "I"];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const ws: Record<string, any> = {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const merges: any[] = [];

  const grouped = new Map<string, Product[]>();
  products.forEach((p) => {
    const brand = getCanonicalBrand(p.marca);
    if (!grouped.has(brand)) grouped.set(brand, []);
    grouped.get(brand)!.push(p);
  });
  // Sort brands by the number of products they have (highest first)
  const sortedBrands = Array.from(grouped.keys()).sort((a, b) => {
    return grouped.get(b)!.length - grouped.get(a)!.length;
  });

  let row = 0;

  // Header row
  const headers = [
    "MARCA",
    "MODELO",
    "CALIDAD",
    "PRECIO \nUSD",
    "",
    "",
    "UNIDADES",
    "CATEGORIA",
    "ID",
  ];
  headers.forEach((h, ci) => {
    ws[`${COLS[ci]}${row + 1}`] = {
      v: h,
      t: "s",
      s: ci === 3 ? PRICE_HDR : COL_HDR,
    };
  });
  row++;

  const getCalidadStyle = (calidad: string) => {
    const c = calidad.toUpperCase().trim();
    const baseFont = { sz: 11, name: "Arial" };
    const baseAlign = {
      horizontal: "center",
      vertical: "center",
      wrapText: true,
    };

    if (c === "ORIGINAL C/M" || c === "INCELL C/M" || c === "OLED C/M") {
      return s({
        font: { ...baseFont, bold: true, color: { rgb: "000000" } },
        alignment: baseAlign,
      });
    }
    if (c.includes("AMOLED C/M") || c.includes("OLED SOFT")) {
      return s({
        font: { ...baseFont, bold: true, color: { rgb: "8A2BE2" } },
        alignment: baseAlign,
      }); // Violet
    }
    if (c.includes("MECHANIC")) {
      return s({
        font: { ...baseFont, bold: true, color: { rgb: "FF0000" } },
        alignment: baseAlign,
      }); // Red
    }
    return DATA;
  };

  sortedBrands.forEach((brand) => {
    const items = grouped.get(brand)!;

    // Brand header row (black background)
    ws[`A${row + 1}`] = { v: "", t: "s", s: BRAND_HEADER };
    ws[`B${row + 1}`] = { v: brand, t: "s", s: BRAND_HEADER };
    for (let c = 2; c < 7; c++) {
      ws[`${COLS[c]}${row + 1}`] = { v: "", t: "s", s: BRAND_HEADER };
    }
    merges.push({ s: { r: row, c: 1 }, e: { r: row, c: 3 } });
    row++;

    // Data rows
    items.forEach((p) => {
      ws[`A${row + 1}`] = { v: p.marca, t: "s", s: DATA };
      ws[`B${row + 1}`] = { v: p.modelo, t: "s", s: DATA };
      ws[`C${row + 1}`] = {
        v: p.calidad,
        t: "s",
        s: getCalidadStyle(p.calidad),
      };
      ws[`D${row + 1}`] = { v: p.precio, t: "n", s: PRICE_DATA };
      ws[`E${row + 1}`] = { v: "", t: "s", s: DATA };
      ws[`F${row + 1}`] = { v: "", t: "s", s: DATA };
      ws[`I${row + 1}`] = { v: p.id, t: "s", s: DATA };
      ws[`H${row + 1}`] = {
        v: productCategory(p.categoria),
        t: "s",
        s: DATA,
      };
      ws[`G${row + 1}`] = { v: Number(p.stock) || 0, t: "n", s: DATA };
      row++;
    });
  });

  ws["!ref"] = `A1:I${row}`;
  ws["!merges"] = merges;
  ws["!cols"] = [
    { wch: 15 }, // A: MARCA
    { wch: 45 }, // B: MODELO
    { wch: 20 }, // C: CALIDAD
    { wch: 15 }, // D: PRECIO USD
    { wch: 5 }, // E
    { wch: 5 }, // F
    { wch: 12 }, // G: UNIDADES
    { wch: 18 }, // H: CATEGORIA
    { wch: 42 }, // I: ID estable
  ];
  // No ws['!rows'] so Excel auto-fits the row heights for multi-line wrapped text

  return ws;
}

export function buildCatalogWorkbook(
  products: Product[],
  writer: typeof import("xlsx-js-style"),
) {
  const book = writer.utils.book_new();
  for (const category of CATEGORIES) {
    const rows = products.filter(
      (product) => productCategory(product.categoria) === category.id,
    );
    writer.utils.book_append_sheet(book, categorySheet(rows), category.label);
  }
  return book;
}

type ImportedProduct = Omit<Product, "stock"> & { stock?: number };
function readSheet(
  rows: unknown[][],
  sheetCategory: ProductCategory | undefined,
  brandHeadings: Set<number>,
  enforceSheetCategory: boolean,
) {
  // Helper: safe string clean (collapses whitespace/newlines)
  const cleanStr = (val: unknown): string =>
    val != null
      ? String(val).replace(/\n/g, " ").replace(/\s+/g, " ").trim()
      : "";

  // -----------------------------------------------------------------
  // Step 1: Find which row is the header row (has MARCA/MODELO/PRECIO)
  // and resolve column indices by NAME so we're independent of position.
  // -----------------------------------------------------------------
  let colMarca = 0;
  let colModelo = 1;
  let colCalidad = 2;
  let colCategoria = -1;
  let colId = -1;
  let colPrecio = 3;
  let colStock = 6; // Column G default (UNIDADES)
  let headerRowIdx = -1;

  for (let r = 0; r < Math.min(10, rows.length); r++) {
    const row = rows[r];
    if (!row || !Array.isArray(row)) continue;
    let foundHeader = false;
    let namedStockColumn = -1;
    let usdPriceColumn = -1;
    let namedPriceColumn = -1;
    let hasCupPrice = false;
    row.forEach((cell, idx) => {
      const s = cleanStr(cell).toUpperCase();
      if (s === "ID") {
        colId = idx;
      } else if (s === "MARCA") {
        colMarca = idx;
        foundHeader = true;
      } else if (s === "MODELO") {
        colModelo = idx;
        foundHeader = true;
      } else if (s === "CATEGORIA" || s === "CATEGORÍA") {
        colCategoria = idx;
      } else if (s === "CALIDAD") {
        colCalidad = idx;
      }
      // "PRECIO \nUSD" or "PRECIO USD" or just "PRECIO"
      else if (
        s.startsWith("PRECIO") ||
        s === "CUP" ||
        (s.includes("USD") && !s.includes("UNIDAD"))
      ) {
        if (/\bCUP\b/.test(s)) hasCupPrice = true;
        else if (/\bUSD\b/.test(s)) usdPriceColumn = idx;
        else namedPriceColumn = idx;
      }
      // "UNIDADES" or "STOCK" or "CANTIDAD"
      else if (
        s.includes("UNIDAD") ||
        s.includes("STOCK") ||
        s.includes("CANT")
      ) {
        namedStockColumn = idx;
      }
    });
    if (foundHeader) {
      if (usdPriceColumn >= 0) colPrecio = usdPriceColumn;
      else if (namedPriceColumn >= 0) colPrecio = namedPriceColumn;
      else if (hasCupPrice)
        throw new Error("El catálogo requiere una columna de precio en USD.");
      // With named headers, an absent stock column means preserve stock.
      colStock = namedStockColumn;
      headerRowIdx = r;
      break;
    }
  }

  // -----------------------------------------------------------------
  // Step 2: Iterate ALL raw rows, skip the header row, parse products.
  // Brand section headers (e.g. row with MODELO="SAMSUNG" and no price)
  // are used to fill in the currentBrand for rows that lack MARCA.
  // -----------------------------------------------------------------
  const parsedProducts: ImportedProduct[] = [];
  let currentBrand = "VARIOS";
  let skippedNoPriceCount = 0;

  // Canonical brand names that can appear as section headers
  const BRAND_KEYWORDS = [
    "SAMSUNG",
    "IPHONE",
    "XIAOMI",
    "REDMI",
    "POCO",
    "MOTOROLA",
    "HUAWEI",
    "HONOR",
    "INFINIX",
    "TECNO",
    "ITEL",
    "OPPO",
    "REALME",
    "NARZO",
    "RENO",
    "ZTE",
    "NUBIA",
    "TCL",
    "ALCATEL",
    "LG",
    "VIVO",
    "BLACKVIEW",
    "NOKIA",
  ];

  for (let i = 0; i < rows.length; i++) {
    if (i === headerRowIdx) continue; // skip header row itself

    const row = rows[i];
    if (!row || row.length === 0) continue;

    const rawMarca = cleanStr(row[colMarca]);
    const rawModelo = cleanStr(row[colModelo]);
    const rawCalidad = cleanStr(row[colCalidad]);
    const rawPrecio = row[colPrecio];
    // Stock can be null when defval:null — that means blank cell
    const rawStock = row[colStock];

    // Completely empty row → skip
    if (!rawMarca && !rawModelo) continue;

    // Detect brand-section header rows:
    // These have no price AND the modelo (or marca) contains only a brand name.
    const noPriceCell =
      rawPrecio === null || rawPrecio === undefined || rawPrecio === "";
    const upperMod = rawModelo.toUpperCase();
    const upperMarca = rawMarca.toUpperCase();

    // Row is a brand header if: no price AND (modelo is a known brand keyword, or marca is set but modelo is empty)
    if (noPriceCell) {
      const isBrandHeader =
        (!rawModelo && rawMarca) ||
        (brandHeadings.has(i) && !rawMarca && !rawCalidad) ||
        BRAND_KEYWORDS.some(
          (b) =>
            upperMod === b ||
            (upperMod.length < 40 && upperMod.includes(b) && !rawCalidad),
        );

      if (isBrandHeader) {
        currentBrand = (rawMarca || rawModelo).toUpperCase();
        continue;
      }
    }

    // Skip the repeated header row (MODELO/MARCA text as values)
    if (upperMod === "MODELO" || upperMarca === "MARCA") continue;

    // ------ PRICE ------
    const priceNum = parseCatalogNumber(rawPrecio);
    if (noPriceCell) {
      if (rawModelo) skippedNoPriceCount++; // only count real product rows
      continue;
    }

    if (!Number.isFinite(priceNum) || priceNum < 0)
      throw new Error(`Fila ${i + 1}: precio inválido`);

    // ------ STOCK ------
    let stockNum = 0;
    if (
      rawStock !== null &&
      rawStock !== undefined &&
      String(rawStock).trim() !== ""
    ) {
      const s = parseCatalogNumber(rawStock);
      if (!Number.isSafeInteger(s) || s < 0 || s > 10000)
        throw new Error(
          `Fila ${i + 1}: stock debe ser un entero entre 0 y 10.000`,
        );
      stockNum = s;
    }

    const finalBrand = (rawMarca || currentBrand || "VARIOS")
      .toUpperCase()
      .trim();
    const finalModel = rawModelo.toUpperCase().trim();

    const category = cleanStr(row[colCategoria]) || sheetCategory;
    const categoryId = productCategory(category);
    if (enforceSheetCategory && categoryId !== sheetCategory)
      throw new Error(
        `Fila ${i + 1}: la categoría del producto no coincide con la hoja.`,
      );
    parsedProducts.push({
      id:
        colId >= 0 && cleanStr(row[colId])
          ? cleanStr(row[colId])
          : `import-${crypto.randomUUID()}`,
      marca: finalBrand,
      categoria: categoryId,
      modelo: productDisplayModel(finalModel, category),
      calidad: (rawCalidad || "ORIGINAL").toUpperCase().trim(),
      precio: priceNum,
      stock:
        row[colStock] == null || cleanStr(row[colStock]) === ""
          ? undefined
          : stockNum,
    });
  }

  return { parsedProducts, skippedNoPriceCount };
}

export function readCatalogWorkbook(
  book: WorkBook,
  reader: typeof import("xlsx"),
) {
  const categorySheets = book.SheetNames.flatMap((name) => {
    try {
      return [{ name, category: productCategory(name) }];
    } catch {
      return [];
    }
  });
  // Historic one-sheet catalogs may include several explicit categories in DISPLAYS.
  const legacySheet =
    book.SheetNames.find((name) => name.trim().toUpperCase() === "CATALOGO") ??
    book.SheetNames[0];
  const sheets = categorySheets.length
    ? categorySheets
    : legacySheet
      ? [{ name: legacySheet, category: undefined }]
      : [];
  const parsedProducts: ImportedProduct[] = [];
  let skippedNoPriceCount = 0;
  for (const { name, category } of sheets) {
    const sheet = book.Sheets[name];
    const rows = reader.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: null,
      range: 0,
    });
    // The exported brand heading merges B:D and may contain any brand name.
    const brandHeadings = new Set(
      (sheet["!merges"] ?? [])
        .filter(({ s, e }) => s.r === e.r && s.c === 1 && e.c === 3)
        .map(({ s }) => s.r),
    );
    try {
      const result = readSheet(
        rows,
        category,
        brandHeadings,
        categorySheets.length > 1,
      );
      for (const product of result.parsedProducts) parsedProducts.push(product);
      skippedNoPriceCount += result.skippedNoPriceCount;
    } catch (error) {
      throw new Error(
        name +
          " — " +
          (error instanceof Error ? error.message : "Hoja inválida"),
      );
    }
  }
  return { parsedProducts, skippedNoPriceCount };
}
