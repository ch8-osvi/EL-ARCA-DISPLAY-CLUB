"use client";
import { useState, useEffect, useRef } from "react";
import {
  initial,
  period,
  price,
  prices,
  quote,
  replacementCost,
  orderName,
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
  const [s, set] = useState(() => initial());
  const [original, setOriginal] = useState<State | null>(null);
  function rehearse() {
    setOriginal(s);
    set({ ...initial(), sound: s.sound, low: s.low });
    showYesterday(false);
    open("");
  }
  function resumeOriginal() {
    if (!original) return;
    last.current = original.sales;
    set(original);
    setOriginal(null);
    open("");
  }
  const [menu, setMenu] = useState("");
  const panel = useRef<HTMLElement | null>(null);
  function open(label: string) {
    if (label === "Tienda" || label === "Mejoras")
      set((old) => advance(old, "visit", label === "Tienda" ? 3 : 4));
    setMenu(label);
  }
  useEffect(() => {
    if (!menu) return;
    const previous = document.activeElement;
    const node = panel.current;
    node?.focus({ preventScroll: true });
    if (node) node.scrollTop = 0;
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, [menu]);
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
      if (original) return;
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
  }, [s, ready, menu, original]);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.key === "Escape") open(menu ? "" : "Pausa");
      if (menu && e.key === "Tab") {
        const all = panel.current?.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled)",
        );
        if (all?.length) {
          const first = all[0],
            last = all[all.length - 1];
          if (
            e.shiftKey &&
            (document.activeElement === first ||
              document.activeElement === panel.current)
          ) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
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
  const learning = s.lesson === 1;
  const pair = s.orders.find((o) => o.id === 2);
  const help = learning
    ? s.job?.kind === "give"
      ? "Ya voy al mostrador a cobrar."
      : s.bag.length
        ? "2/2 · Toca la burbuja verde para entregar."
        : s.job
          ? "Voy a recoger el refresco…"
          : "1/2 · Soy Noé. Toca la nevera para recoger un refresco."
    : s.lesson === 2 && pair
      ? readyFor(s.bag, pair.items)
        ? "Toca el pedido doble para cobrar 45."
        : s.bag.includes(0)
          ? "Ahora toca las confituras."
          : s.bag.includes(1)
            ? "Ahora toca la nevera."
            : "Pedido doble · Toca la nevera y las confituras."
      : s.lesson === 3
        ? "Abre Tienda para ver existencias, costes y precios."
        : s.lesson === 4
          ? "En Mejoras puedes abrir el taller y la CNC."
          : "";
  const actionName = (job: (typeof tasks)[number]) => {
    if (job.kind === "take") return products[job.id].name;
    const order = s.orders.find((o) => o.id === job.id);
    return order ? "Cobrar " + quote(order) : "Entregar";
  };
  const routeLabel =
    tasks.slice(0, 2).map(actionName).join(" → ") +
    (tasks.length > 2 ? " · +" + (tasks.length - 2) : "");
  const message = error
    ? "Guardado local no disponible"
    : learning
      ? help
      : tasks.length
        ? (s.wait > 8 ? "Preparando · " : "") + routeLabel
        : s.notice && s.clock < s.until
          ? s.notice
          : help
            ? help
            : empty
              ? "Sin existencias · Repón en Tienda"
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
          <div className={original ? "brand demoBrand" : "brand"}>
            EL ARCA<small>{original ? "PRÁCTICA" : "TYCOON"}</small>
          </div>
          <button
            aria-label="Pedidos"
            aria-description="Ventas, pedidos y recibos"
            onClick={() => {
              showYesterday(false);
              open("Pedidos");
            }}
          >
            Ventas <b>{s.sales}</b>
          </button>
          <strong
            key={s.sales}
            className={s.sales ? "balanceFlash" : ""}
            aria-label={"Saldo " + s.money + " monedas"}
          >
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
            {learning ? (
              <>
                <small>GUÍA</small>Sin prisa
              </>
            ) : (
              <>
                <small>DÍA {shift.day}</small>
                {shift.name}
                <small>
                  {Math.floor(shift.left / 60)}:
                  {String(shift.left % 60).padStart(2, "0")}
                </small>
              </>
            )}
          </div>
          {s.rewardUntil > s.clock && (
            <div className="award" role="status">
              {art("star")}¡5 ventas seguidas! +45 {art("coin")}
            </div>
          )}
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
                disabled={learning && (i !== 0 || !!s.job || !!s.bag.length)}
                aria-description={
                  locked
                    ? "Se abre con Mejoras"
                    : i < 3
                      ? freeStock(s, i) + " unidades libres"
                      : "Estación de trabajo"
                }
                className={
                  ((learning && i === 0 && !s.bag.length && !s.job) ||
                  (s.lesson === 2 &&
                    pair &&
                    !pair.entry &&
                    i < 2 &&
                    !s.bag.includes(i) &&
                    !tasks.length)
                    ? "coach station st"
                    : "station st") +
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
                {tasks.some((j) => j.kind === "take" && j.id === i) && (
                  <em className="sequence">
                    {tasks.findIndex((j) => j.kind === "take" && j.id === i) +
                      1}
                  </em>
                )}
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
          {s.departed
            .filter((o) => o.amount > 0)
            .map((o) => (
              <div
                key={"cash" + o.id}
                className="profit"
                style={{ left: Math.max(9, slots[o.slot] / 4 - 6) + "%" }}
              >
                +{o.amount}
                {art("coin")}
              </div>
            ))}
          {[...s.orders, ...s.departed].map((o) => {
            const leaving = "life" in o;
            if (!leaving && o.entry > 40) return null;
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
                {!leaving && !o.entry && (
                  <button
                    aria-label={"Entregar pedido " + o.id}
                    aria-description={
                      orderName(o) +
                      ", " +
                      quote(o) +
                      " monedas. " +
                      (learning
                        ? "Sin límite de tiempo"
                        : Math.ceil(o.time / 20) + " segundos") +
                      (agent >= 0
                        ? ". Atiende " + roles[agent]
                        : assigned(s, o)
                          ? ". En la ruta de Noé"
                          : "")
                    }
                    disabled={learning && !s.bag.length}
                    className={
                      ((learning && s.bag.length && !s.job) ||
                      (s.lesson === 2 &&
                        o.id === 2 &&
                        readyFor(s.bag, o.items) &&
                        !tasks.length)
                        ? "bubble coach "
                        : "bubble ") +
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
                    <strong className="ticket">
                      {art("coin")}
                      {quote(o)}
                    </strong>
                    {o.time <= 200 && (
                      <time
                        className="deadline"
                        aria-label={
                          "Quedan " + Math.ceil(o.time / 20) + " segundos"
                        }
                      >
                        {learning
                          ? "Sin límite"
                          : Math.ceil(o.time / 20) + " s"}
                      </time>
                    )}
                    {(agent >= 0 || assigned(s, o)) && (
                      <em>
                        {agent === 0 ? "Caja" : agent === 1 ? "Téc." : "Noé"}
                      </em>
                    )}
                    {o.items.map((n, k) => (
                      <span key={k}>
                        {art(n === 2 ? accessory(o.id) : products[n].art)}
                      </span>
                    ))}
                    <i
                      hidden={learning}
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
        <button
          className="hint"
          onClick={() => open("Pedidos")}
          aria-label="Ruta y bolsa"
          aria-description={message}
        >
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
          {help && !s.bag.length && (
            <span className="guideFace">{art("noe")}</span>
          )}
          <span role="status" aria-live="polite">
            {message}
          </span>
        </button>
        <footer>
          {[
            ["Mejoras", "upgrade"],
            ["Personal", "local6"],
            ["Tienda", "cart"],
          ].map(([label, img]) => (
            <button
              key={label}
              disabled={learning}
              className={
                (s.lesson === 3 && label === "Tienda") ||
                (s.lesson === 4 && label === "Mejoras")
                  ? "coach"
                  : ""
              }
              onClick={() => open(label)}
            >
              {art(img)}
              {label}
            </button>
          ))}
        </footer>
        {menu && (
          <div className="veil">
            <section
              ref={panel}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={menu}
            >
              <h2>{menu}</h2>
              {original && (
                <button onClick={resumeOriginal}>Volver a mi partida</button>
              )}
              {s.lesson > 0 &&
                !original &&
                (menu === "Pausa" || menu === "Pedidos") && (
                  <button
                    onClick={() => {
                      act("skip");
                      open("");
                    }}
                  >
                    Omitir guía
                  </button>
                )}
              {menu === "Tienda" && s.lesson === 4 && (
                <p className="lessonText">
                  Noé · El margen es el precio menos el coste de una unidad.
                  Repón con el botón de cada artículo o activa la compra
                  automática.
                </p>
              )}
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
                      : "Abre nuevas zonas con las ganancias. Reserva 10 · Saldo " +
                        s.money +
                        " monedas"}
                  </p>
                  {upgrades.map(
                    (u, i) =>
                      [3, 4].includes(i) === (menu === "Personal") && (
                        <div className="line" key={i}>
                          <span>
                            {u.name}
                            {i === 1 && (
                              <small>
                                Reparaciones · Desde 65 a precio normal
                              </small>
                            )}
                            {i === 2 && (
                              <small>Pedidos CNC · 90 a precio normal</small>
                            )}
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
                    Toca los productos y luego la burbuja. El número de cada
                    estación indica el orden de recogida. El suelo cancela la
                    ruta.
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
                        {learning
                          ? "Sin límite"
                          : Math.ceil(o.time / 20) + " s"}
                        <small>
                          Cobro {quote(o)} · Coste {replacementCost(o)}
                        </small>
                        <small>
                          Margen {quote(o) - replacementCost(o)} ·{" "}
                          {prices[o.policy].name}
                        </small>
                      </b>
                    </div>
                  ))}
                  <p>
                    Bolsa ·{" "}
                    {s.bag.map((i) => products[i].name).join(", ") || "vacía"}
                  </p>
                  {tasks.length > 0 && (
                    <p>Ruta · {tasks.map(actionName).join(" → ")}</p>
                  )}
                  {s.receipts.length > 0 && (
                    <details className="salesLog" open>
                      <summary>Últimos cobros</summary>
                      {s.receipts.map((r) => (
                        <div key={r.id}>
                          <b>
                            #{r.id} · {r.label} · +
                            {r.amount + r.tip + r.extra - r.fee} a caja
                          </b>
                          <small>
                            {prices[r.policy].name} · Venta {r.amount} · Coste{" "}
                            {r.cost} · Margen {r.amount - r.cost}
                          </small>
                          <small>
                            Propina +{r.tip} · Sucursal +{r.extra} · Comisión −
                            {r.fee}
                            {r.reward ? " · Premio aparte +" + r.reward : ""}
                          </small>
                        </div>
                      ))}
                      <small>
                        El coste se paga al reponer. El margen descuenta ese
                        coste, sin propinas ni comisiones.
                      </small>
                    </details>
                  )}
                  <button disabled={learning} onClick={() => open("Tienda")}>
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
                  {!original && s.lesson !== 1 && (
                    <>
                      <button onClick={rehearse}>Practicar con Noé</button>
                      <small>
                        Tu partida queda en pausa. Vuelve desde este menú sin
                        perder el progreso.
                      </small>
                    </>
                  )}
                  {!original && (
                    <button onClick={() => open("¿Borrar partida?")}>
                      Reiniciar partida
                    </button>
                  )}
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
                {original ? "Continuar práctica" : "Volver al juego"}
              </button>
            </section>
          </div>
        )}
      </section>
    </main>
  );
}
