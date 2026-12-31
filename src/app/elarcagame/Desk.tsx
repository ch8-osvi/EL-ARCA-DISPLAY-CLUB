import {
  type State,
  period,
  eventIndex,
  festivals,
  due,
  orderName,
  products,
  assigned,
  owner,
  daily,
  canDeliver,
  service,
  remaining,
  parts,
  partPrice,
  prices,
} from "./engine";
type Props = {
  s: State;
  open: (n: string) => void;
  act: (a: string, i: number) => void;
};
export function Desk({
  s,
  open,
  act,
  side,
  hidden,
}: { side: boolean; hidden: boolean } & Props) {
  const clock = period(s),
    event = festivals[eventIndex(s)],
    goal = daily(s),
    guide = s.lesson === 1;
  return (
    <aside
      inert={hidden}
      className={"desktopDesk " + (side ? "rightDesk" : "leftDesk")}
    >
      {side ? (
        <>
          <h2>
            Mostrador <span>{s.orders.length}</span>
          </h2>
          {s.orders.length === 0 && <p>Esperando visitas…</p>}
          {s.orders.map((o) => {
            const agent = owner(s, o.id),
              ready = canDeliver(s, o),
              waiting = assigned(s, o);
            return (
              <button
                key={o.id}
                className={"slip " + (ready ? "prepared" : "")}
                disabled={!!o.entry || agent >= 0 || waiting || !ready}
                onClick={() => act("give", o.id)}
              >
                <small>
                  #{o.id} ·{" "}
                  {guide ? "Sin límite" : Math.ceil(o.time / 20) + " s"}
                  <b>{due(s, o)} ◉</b>
                </small>
                <strong>{orderName(o)}</strong>
                <small>
                  {service(o)[0]}
                  {o.prepared !== undefined && o.entry
                    ? " · " + Math.ceil(o.entry / 20) + " s"
                    : ""}
                </small>
                <progress max={o.limit} value={o.time} />
                <small>
                  {o.entry
                    ? "Llegando"
                    : agent >= 0
                      ? agent
                        ? "Técnico"
                        : "Dependienta"
                      : waiting
                        ? "En ruta"
                        : ready
                          ? "Entregar ↗"
                          : "Por preparar"}
                </small>
              </button>
            );
          })}
          <div className="deskBlock">
            <h3>Bolsa de Noé</h3>
            <p>{s.bag.map((n) => products[n].name).join(" · ") || "Vacía"}</p>
          </div>
        </>
      ) : (
        <>
          <div className="deskDate">CIENFUEGOS · DÍA {clock.day}</div>
          <h2>
            {guide ? "Guía de Noé" : clock.name}
            <span>
              {guide
                ? "∞"
                : Math.floor(clock.left / 60) +
                  ":" +
                  String(clock.left % 60).padStart(2, "0")}
            </span>
          </h2>
          <div className="deskBlock">
            <h3>Caja de hoy</h3>
            {Object.entries({
              Saldo: s.money,
              Ingresos: s.report.revenue,
              Compras: s.report.cost,
              Comisiones: s.report.commission,
              Premios: s.report.bonus,
            }).map(([k, v]) => (
              <div key={k} className="deskLine">
                {k}
                <b>{v}</b>
              </div>
            ))}
          </div>
          {guide ? (
            <p>
              Recoge la Tukola y entrégalo al primer cliente. El reloj te
              espera.
            </p>
          ) : (
            <>
              <div className="deskBlock">
                <h3>{event[0]}</h3>
                <p>{s.eventStatus === 2 ? "Evento completado" : event[1]}</p>
                <button onClick={() => open("Agenda")}>Abrir agenda</button>
              </div>
              <div className="deskBlock">
                <h3>{goal.label}</h3>
                <progress value={goal.value} max={goal.target} />
                <small>
                  {goal.value} / {goal.target} ·{" "}
                  {s.claimed ? "Cobrado" : "Premio " + goal.reward}
                </small>
              </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
export function Supply({ s, act }: Pick<Props, "s" | "act">) {
  return (
    <details className="parts">
      <summary>
        Repuestos · {s.parts.reduce((a, b) => a + b, 0)} en taller
      </summary>
      <small>
        {prices[s.policy].name} · Cada pedido reserva su pieza hasta cobrar o
        salir. Saldo {s.money}.
      </small>
      {parts.map((p, i) => (
        <div key={i} className="line">
          <span>
            {p.name}
            <small>
              Stock {s.parts[i]} · {remaining(s, i)} libres · Coste {p.cost} ·
              Venta {partPrice(i, s.policy)} · Margen{" "}
              {partPrice(i, s.policy) - p.cost}
              {s.money < p.cost && (
                <small>Te faltan {p.cost - s.money} monedas</small>
              )}
            </small>
          </span>
          <button
            aria-label={"Comprar " + p.name}
            disabled={s.money < p.cost}
            onClick={() => act("part", i)}
          >
            Comprar 1 · {p.cost} monedas
          </button>
        </div>
      ))}
    </details>
  );
}
