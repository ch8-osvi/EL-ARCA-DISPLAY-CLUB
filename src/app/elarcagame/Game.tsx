"use client";
import { useEffect, useRef, useState } from "react";
import {
  advance,
  initial,
  key,
  restore,
  products,
  zones,
  goals,
  pack,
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
const people = ["girl", "boy", "girl", "boy"];
export default function Game() {
  const [s, set] = useState(initial);
  const [menu, open] = useState("");
  const [ready, start] = useState(false);
  const [error, warn] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const last = useRef(0);
  const order = s.orders[0],
    goal = goals[s.level - 1];
  const active = order && !order.entry && !s.exiting;
  const missing = order?.items.filter((i) => !s.bag.includes(i)) || [];
  const need = missing[0];
  const empty = need !== undefined && !s.stock[need];
  const canUnlock = goal && s.money >= goal.cost && s.sales >= goal.sales;
  const away = ["move", "pickup"].includes(s.motion);
  const walking = ["move", "carry"].includes(s.motion);
  const pose = walking
    ? s.ticks % 4 < 2
      ? "walk"
      : "step"
    : s.motion === "pay"
      ? "pay"
      : s.bag.length
        ? "carry"
        : "noe";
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
  function act(action: string, i = 0) {
    play(action === "unlock" ? 990 : 530);
    set((old) => advance(old, action, i));
  }
  useEffect(() => {
    try {
      const saved = restore(localStorage.getItem(key));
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
    }, 100);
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
      s.ticks === 8 ||
      s.ticks === 12 ||
      (!s.orders[0]?.entry && s.orders[0]?.time % 20 === 0) ||
      menu ||
      s.exiting === 14
    )
      save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [s, ready, menu]);
  useEffect(() => {
    function press(e: KeyboardEvent) {
      if (e.key === "Escape") open((m) => (m ? "" : "Pausa"));
      if (!menu && !e.repeat) {
        if (["1", "2", "3"].includes(e.key)) act("take", Number(e.key) - 1);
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
  const hint = canUnlock
    ? "¡Desbloquea " + zones[s.level] + " en Mejoras!"
    : s.exiting
      ? s.gain
        ? "¡Venta completada!   +10 XP por producto"
        : "Se agotó el tiempo"
      : !active
        ? "Esperando al cliente…"
        : walking || away
          ? "Noé está preparando el pedido…"
          : empty
            ? "Repón " + products[need].name.toLowerCase() + " en Stock"
            : need === undefined
              ? "Toca el pedido para cobrar"
              : [
                  "Toca la nevera",
                  "Toca las confituras",
                  "Toca los accesorios",
                ][need];
  return (
    <main id="tycoon" className={s.low ? "simple" : ""}>
      <section className="cabinet">
        <header>
          <div className="brand">
            <b>EL ARCA</b>
            <small>TYCOON</small>
          </div>
          <div className="level">
            NIVEL {s.level}
            <small>{s.xp} XP</small>
          </div>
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
        <div className="mission">
          <b>{zones[s.level - 1]}</b>
          <span>
            {goal
              ? Math.min(s.sales, goal.sales) +
                " / " +
                goal.sales +
                " ventas · " +
                zones[s.level]
              : "★  Tres zonas abiertas · " + s.sales + " ventas"}
          </span>
          <i
            style={{
              width:
                (goal ? Math.min(100, (100 * s.sales) / goal.sales) : 100) +
                "%",
            }}
          />
        </div>
        <div className="room">
          <div className="rear">
            {art("scope")}
            <span>{art("lock")} TALLER EL ARCA</span>
            {art("cnc")}
          </div>
          <div className="glass" />
          {products.map((p, i) => (
            <button
              key={p.name}
              aria-label={i === 2 ? "Accesorios" : p.name}
              disabled={i >= s.level}
              className={
                "station st" +
                i +
                (active && need === i && !away ? " focus" : "")
              }
              onClick={() =>
                empty && need === i ? open("Stock") : act("take", i)
              }
            >
              {art(p.station)}
              <b>
                {i >= s.level ? (
                  <>
                    {" "}
                    {art("lock")} Niv. {i + 1}
                  </>
                ) : (
                  <>
                    {art(p.art)} {s.stock[i]}
                  </>
                )}
              </b>
            </button>
          ))}
          <div className={"noe " + (away ? "at" + s.target : "")}>
            {art(pose)}
            <div>
              {s.bag.map((i) => (
                <span key={i}>
                  {art(i === 2 ? accessory(order.id) : products[i].art)}
                </span>
              ))}
            </div>
          </div>
          {art("desk", "counter")}
          <div className="returnWall" />
          <div className="rug">EL ARCA</div>
          <div className="plant"></div>
          {s.orders.map((o, j) => (
            <div
              key={o.id}
              className={
                "person p" +
                j +
                " v" +
                (o.id % 4) +
                (j === 0 && o.entry > 7 ? " entering" : "")
              }
            >
              {art(people[o.id % 4])}
            </div>
          ))}
          {!!s.exiting && (
            <div className="person leaving">
              {art(people[((order?.id ?? s.next) - 1) % 4])}
            </div>
          )}
          {active && (
            <button
              className="bubble"
              aria-label="Entregar pedido"
              onClick={() => act("give", order.id)}
            >
              {order.items.map((i) => (
                <span key={i} className={s.bag.includes(i) ? "got" : ""}>
                  {art(i === 2 ? accessory(order.id) : products[i].art)}
                </span>
              ))}
              <i
                style={{
                  width: order.time / 3 + "%",
                  background: order.time < 80 ? "#dc5236" : "#58b779",
                }}
              />
            </button>
          )}
          {s.exiting > 0 && s.gain > 0 && (
            <div className="profit">
              +{s.gain} {art("coin")}
            </div>
          )}
        </div>
        <button
          className="hint"
          onClick={() => {
            if (canUnlock) open("Mejoras");
            else if (empty) open("Stock");
          }}
        >
          {error ? "Sin guardado local · " : ""}
          {hint}
        </button>
        <footer>
          {[
            ["Mejoras", "upgrade"],
            ["Stock", "cart"],
            ["Pedidos", "soda"],
          ].map(([label, img]) => (
            <button
              className={label === "Mejoras" && canUnlock ? "shine" : ""}
              key={label}
              onClick={() => open(label)}
            >
              {art(img)}
              {label}
            </button>
          ))}
        </footer>
        {menu && (
          <div className="veil">
            <section role="dialog" aria-label={menu}>
              <h2>{menu}</h2>
              {menu === "Stock" &&
                products.slice(0, s.level).map((p, i) => (
                  <div className="line" key={i}>
                    {art(p.art)}
                    <span>
                      {i === 2 ? "Accesorios" : p.name} × {s.stock[i]}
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
              {menu === "Mejoras" && (
                <>
                  {zones.map((z, i) => (
                    <div className="line" key={z}>
                      {art(products[i].station)}
                      <span>{z}</span>
                      {i < s.level
                        ? "✓"
                        : goals[i - 1].sales +
                          " ventas · " +
                          goals[i - 1].cost +
                          " 🪙"}
                    </div>
                  ))}
                  {goal ? (
                    <button
                      disabled={!canUnlock}
                      onClick={() => {
                        act("unlock");
                        open("¡Nivel nuevo!");
                      }}
                    >
                      Abrir {zones[s.level]} · {goal.cost} 🪙
                    </button>
                  ) : (
                    <p>
                      ¡Completaste las tres zonas! Sigue vendiendo para sumar
                      XP.
                    </p>
                  )}
                </>
              )}
              {menu === "¡Nivel nuevo!" && (
                <div className="reward">
                  {art(products[s.level - 1].station)}
                  <h2>{zones[s.level - 1]}</h2>Recibiste 5 unidades para
                  empezar.
                </div>
              )}
              {menu === "Pedidos" && (
                <>
                  <p>
                    Recoge cada producto y toca la burbuja para cobrar. Tienes
                    30 segundos por turno.
                  </p>
                  {s.orders.map((o) => (
                    <div className="line" key={o.id}>
                      #{o.id}{" "}
                      {o.items
                        .map((n) =>
                          n === 2
                            ? ["Funda", "Cable", "Cargador"][o.id % 3]
                            : products[n].name,
                        )
                        .join(" + ")}{" "}
                      · {Math.ceil(o.time / 10)} s
                    </div>
                  ))}
                </>
              )}
              {menu === "Pausa" && (
                <>
                  <p>
                    Partida local · Cienfuegos, Cuba
                    <br />
                    Teclas 1–3 para recoger y espacio para entregar. Esc para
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
