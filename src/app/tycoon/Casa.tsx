import { useState } from "react";
import {
  fitout,
  upgrades,
  finishes,
  lowPower,
  lot,
  sizes,
  market,
  period,
  products,
  artSrc,
  shiftTicks,
  type State,
} from "./engine";
export const logo = "/elarcagame/logo-game.webp";
export function Welcome({
  s,
  ready,
  saved,
  profile,
  enter,
}: {
  s: State;
  ready: boolean;
  saved: boolean;
  profile: React.ReactNode;
  enter: (fresh: boolean, prepare?: boolean) => void;
}) {
  const [mode, change] = useState("");
  return (
    <section className="welcome" aria-label="Inicio">
      <div className="crest">
        <img src={logo} alt="EL ARCA TYCOON" />
        <p>CIENFUEGOS · CUBA</p>
        {mode === "help" ? (
          <>
            <h2>Tu primer día con Noé</h2>
            <p>
              Toca la nevera y después al cliente con la burbuja verde. Para
              caminar, toca el suelo. En PC, usa 1–7 para recoger y Espacio para
              entregar.
            </p>
            <p>
              El reloj abre la Agenda. Allí puedes preparar la mañana y aceptar
              retos. Repón en Almacén y practica en Pausa.
            </p>
            <button onClick={() => change("")}>Volver</button>
          </>
        ) : mode === "reset" ? (
          <>
            <h2>¿Empezar desde cero?</h2>
            <p>
              Perderás tu partida del día {period(s).day}, con {s.sales} ventas
              y {s.money} monedas en este navegador.
            </p>
            <button onClick={() => change("")}>Conservar mi partida</button>
            <button onClick={() => enter(true)}>
              Borrar y empezar de nuevo
            </button>
          </>
        ) : ready ? (
          <>
            {saved && (
              <>
                <button className="gold" onClick={() => enter(false)}>
                  Continuar
                </button>
                <small>
                  Día {period(s).day} · {s.sales} ventas · {s.money} monedas
                </small>
                {s.lesson !== 1 &&
                  !s.challenge &&
                  s.clock % shiftTicks < 1200 &&
                  !s.prep && (
                    <button onClick={() => enter(false, true)}>
                      Preparar la mañana
                    </button>
                  )}
              </>
            )}
            <button
              className={saved ? "" : "gold"}
              onClick={() => (saved ? change("reset") : enter(true))}
            >
              Nueva partida
            </button>
            <button onClick={() => change("help")}>Cómo jugar</button>
            {profile}
          </>
        ) : (
          <p>Cargando…</p>
        )}
      </div>
    </section>
  );
}
export function Fixtures({ owned, stage }: { owned: number[]; stage: number }) {
  return (
    <>
      <img className="interior" src="/elarcagame/casa.svg" alt="" />
      <img src="/elarcagame/mostrador.webp" className="counter" alt="" />
      <img
        src="/elarcagame/vitrina.svg"
        className="counter displayFront"
        alt=""
      />
      <div className={"glass" + (owned.includes(7) ? " showcase" : "")}>
        {["#ffae59", "#89c3d5", "#b490d3", "#ea806a", "#5ebcaa"]
          .slice(0, owned.includes(7) ? 5 : 3)
          .map((c) => (
            <i key={c} style={{ backgroundColor: c }} />
          ))}
      </div>
      {stage > 0 && (
        <>
          <div className="lightstrip" />
          <div className="wallCases">
            {["#72c6cd", "#dc7849", "#eeb84d", "#9e90db"].map((c) => (
              <i key={c} style={{ backgroundColor: c }} />
            ))}
          </div>
        </>
      )}
      {stage === 2 && (
        <>
          <div className="runner" />
          <div className="cornice" />
          <div className="sideLight" />
        </>
      )}
      {owned.includes(1) && (
        <div className="toolBoard">
          <i />
          <i />
          <i />
          <i />
        </div>
      )}
      {owned.includes(2) && <div className="cncLamp" />}
      {owned.includes(5) && <div className="extension" />}
      {owned.includes(8) && <div className="litFridge" />}
      {owned.includes(9) && (
        <div className="palms">
          <i />
          <i />
        </div>
      )}
      {owned.includes(10) && <div className="storeBoxes" />}
      {owned.includes(11) && <div className="powerBox">ϟ</div>}
      {owned.includes(12) && <div className="taskLamp" />}
    </>
  );
}
export function Preview({ s }: { s: State }) {
  const [choice, pick] = useState(0);
  const { stage, count } = fitout(s);
  const next = fitout({
    ...s,
    owned: s.owned.includes(choice) ? s.owned : [...s.owned, choice],
  });
  const targets = [
    [7, "Vitrina"],
    [8, "Nevera"],
    [1, "Taller"],
    [2, "CNC"],
    [5, "Mostrador"],
    [9, "Jardín"],
    [10, "Almacén"],
    [11, "Generador"],
    [12, "Kit"],
  ] as const;
  return (
    <details className="tour">
      <summary>Ver antes de comprar · {finishes[stage]}</summary>
      <small>
        {count} mejoras del local · Galería con 2 · Gran Salón con 5, 40 ventas
        y día 4
      </small>
      <select
        aria-label="Vista previa"
        value={choice}
        onChange={(e) => pick(Number(e.target.value))}
      >
        <option value={0}>Local actual</option>
        {targets.map(([n, label]) => (
          <option key={n} value={n}>
            {label}
            {s.owned.includes(n) ? " ✓" : ""}
          </option>
        ))}
      </select>
      {!!choice && (
        <small>
          {upgrades[choice].name} ·{" "}
          {s.owned.includes(choice)
            ? "Instalada"
            : upgrades[choice].cost + " monedas"}
          {choice === 1
            ? " · Habilita reparaciones y citas"
            : choice === 2
              ? " · Recibe encargos de grabado"
              : choice === 5
                ? " · Atiende a cuatro clientes"
                : ""}
        </small>
      )}
      <div className={"mini room stage" + next.stage} aria-hidden="true">
        <Fixtures
          key={choice}
          stage={next.stage}
          owned={[...s.owned, choice]}
        />
        {products.slice(0, 5).map((p, i) => (
          <div
            key={i}
            className={
              "station st" +
              i +
              (i >= 3 && ![...s.owned, choice].includes(i - 2)
                ? " pending"
                : "")
            }
          >
            <img src={artSrc(p.station)} alt="" />
          </div>
        ))}
      </div>
      <small>Vista previa · {finishes[next.stage]}</small>
    </details>
  );
}
type Props = { s: State; act: (a: string, i?: number) => void };
export function Wholesale({ s, act }: Props) {
  const [i, choose] = useState(0);
  const d = s.delivery;
  const days = (n: number) =>
    (n / shiftTicks).toLocaleString("es", { maximumFractionDigits: 2 });
  return (
    <div className="lots">
      {d ? (
        <article>
          <strong>
            {sizes[d.size]} × {products[d.product].name} · Pagado
          </strong>
          {d.due > s.clock ? (
            <p>
              Llega en {days(d.due - s.clock)} días ·{" "}
              {Math.ceil((d.due - s.clock) / 20)} s de juego
            </p>
          ) : (
            <button onClick={() => act("receive", d.id)}>
              Recoger y colocar en stock
            </button>
          )}
        </article>
      ) : (
        <details>
          <summary>Lotes mayoristas · Ahorra hasta 20 %</summary>
          <small>
            Un envío a la vez. El reloj avanza al jugar. Recoge la caja al
            llegar.
          </small>
          <select
            aria-label="Producto del lote"
            value={i}
            onChange={(e) => choose(Number(e.target.value))}
          >
            {market(s)
              .filter((n) => n !== 2)
              .map((n) => (
                <option key={n} value={n}>
                  {products[n].name}
                </option>
              ))}
          </select>
          {sizes.map((n, k) => {
            const info = lot(i, k);
            return (
              <article key={k}>
                <b>Ahorras {info.saving} monedas</b>
                <small>
                  {days(info.wait)} días · {info.wait / 20} s de juego
                </small>
                <button
                  disabled={s.money < info.total}
                  onClick={() => act("lot", i * 3 + k)}
                >
                  Pedir {n} · {info.total} monedas
                </button>
              </article>
            );
          })}
        </details>
      )}
    </div>
  );
}
export function Door({ s, act }: Props) {
  const d = s.delivery;
  const o = s.orders.find((o) => o.prepared !== undefined && o.entry > 0);
  return (
    <>
      {d && d.due <= s.clock && (
        <button
          className="shipment"
          aria-label={
            "Recoger y colocar en stock · " +
            sizes[d.size] +
            " " +
            products[d.product].name
          }
          onClick={(e) => {
            e.stopPropagation();
            act("receive", d.id);
          }}
        >
          <i />
          <span>Recoger ×{sizes[d.size]}</span>
        </button>
      )}
      {o && (
        <span className="returning">
          Cita #{o.id} · {Math.ceil(o.entry / 20)} s
        </span>
      )}
      {lowPower(s) && (
        <span className="outage">
          Ahorro · {Math.ceil((s.outage - s.clock) / 20)} s
        </span>
      )}
    </>
  );
}
