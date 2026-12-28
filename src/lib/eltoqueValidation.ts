export const ELTOQUE_REFRESH_MS = 60 * 60 * 1000;
export const ELTOQUE_STALE_MS = 2 * ELTOQUE_REFRESH_MS;

export function legacy(body: unknown, now = new Date()) {
  const data = body as {
    date?: unknown;
    hour?: unknown;
    minutes?: unknown;
    seconds?: unknown;
    tasas?: { USD?: unknown };
  };
  const rate = data?.tasas?.USD;
  if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 1)
    throw new Error("USD/CUP inválido");
  if (typeof data.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(data.date))
    throw new Error("Fecha ausente o inválida");
  const day = Date.parse(data.date + "T00:00:00Z");
  if (
    !Number.isFinite(day) ||
    new Date(day).toISOString().slice(0, 10) !== data.date ||
    Math.abs(Date.parse(now.toISOString().slice(0, 10) + "T00:00:00Z") - day) >
      86400000
  )
    throw new Error("Fecha de elTOQUE fuera del período esperado");
  for (const [value, max] of [
    [data.hour, 23],
    [data.minutes, 59],
    [data.seconds, 59],
  ] as const) {
    if (
      typeof value !== "number" ||
      !Number.isInteger(value) ||
      value < 0 ||
      value > max
    )
      throw new Error("Hora de elTOQUE inválida");
  }

  const providerDate =
    data.date +
    " " +
    [data.hour, data.minutes, data.seconds]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  const periodTo = instant(providerDate, now);
  checkAge(periodTo, now);
  return {
    rate,
    providerDate,
    periodTo,
    periodFrom: new Date(+periodTo - 86400000),
    version: "v1",
    calculation: null,
  };
}

const zone = "America/Havana";
const clock = new Intl.DateTimeFormat("sv-SE", {
  timeZone: zone,
  dateStyle: "short",
  timeStyle: "medium",
});
export function dayKey(now: Date, days = 0) {
  const midnight = Date.parse(clock.format(now).slice(0, 10) + "T00:00:00Z");
  return new Date(midnight - days * 86400000).toISOString().slice(0, 10);
}
function instant(value: unknown, now: Date) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)
  )
    throw Error("Fecha inválida");
  const wall = Date.parse(value.replace(" ", "T") + "Z");
  // Resolve both Cuban offsets, including the repeated hour at the end of DST.
  const match = [4, 5]
    .map((h) => new Date(wall + h * 3600000))
    .filter((d) => clock.format(d) === value && +d <= +now + 300000)
    .pop();
  if (!match) throw Error("Hora de Cuba inválida");
  return match;
}
function checkAge(end: Date, now: Date) {
  if (+now - +end >= ELTOQUE_STALE_MS) throw Error("Referencia vencida");
}
type Quote = { moneda: string; valor: number; calculo: string; fecha: string };
function valid(q: Quote) {
  return (
    Number.isFinite(q.valor) &&
    q.valor >= 1 &&
    ["ema", "mediana"].includes(q.calculo)
  );
}
export function parseElToqueResponse(
  body: unknown,
  now = new Date(),
  version = "v1",
) {
  if (version === "v1") return legacy(body, now);
  const d = body as {
    fecha: string;
    hora: string;
    zona_horaria: string;
    ventana: { desde: string; hasta: string };
    tasas: Quote[];
  };
  const usd = d.tasas.filter((q) => q.moneda === "USD");
  if (d.zona_horaria !== zone || usd.length !== 1 || !valid(usd[0]))
    throw Error("USD inválido");
  const providerDate = d.fecha + " " + d.hora;
  const published = instant(providerDate, now);
  const periodFrom = instant(d.ventana.desde, now),
    periodTo = instant(d.ventana.hasta, now);
  checkAge(periodTo, now);
  if (
    +periodTo > +published ||
    Math.abs(+periodTo - +periodFrom - 86400000) > 3600000
  )
    throw Error("Ventana inválida");
  return {
    rate: usd[0].valor,
    version,
    calculation: usd[0].calculo,
    providerDate,
    periodFrom,
    periodTo,
  };
}
export function parseHistory(body: unknown, now: Date) {
  const d = body as {
    zona_horaria: string;
    monedas: { moneda: string; dias: Quote[] }[];
  };
  const rows = d.monedas.filter((m) => m.moneda === "USD");
  if (d.zona_horaria !== zone || rows.length !== 1)
    throw Error("Histórico inválido");
  const dates = new Set(Array.from({ length: 92 }, (_, i) => dayKey(now, i)));
  const history = rows[0].dias
    .map((q) => {
      if (!dates.delete(q.fecha) || !valid(q)) throw Error("Día inválido");
      return { date: q.fecha, rate: q.valor };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!history.length || history[history.length - 1].date < dayKey(now, 1))
    throw Error("Histórico vencido");
  return { history };
}
