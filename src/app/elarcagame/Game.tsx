"use client";
import { useState, useEffect, useRef } from "react";
import {
  initial,
  period,
  price,
  prices,
  quote,
  owner,
  freeStock,
  pending,
  assigned,
  balance,
  type State,
  restore,
  advance,
  capacity,
  readyFor,
  pack,
  key,
  products,
  slots,
  upgrades,
  type Point,
} from "./engine";
import "./tycoon.css";
function art(name: string, cls = "") {
  return (
    <img
      className={cls}
      draggable={false}
      alt=""
      src={
        "/elarcagame/" +
        name +
        (["charger", "cable"].includes(name) ? ".svg" : ".webp")
      }
    />
  );
}
const accessory = (id: number) => ["phone", "cable", "charger"][id % 3];

const locate = (x: number, y: number) => ({
  left: x / 4 + "%",
  top: y / 4.4 + "%",
  zIndex: Math.round(y),
});
const face = (id: number) =>
  ["local2", "local0", "local1", "local4", "local5", "local3", "girl", "boy"][
    (id - 1) % 8
  ];
const roles = ["Dependienta", "Técnico"];
function Summary({ r, title }: { r: State["report"]; title: string }) {
  return (
    <article className="daily">
      <strong>
        {title}
        <span>
          {balance(r) >= 0 ? "+" : ""}
          {balance(r)} {art("coin", "moneyIcon")}
        </span>
      </strong>
      <small>
        {r.sales} ventas · {r.staff} del equipo · {r.missed} abandonos
      </small>
      <small>
        Cobros {r.revenue} · Compras {r.cost} · Comisiones {r.commission}
      </small>
      <small>
        Inversión {r.invested} · Premio {r.bonus} · Racha máxima {r.best}
      </small>
      <small>
        En cobros · Propinas {r.tips} · Sucursal {r.branch}
      </small>
    </article>
  );
}
export default function Game() {
  const [s, set] = useState(initial);
  const [menu, open] = useState("");
  const [ready, start] = useState(false);
  const [error, warn] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const [yesterday, showYesterday] = useState(false);
  const last = useRef(0);

  function play(freq: number) {
    if (!s.sound) return;
    try {
      const a = (audio.current ??= new AudioContext());
      void a.resume();
      const o = a.createOscillator(),
        g = a.createGain();
      o.frequency.value = freq;
      g.gain.value = 0.06;
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.16);
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(a.currentTime + 0.17);
    } catch {}
  }

  function act(action: string, i = 0, point?: Point) {
    play(action === "upgrade" ? 990 : 520);
    set((old) => advance(old, action, i, point));
  }
  useEffect(() => {
    try {
      const saved = restore(
        localStorage.getItem(key) ?? localStorage.getItem("arca.tycoon.v1"),
      );
      last.current = saved.sales;
      set(saved);
    } catch {
      warn(true);
    }
    for (let i = 0; i < 8; i++) {
      const img = new Image();
      img.src = "/elarcagame/stride" + i + ".webp";
    }
    start(true);
    return () => {
      void audio.current?.close();
      audio.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || menu) return;

    const id = setInterval(() => {
      if (!document.hidden) set((old) => advance(old, "tick"));
    }, 50);
    return () => clearInterval(id);
  }, [ready, menu]);
  useEffect(() => {
    if (!ready) return;
    function save() {
      try {
        localStorage.setItem(key, JSON.stringify(s));
      } catch {
        warn(true);
      }
    }
    if (s.sales > last.current) play(880);
    last.current = s.sales;
    if (
      s.clock % 40 === 0 ||
      s.until === s.clock + 36 ||
      s.departed.some((o) => o.life === 36) ||
      menu
    )
      save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [s, ready, menu]);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.key === "Escape") open((m) => (m ? "" : "Pausa"));
      if (!menu && !e.repeat) {
        if (["1", "2", "3", "4", "5"].includes(e.key))
          act("take", Number(e.key) - 1);
        const order = s.orders.find(
          (o) => !o.entry && readyFor(s.bag, o.items),
        );
        if (
          e.key === " " &&
          order &&
          document.activeElement === document.body
        ) {
          e.preventDefault();
          act("give", order.id);
        }
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  const walking = s.path.length > 0;
  const shift = period(s);
  const tasks = pending(s);
  const empty =
    !s.orders.length &&
    !s.owned.includes(1) &&
    !s.owned.includes(2) &&
    !s.stock.some(Boolean) &&
    !s.bag.length;
  const pose = walking
    ? "stride" + ((s.back ? 0 : 4) + (Math.floor(s.clock / 2) % 4))
    : s.back
      ? "back"
      : s.wait
        ? "pay"
        : s.bag.includes(0)
          ? "carry"
          : "noe";
  const dest = s.path[s.path.length - 1];
  const has = (n: number) => s.owned.includes(n);
  const message = error
    ? "Guardado local no disponible"
    : s.notice && s.clock < s.until
      ? s.notice
      : empty
        ? "Sin existencias · Repón en Tienda"
        : tasks.length > 1
          ? tasks.length + " acciones · Toca el suelo para cancelar"
          : s.wait > 8
            ? "Preparando el trabajo…"
            : s.bag.length
              ? "Toca un pedido o sigue recogiendo"
              : "Toca el suelo para caminar o el producto para recoger";
  return (
    <main
      id="tycoon"
      className={(s.low ? "simple " : "") + (menu ? "paused" : "")}
    >
      <section className="cabinet">
        <header>
          <div className="brand">
            EL ARCA<small>TYCOON</small>
          </div>
          <button
            aria-label="Pedidos"
            onClick={() => {
              showYesterday(false);
              open("Pedidos");
            }}
          >
            Ventas <b>{s.sales}</b>
          </button>
          <strong>
            {art("coin")}
            <span className={s.money > 9999 ? "longCash" : ""}>
              {s.money.toLocaleString("en-US")}
            </span>
          </strong>
          <strong>
            {art("star")}
            {Math.floor(s.rep)}
          </strong>
          <button aria-label="Pausa" onClick={() => open("Pausa")}>
            Ⅱ
          </button>
        </header>
        <div
          className={
            "room " +
            (shift.rush ? "midday" : shift.name === "Tarde" ? "evening" : "")
          }
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            act("walk", 0, {
              x: ((e.clientX - r.x) * 400) / r.width,
              y: ((e.clientY - r.y) * 440) / r.height,
            });
          }}
        >
          <div className={"timepiece" + (shift.rush ? " rush" : "")}>
            <small>DÍA {shift.day}</small>
            {shift.name}
            <small>
              {Math.floor(shift.left / 60)}:
              {String(shift.left % 60).padStart(2, "0")}
            </small>
          </div>
          <div className="glass" />
          <div className="column left" />
          <div className="column right" />
          <div className="rail">
            <i />
            <i />
            <i />
            <i />
          </div>
          <img src="/elarcagame/mostrador.webp" className="counter" alt="" />
          {has(5) && <div className="extension" />}
          {products.map((p, i) => {
            const locked = i > 2 && !has(i - 2);
            return (
              <button
                key={p.name}
                aria-label={p.name}
                className={
                  "station st" +
                  i +
                  (tasks.some((j) => j.kind === "take" && j.id === i)
                    ? " selected"
                    : "") +
                  (i < 3 && freeStock(s, i) < 2 ? " scarce" : "")
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (locked) open("Mejoras");
                  else if (i < 3 && !freeStock(s, i)) open("Tienda");
                  else act("take", i);
                }}
              >
                {art(p.station)}
                <b>
                  {locked ? art("lock") : i < 3 ? art(p.art) : null}
                  {i < 3 ? freeStock(s, i) : i === 3 ? "Taller" : "CNC"}
                </b>
              </button>
            );
          })}
          {s.team.map(
            (worker, i) =>
              has(i + 3) && (
                <div
                  key={i}
                  className={"staff " + (worker.path.length ? "arriving" : "")}
                  style={locate(worker.pos.x, worker.pos.y)}
                >
                  <div style={{ transform: "scaleX(" + worker.face + ")" }}>
                    {art("local" + (i + 6))}
                  </div>
                  {worker.order > 0 && (
                    <b>
                      {worker.path.length
                        ? "•••"
                        : worker.wait
                          ? Math.ceil(worker.wait / 20) + " s"
                          : "✓"}
                    </b>
                  )}
                </div>
              ),
          )}
          {dest && <div className="target" style={locate(dest.x, dest.y)} />}
          <div
            className={
              "noe " +
              (walking ? "moving " : "") +
              (s.back ? "back " : "") +
              (s.wait ? "working" : "")
            }
            style={locate(s.pos.x, s.pos.y)}
            data-x={s.pos.x}
            data-y={s.pos.y}
          >
            <div style={{ transform: "scaleX(" + s.face + ")" }}>
              {art(pose)}
            </div>
            {s.wait > 6 && (
              <b className="workingTime">{Math.ceil(s.wait / 20)} s</b>
            )}
            {!!s.bag.length && (
              <span>
                {art(products[s.bag[s.bag.length - 1]].art)}
                {s.bag.length}
              </span>
            )}
          </div>
          {[...s.orders, ...s.departed].map((o) => {
            const leaving = "life" in o;
            const agent = owner(s, o.id);
            const step = leaving ? o.life / 36 : 1 - o.entry / 40;
            const x =
              step < 0.35
                ? 30
                : 30 + ((slots[o.slot] - 30) * (step - 0.35)) / 0.65;
            const y =
              step < 0.35
                ? 420 - step * 210
                : 346 -
                  (step < 1
                    ? Math.sin(((step - 0.35) / 0.65) * Math.PI) * 24
                    : 0);
            return (
              <div
                key={o.id}
                className={
                  "visitor " +
                  (leaving ? "leaving " : "") +
                  (step < 1 ? "arriving" : "")
                }
                style={locate(x, y)}
              >
                {art(face(o.id))}
                {leaving
                  ? o.amount > 0 && (
                      <div className="profit">
                        +{o.amount}
                        {art("coin")}
                      </div>
                    )
                  : !o.entry && (
                      <button
                        aria-label={"Entregar pedido " + o.id}
                        className={
                          "bubble " +
                          (agent >= 0
                            ? "handled"
                            : assigned(s, o)
                              ? "onway"
                              : readyFor(s.bag, o.items)
                                ? "got"
                                : o.time < 200
                                  ? "urgent"
                                  : "")
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          act("give", o.id);
                        }}
                      >
                        {o.time <= 200 && (
                          <time
                            className="deadline"
                            aria-label={
                              "Quedan " + Math.ceil(o.time / 20) + " segundos"
                            }
                          >
                            {Math.ceil(o.time / 20)} s
                          </time>
                        )}
                        {(agent >= 0 || assigned(s, o)) && (
                          <em>
                            {agent === 0
                              ? "Caja"
                              : agent === 1
                                ? "Téc."
                                : "Noé"}
                          </em>
                        )}
                        {o.items.map((n, k) => (
                          <span key={k}>
                            {art(n === 2 ? accessory(o.id) : products[n].art)}
                          </span>
                        ))}
                        <i
                          style={{
                            width: (o.time * 100) / o.limit + "%",
                            background: o.time < 200 ? "#d44027" : "#67ac50",
                          }}
                        />
                      </button>
                    )}
              </div>
            );
          })}
        </div>
        <button className="hint" onClick={() => open("Pedidos")}>
          <b>
            {s.bag.length}/{capacity(s)}
          </b>
          {s.bag.length > 0 && (
            <span className="contents">
              {s.bag.map((n, k) => (
                <span key={k}>{art(products[n].art)}</span>
              ))}
            </span>
          )}
          <span>{message}</span>
        </button>
        <footer>
          {[
            ["Mejoras", "upgrade"],
            ["Personal", "local6"],
            ["Tienda", "cart"],
          ].map(([label, img]) => (
            <button key={label} onClick={() => open(label)}>
              {art(img)}
              {label}
            </button>
          ))}
        </footer>
        {menu && (
          <div className="veil">
            <section role="dialog" aria-label={menu}>
              <h2>{menu}</h2>
              {menu === "Tienda" && (
                <>
                  <div className="pricing">
                    {prices.map((p, i) => (
                      <button
                        key={p.name}
                        aria-pressed={s.policy === i}
                        onClick={() => act("policy", i)}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                  <small>
                    {prices[s.policy].detail} Solo para pedidos nuevos.
                  </small>
                  {products.slice(0, 3).map((p, i) => (
                    <div className="line" key={i}>
                      {art(p.art)}
                      <span>
                        {p.name} × {s.stock[i]}
                        <small>
                          Coste {p.cost} · Venta {price(i, s.policy)}
                        </small>
                        <small>
                          Margen +{price(i, s.policy) - p.cost} · Libres{" "}
                          {freeStock(s, i)}
                        </small>
                      </span>
                      <button
                        disabled={s.money < p.cost}
                        onClick={() => act("buy", i)}
                      >
                        +{pack(s.money, i)} · {pack(s.money, i) * p.cost}{" "}
                        {art("coin", "moneyIcon")}
                      </button>
                    </div>
                  ))}
                  <button aria-pressed={s.auto} onClick={() => act("auto")}>
                    Reposición automática · {s.auto ? "Sí" : "No"}
                  </button>
                  <small>
                    Compra al quedar una unidad libre. Reserva 20 monedas. La
                    compra manual puede usar esa reserva.
                  </small>
                  <button
                    disabled={!s.bag.length}
                    onClick={() => act("return")}
                  >
                    Devolver productos a la tienda
                  </button>
                </>
              )}
              {(menu === "Mejoras" || menu === "Personal") && (
                <>
                  <p>
                    {menu === "Personal"
                      ? "El equipo prioriza al cliente más urgente al que puede llegar a tiempo. Solo cobra por pedidos completados."
                      : "Reserva mínima 10 · Saldo · " + s.money + " monedas"}
                  </p>
                  {upgrades.map(
                    (u, i) =>
                      [3, 4].includes(i) === (menu === "Personal") && (
                        <div className="line" key={i}>
                          <span>
                            {u.name}
                            {i === 6 && (
                              <small>+5 por venta de la tienda</small>
                            )}
                            {i === 3 && (
                              <small>
                                Pedidos simples y dobles · 5 por venta
                              </small>
                            )}
                            {i === 4 && (
                              <small>
                                Requiere taller o CNC · 12 por trabajo
                              </small>
                            )}
                            {i === 5 && (
                              <small>Un cuarto puesto de atención</small>
                            )}
                          </span>
                          <button
                            disabled={
                              has(i) ||
                              s.money < u.cost + 10 ||
                              (i === 4 && !has(1) && !has(2))
                            }
                            onClick={() => act("upgrade", i)}
                          >
                            {has(i) ? (
                              "✓"
                            ) : (
                              <>
                                {u.cost}
                                {art("coin", "moneyIcon")}
                              </>
                            )}
                          </button>
                        </div>
                      ),
                  )}
                </>
              )}
              {menu === "Personal" &&
                s.team.map(
                  (a, i) =>
                    has(i + 3) && (
                      <div className="line" key={i}>
                        {art("local" + (6 + i))}
                        <span>
                          {roles[i]}
                          <small>
                            {a.order
                              ? "Pedido #" + a.order
                              : s.hold[i]
                                ? "En pausa"
                                : "Disponible"}
                          </small>
                        </span>
                        <button onClick={() => act("hold", i)}>
                          {s.hold[i] ? "Reanudar" : "Pausar"}
                        </button>
                      </div>
                    ),
                )}
              {menu === "Pedidos" && (
                <>
                  <div className="dailyGoal">
                    <b>
                      Día {shift.day} · {shift.name}
                    </b>
                    <small>
                      {s.report.bonus
                        ? "Completado · +45 monedas"
                        : "Atiende 5 sin abandonos · " +
                          s.report.streak +
                          "/5 · +45 monedas"}
                    </small>
                    <progress
                      value={s.report.bonus ? 5 : s.report.streak}
                      max="5"
                    />
                  </div>
                  <small>
                    Toca los productos y luego la burbuja. Puedes encadenar
                    varios toques. El suelo cancela la ruta.
                  </small>
                  {s.orders.map((o) => (
                    <div key={o.id} className="line">
                      {art(face(o.id))}
                      <span>
                        #{o.id}{" "}
                        {o.items
                          .map((n) =>
                            n === 2
                              ? ["Funda", "Cable", "Cargador"][o.id % 3]
                              : products[n].name,
                          )
                          .join(" + ")}{" "}
                        <small>
                          {owner(s, o.id) >= 0
                            ? roles[owner(s, o.id)]
                            : assigned(s, o)
                              ? "Noé"
                              : o.entry
                                ? "Entrando"
                                : "Disponible"}
                        </small>
                      </span>
                      <b>
                        {Math.ceil(o.time / 20)} s
                        <small>{quote(o)} monedas</small>
                      </b>
                    </div>
                  ))}
                  <p>
                    Bolsa ·{" "}
                    {s.bag.map((i) => products[i].name).join(", ") || "vacía"}
                  </p>
                  <button onClick={() => open("Tienda")}>
                    Gestionar stock
                  </button>
                  <Summary
                    title={
                      yesterday && s.previous ? "Caja de ayer" : "Caja de hoy"
                    }
                    r={yesterday && s.previous ? s.previous : s.report}
                  />
                  {s.previous && (
                    <button onClick={() => showYesterday(!yesterday)}>
                      {yesterday ? "Ver hoy" : "Ver ayer"}
                    </button>
                  )}
                </>
              )}
              {menu === "Pausa" && (
                <>
                  <p>
                    Partida local · Cienfuegos, Cuba
                    <br />
                    Atiende pronto para ganar propinas. La reputación atrae más
                    visitas. En hora punta hay menos tiempo.
                    <br />
                    Teclas 1–5 para recoger y espacio para entregar. Esc para
                    pausar.
                  </p>
                  <button onClick={() => set({ ...s, sound: !s.sound })}>
                    Sonido · {s.sound ? "Sí" : "No"}
                  </button>
                  <button onClick={() => set({ ...s, low: !s.low })}>
                    Calidad · {s.low ? "Baja" : "Alta"}
                  </button>
                  <button onClick={() => open("¿Borrar partida?")}>
                    Reiniciar partida
                  </button>
                </>
              )}
              {menu === "¿Borrar partida?" && (
                <button
                  onClick={() => {
                    set(initial());
                    open("Pausa");
                  }}
                >
                  Sí, borrar todo el progreso
                </button>
              )}
              <button className="resume" onClick={() => open("")}>
                Volver al juego
              </button>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}
