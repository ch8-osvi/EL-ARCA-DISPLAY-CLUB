"use client";
import { useState, useEffect, useRef } from "react";
import {
  initial,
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
const face = (id: number) => (id % 2 ? "boy" : "girl");
export default function Game() {
  const [s, set] = useState(initial);
  const [menu, open] = useState("");
  const [ready, start] = useState(false);
  const [error, warn] = useState(false);
  const audio = useRef<AudioContext | null>(null);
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
  const pose = s.back
    ? "back"
    : walking
      ? s.clock % 6 < 3
        ? "walk"
        : "step"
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
          <button aria-label="Pedidos" onClick={() => open("Pedidos")}>
            Ventas <b>{s.sales}</b>
          </button>
          <strong>
            {art("coin")}
            {s.money}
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
          className="room"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            act("walk", 0, {
              x: ((e.clientX - r.x) * 400) / r.width,
              y: ((e.clientY - r.y) * 440) / r.height,
            });
          }}
        >
          <div className="glass" />
          <div className="column left" />
          <div className="column right" />
          <div className="rail">
            <i />
            <i />
            <i />
            <i />
          </div>
          <div className="plant palm" />
          <div className="plant palm2" />
          <div className="plant palm3" />
          <img src="/elarcagame/marble.svg" className="counter" alt="" />
          {has(5) && <div className="extension" />}
          {products.map((p, i) => {
            const locked = i > 2 && !has(i - 2);
            return (
              <button
                key={p.name}
                aria-label={p.name}
                className={"station st" + i}
                onClick={(e) => {
                  e.stopPropagation();
                  if (locked) open("Mejoras");
                  else if (i < 3 && !s.stock[i]) open("Tienda");
                  else act("take", i);
                }}
              >
                {art(p.station)}
                <b>
                  {locked ? art("lock") : i < 3 ? art(p.art) : null}
                  {i < 3 ? s.stock[i] : i === 3 ? "Taller" : "CNC"}
                </b>
              </button>
            );
          })}
          {has(3) && (
            <div className="staff" style={locate(310, 236)}>
              {art("girl")}
            </div>
          )}
          {has(4) && (
            <div className="staff" style={locate(255, 93)}>
              {art("boy")}
            </div>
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
              {s.back && walking && (
                <>
                  {art("back", "heel leftFoot")}
                  {art("back", "heel rightFoot")}
                </>
              )}
            </div>
            {!!s.bag.length && (
              <span>
                {art(products[s.bag[s.bag.length - 1]].art)}
                {s.bag.length}
              </span>
            )}
          </div>
          {[...s.orders, ...s.departed].map((o) => {
            const leaving = "life" in o;
            const step = leaving ? o.life / 36 : 1 - o.entry / 40;
            const x =
              step < 0.35
                ? 30
                : 30 + ((slots[o.slot] - 30) * (step - 0.35)) / 0.65;
            const y = step < 0.35 ? 420 - step * 210 : 346;
            return (
              <div
                key={o.id}
                className={
                  "visitor v" + (o.id % 4) + (step < 1 ? " arriving" : "")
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
                          "bubble " + (readyFor(s.bag, o.items) ? "got" : "")
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          act("give", o.id);
                        }}
                      >
                        {o.items.map((n, k) => (
                          <span key={k}>
                            {art(n === 2 ? accessory(o.id) : products[n].art)}
                          </span>
                        ))}
                        <i
                          style={{
                            width: o.time / 9 + "%",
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
          {message}
        </button>
        <footer>
          {[
            ["Mejoras", "upgrade"],
            ["Personal", "girl"],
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
                  {products.slice(0, 3).map((p, i) => (
                    <div className="line" key={i}>
                      {art(p.art)}
                      <span>
                        {p.name} × {s.stock[i]}
                        <small>Venta · {p.price}</small>
                      </span>
                      <button
                        disabled={s.money < p.cost}
                        onClick={() => act("buy", i)}
                      >
                        +{pack(s.money, i)} · {pack(s.money, i) * p.cost} 🪙
                      </button>
                    </div>
                  ))}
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
                      ? "El dependiente vende artículos individuales cada 10 s. El técnico atiende trabajos cada 12 s al abrir el taller o la CNC."
                      : "Reserva mínima 10 · Saldo · " + s.money + " monedas"}
                  </p>
                  {upgrades.map(
                    (u, i) =>
                      [3, 4].includes(i) === (menu === "Personal") && (
                        <div className="line" key={i}>
                          <span>
                            {u.name}
                            {i === 6 && <small>+50 cada 30 s</small>}
                            {i === 5 && (
                              <small>Un cuarto puesto de atención</small>
                            )}
                          </span>
                          <button
                            disabled={has(i) || s.money < u.cost + 10}
                            onClick={() => act("upgrade", i)}
                          >
                            {has(i) ? "✓" : u.cost + " 🪙"}
                          </button>
                        </div>
                      ),
                  )}
                </>
              )}
              {menu === "Pedidos" && (
                <>
                  <p>
                    Elige a quién atender. Recoge todos sus artículos y toca su
                    burbuja. Cada cliente espera 45 segundos.
                  </p>
                  {s.orders.map((o) => (
                    <div key={o.id} className="line">
                      #{o.id}{" "}
                      {o.items
                        .map((n) =>
                          n === 2
                            ? ["Funda", "Cable", "Cargador"][o.id % 3]
                            : products[n].name,
                        )
                        .join(" + ")}{" "}
                      · {Math.ceil(o.time / 20)} s
                    </div>
                  ))}
                  <p>
                    Bolsa ·{" "}
                    {s.bag.map((i) => products[i].name).join(", ") || "vacía"}
                  </p>
                  <button onClick={() => open("Tienda")}>
                    Gestionar stock
                  </button>
                </>
              )}
              {menu === "Pausa" && (
                <>
                  <p>
                    Partida local · Cienfuegos, Cuba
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
