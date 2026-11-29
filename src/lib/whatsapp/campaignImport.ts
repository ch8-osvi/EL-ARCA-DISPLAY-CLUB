export type ImportedContact = { phone: string; name: string };
export function campaignPhone(value: string, country = "53") {
  const raw = value.trim();
  if (
    raw.startsWith("-") ||
    (raw.match(/\(/g) || []).length !== (raw.match(/\)/g) || []).length
  )
    return "";
  if (!/^[+\d\s().-]+$/.test(raw) || !/^[1-9]\d{0,2}$/.test(country)) return "";
  if (
    (raw.match(/\+/g) || []).length > 1 ||
    (raw.includes("+") && !raw.startsWith("+"))
  )
    return "";
  let phone = raw.replace(/\D/g, "");
  if (phone.startsWith("00")) phone = phone.slice(2);
  else if (!raw.startsWith("+") && phone.length === 8) phone = country + phone;
  return /^[1-9]\d{7,14}$/.test(phone) ? phone : "";
}
function csvRows(input: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (c === '"') {
      if (quoted && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (!field || quoted) {
        closed = quoted;
        quoted = !quoted;
      } else throw new Error("Comillas CSV inválidas.");
    } else if (!quoted && (c === "," || c === ";")) {
      row.push(field);
      field = "";
      closed = false;
    } else if (!quoted && (c === "\n" || c === "\r")) {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      field = "";
      closed = false;
    } else {
      if (closed && !quoted && c.trim())
        throw new Error("Texto después de comillas CSV.");
      field += c;
    }
    if (rows.length > 1001) throw new Error("El archivo supera 1000 filas.");
  }
  if (quoted) throw new Error("Hay comillas CSV sin cerrar.");
  row.push(field);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
export function importCampaignContacts(input: string, country = "53") {
  if (
    typeof input !== "string" ||
    new TextEncoder().encode(input).length > 1048576
  )
    throw new Error("La lista supera 1 MB.");
  const rows = csvRows(input.replace(/^\uFEFF/, ""));
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  const header = rows[0]?.map(normalize) || [],
    phoneColumn = header.indexOf("telefono"),
    nameColumn = header.indexOf("nombre");
  const data =
    phoneColumn >= 0 ? rows.slice(1) : rows.flatMap((r) => r.map((v) => [v]));
  if (data.length > 1000) throw new Error("La lista supera 1000 filas.");
  const contacts: ImportedContact[] = [],
    rejected: { row: number; value: string; reason: string }[] = [],
    duplicates: string[] = [],
    seen = new Set<string>();
  data.forEach((row, i) => {
    const value = (row[phoneColumn >= 0 ? phoneColumn : 0] || "").trim(),
      phone = campaignPhone(value, country);
    if (
      !phone ||
      (phoneColumn >= 0 &&
        nameColumn >= 0 &&
        /^[=+@-]/.test((row[nameColumn] || "").trim()))
    ) {
      rejected.push({
        row: i + 1 + (phoneColumn >= 0 ? 1 : 0),
        value: value.slice(0, 100),
        reason: "Número o formato inválido",
      });
      return;
    }
    if (seen.has(phone)) {
      duplicates.push(phone);
      return;
    }
    seen.add(phone);
    contacts.push({
      phone,
      name:
        phoneColumn >= 0 && nameColumn >= 0
          ? (row[nameColumn] || "")
              .replace(/[\u0000-\u001f]/g, " ")
              .slice(0, 100)
          : "",
    });
  });
  return { contacts, rejected, duplicates, overLimit: contacts.length > 100 };
}
export const isCampaignOptOut = (text: string) =>
  /^(?:BAJA|STOP|NO\s+M[AÁ]S\s+NOVEDADES)[.!?]*$/i.test(text.trim());
