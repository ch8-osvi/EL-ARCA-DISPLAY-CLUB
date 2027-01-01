"use client";
import dynamic from "next/dynamic";
import { Journal } from "./journal";
import { Avatar } from "./Avatar";
import "./profile.css";
const Profile = dynamic(() => import("./Profile"));
import { useState, useEffect, useRef } from "react";
import {
  initial,
  restore,
  fitout,
  appointment,
  canDeliver,
  lowPower,
  service as persona,
  artSrc,
  period,
  price,
  prices,
  quote,
  due,
  replacementCost,
  catalog,
  skuFor,
  owner,
  freeStock,
  pending,
  assigned,
  balance,
  type State,
  advance,
  capacity,
  readyFor,
  products,
  slots,
  upgrades,
  type Point,
} from "./engine";
import { Warehouse, Pricing } from "./Warehouse";
import { Sample } from "./Accessories";
import { Badge } from "./Workshop";
import { Bench } from "./Bench";
import { Agenda, Harbor } from "./Harbor";
import { Effects } from "./effects";
import {
  challengeKind,
  hardReady,
  skillNames,
  satisfaction,
  daily,
  neighbor,
  eventIndex,
  festivals,
  taskTitle,
} from "./engine";
import "./tycoon.css";
import "./harbor.css";
import "./workshop.css";
import "./casa.css";
import { Welcome, Fixtures, Preview, Door, logo } from "./Casa";
import { Desk } from "./Desk";
import { market, services } from "./engine";
function art(name: string, cls = "") {
  return <img className={cls} draggable={false} alt="" src={artSrc(name)} />;
}
function GameTitle({ demo, artwork }: { demo: boolean; artwork?: string }) {
  return (
    <div className={demo ? "brand demoBrand" : "brand"}>
      {artwork && !demo ? (
        <img
          src={artwork}
          alt="EL ARCA TYCOON"
          style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
        />
      ) : (
        <>
          EL ARCA<small>{demo ? "PRÁCTICA" : "TYCOON"}</small>
        </>
      )}
    </div>
  );
}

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
        {r.sales} ventas · {r.staff} del equipo · {r.missed} abandonos ·
        Satisfacción {satisfaction(r)}
      </small>
      <small>
        Cobros {r.revenue} · Compras {r.cost} · Comisiones {r.commission}
      </small>
      <small>
        Inversión {r.invested} · Premio {r.bonus} · Racha máxima {r.best}
      </small>
      <small>
        En cobros · Propinas {r.tips} · Sucursal {r.branch} · Calidad{" "}
        {r.quality || 0}
      </small>
    </article>
  );
}
export default function Game() {
  const [s, set] = useState(() => initial());
  const [home, showHome] = useState(true),
    [exists, found] = useState(false);
  const [original, setOriginal] = useState<State | null>(null);
  function rehearse() {
    setOriginal(s);
    set({
      ...initial(),
      sound: s.sound,
      volume: s.volume,
      low: s.low,
      skill: s.skill,
      drills: s.drills,
      showClose: s.showClose,
    });
    showYesterday(false);
    open("");
  }
  function resumeOriginal() {
    if (!original) return;
    prior.current = original;
    last.current = original.sales;
    set(original);
    setOriginal(null);
    open("");
  }
  const [screen, setMenu] = useState("");
  const [practice, setPractice] = useState(0);
  const order = s.orders.find((o) => o.id === s.challenge);
  const menu = order ? products[challengeKind(order)].name : screen;
  const [service, setService] = useState(0);
  const [trial, rotate] = useState(11);
  const rehearsal = {
    sku: practice === 2 ? trial : undefined,
    part:
      practice === 3
        ? service * 3 + ((service + (s.skill ? s.drills : 0)) % 3)
        : undefined,
    id: 3 + practice + (s.skill ? 17 * s.drills : 0),
    slot: 0,
    entry: 0,
    time: 900,
    limit: 900,
    items: [practice],
    policy: 1,
  };
  const panel = useRef<HTMLElement | null>(null);
  function open(label: string) {
    if (order) {
      act("cancel");
      return;
    }
    if (label === "Pausa") audio.current.stop();
    else if (label && menu !== "Pausa") play(4);
    if (label === "Almacén" || label === "Mejoras")
      set((old) => advance(old, "visit", label === "Almacén" ? 3 : 4));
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
  }, [menu, home]);
  useEffect(() => {
    if (menu !== "Cierre") return;
    const timer = window.setTimeout(
      () => setMenu((v) => (v === "Cierre" ? "" : v)),
      5200,
    );
    return () => window.clearTimeout(timer);
  }, [menu]);
  const [ready, start] = useState(false);
  const [error, warn] = useState(false);
  const audio = useRef(new Effects());
  const prior = useRef(s);
  const [yesterday, showYesterday] = useState(false);
  const last = useRef(0);

  const [j] = useState(() => new Journal());
  const [, refresh] = useState(0);
  const [account, go] = useState("");
  const editing = !!(account || j.choices);
  j.changed = () => refresh((n) => n + 1);
  j.apply = (x, saved) => {
    const next = restore(JSON.stringify(x.state));
    prior.current = next;
    last.current = next.sales;
    set(next);
    found(saved);
  };
  const profile = editing ? (
    <Profile j={j} s={s} mode={account} go={go} />
  ) : null;
  function play(cue: number) {
    if (s.sound && menu !== "Pausa" && menu !== "¿Borrar partida?")
      audio.current.play(cue, s.volume);
  }

  function act(action: string, i = 0, point?: Point) {
    if (
      action === "give" &&
      s.orders.some((o) => o.id === i && owner(s, i) < 0 && !assigned(s, o))
    )
      play(1);
    if (action === "dispatch") play(2);
    set((old) => advance(old, action, i, point));
  }
  useEffect(() => {
    try {
      j.active = true;
      j.boot();
      const waiting = window.setTimeout(() => start(true), 1800);
      void j
        .session()
        .catch(() => {})
        .finally(() => {
          clearTimeout(waiting);
          if (j.active) start(true);
        });
      const retry = () => void j.flush();
      window.addEventListener("online", retry);
      j.cleanup = () => {
        clearTimeout(waiting);
        j.active = false;
        clearTimeout(j.timer);
        window.removeEventListener("online", retry);
      };
    } catch {
      warn(true);
      start(true);
    }
    for (let i = 0; i < 8; i++) {
      const img = new Image();
      img.src = "/elarcagame/stride" + i + ".webp";
    }
    const fx = audio.current;
    const visibility = () => {
      if (document.hidden) fx.stop();
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      j.cleanup();
      fx.close();
    };
  }, []);
  useEffect(() => {
    if (home || !ready || menu || editing) return;

    const id = setInterval(() => {
      if (!document.hidden) set((old) => advance(old, "tick"));
    }, 50);
    return () => clearInterval(id);
  }, [ready, menu, home, editing]);
  useEffect(() => {
    if (!ready || home || editing) return;
    function save() {
      if (original) return;
      try {
        j.save(
          s,
          !!menu ||
            old.sales !== s.sales ||
            old.money !== s.money ||
            old.bag.length !== s.bag.length,
        );
      } catch {
        warn(true);
      }
    }
    const old = prior.current;
    if (
      s.showClose &&
      s.previous &&
      s.previous !== old.previous &&
      s.clock > old.clock &&
      period(s).day > period(old).day &&
      !original &&
      s.clock - old.clock < 3600
    )
      setMenu("Cierre");
    if (!s.sound || menu === "Pausa") audio.current.stop();
    else if (s.delivery && s.delivery.due === s.clock && old.clock < s.clock)
      play(16);
    else if (!s.delivery && old.delivery) play(17);
    else if (s.sales > last.current)
      play(s.receipts[0]?.tip || s.report.bonus > old.report.bonus ? 3 : 2);
    else if (s.owned.length > old.owned.length)
      play([3, 4].includes(s.owned.at(-1)!) ? 6 : 5);
    else if (s.report.bonus > old.report.bonus) play(3);
    else if (s.report.cost > old.report.cost) play(7);
    else if (s.bag.length > old.bag.length) play(0);
    else if (
      s.orders.some(
        (o) =>
          o.time === 199 &&
          old.orders.some((p) => p.id === o.id && p.time === 200),
      )
    )
      play(8);
    prior.current = s;
    last.current = s.sales;
    if (
      old.money !== s.money ||
      old.bag.length !== s.bag.length ||
      s.delivery !== old.delivery ||
      s.challenge !== old.challenge ||
      s.clock % 40 === 0 ||
      s.until === s.clock + 36 ||
      s.departed.some((o) => o.life === 36) ||
      menu
    )
      save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [s, ready, menu, original, home, editing]);
  useEffect(() => {
    if (home || editing) return;
    function press(e: KeyboardEvent) {
      if (e.key === "Escape") open(menu ? "" : "Pausa");
      if (menu && e.key === "Tab") {
        const all = panel.current?.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled),input,summary,select",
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
        if (["1", "2", "3", "4", "5", "6", "7"].includes(e.key))
          act("take", Number(e.key) - 1);
        const order = s.orders.find((o) => !o.entry && canDeliver(s, o));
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

  if (home)
    return (
      <main id="tycoon">
        {profile}
        <Welcome
          profile={
            <>
              <div className="joinRow">
                {!j.uid && (
                  <>
                    <button
                      onClick={() => {
                        j.started = true;
                        go("Crear cuenta");
                      }}
                    >
                      Crear cuenta
                    </button>
                    <button
                      onClick={() => {
                        j.started = true;
                        go("Iniciar sesión");
                      }}
                    >
                      Iniciar sesión
                    </button>
                  </>
                )}
              </div>
              <button
                className="myNoe"
                onClick={() => {
                  j.started = true;
                  go("Mi perfil");
                }}
              >
                <Avatar look={j.look} />
                Mi perfil · {j.look.alias}
              </button>
              <small role="status">{j.status}</small>
            </>
          }
          ready={ready}
          s={s}
          saved={exists}
          enter={(fresh, prepare) => {
            j.started = true;
            if (s.sound) audio.current.unlock();
            if (fresh) {
              const freshState = {
                ...initial(),
                sound: s.sound,
                volume: s.volume,
                low: s.low,
              };
              prior.current = freshState;
              last.current = 0;
              j.look = {
                ...j.look,
                week: 1,
                paid: false,
                baseline: 0,
                decor: 0,
              };
              j.save(freshState, true);
              set(freshState);
            }
            if (prepare) setMenu("Agenda");
            showHome(false);
          }}
        />
      </main>
    );
  const { stage } = fitout(s);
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
          ? "Voy a recoger la Tukola…"
          : "1/2 · Soy " +
            j.look.alias +
            ". Toca la nevera para recoger una Tukola."
    : s.lesson === 2 && pair
      ? readyFor(s.bag, pair.items)
        ? "Toca el pedido doble para cobrar 45."
        : s.bag.includes(0)
          ? "Ahora toca el Pelly."
          : s.bag.includes(1)
            ? "Ahora toca la nevera."
            : "Pedido doble · Toca la nevera y el Pelly."
      : s.lesson === 3
        ? "Abre Almacén para ver existencias, costes y precios."
        : s.lesson === 4
          ? "En Mejoras puedes abrir el taller y la CNC."
          : "";
  const actionName = (job: (typeof tasks)[number]) => {
    if (job.kind === "take") return products[job.id].name;
    const order = s.orders.find((o) => o.id === job.id);
    return order ? "Cobrar " + due(s, order) : "Entregar";
  };
  const routeLabel =
    tasks.slice(0, 2).map(actionName).join(" → ") +
    (tasks.length > 2 ? " · +" + (tasks.length - 2) : "");
  const guest = s.orders.find(
    (o) =>
      o.role &&
      !o.entry &&
      o.limit - o.time < 65 &&
      o.prepared === undefined &&
      owner(s, o.id) < 0,
  );
  const greeting =
    guest && !tasks.length && !s.bag.length && !help && s.clock >= s.until
      ? guest
      : undefined;
  const recent = s.departed.at(-1);
  const response =
    recent && recent.life > 3 && recent.amount > 0 && s.lesson !== 1
      ? neighbor(recent.id)[0] +
        " · «" +
        recent.reaction +
        "»" +
        (recent.tip ? " · Propina +" + recent.tip : "") +
        (recent.streak >= 2 ? " · Racha " + recent.streak : "")
      : "";
  const message = error
    ? "Guardado local no disponible"
    : learning
      ? help
      : tasks.length
        ? (s.wait > 8 ? "Preparando · " : "") + routeLabel
        : response && !help
          ? response
          : greeting
            ? neighbor(greeting.id)[0] + " · " + persona(greeting)[1]
            : s.notice && s.clock < s.until
              ? s.notice
              : help
                ? help
                : empty
                  ? "Sin existencias · Repón en Almacén"
                  : s.bag.length
                    ? "Toca un pedido o sigue recogiendo"
                    : s.eventStatus === 0
                      ? "Toca el reloj · " + festivals[eventIndex(s)][0]
                      : s.eventStatus === 1
                        ? festivals[eventIndex(s)][0] +
                          " · " +
                          s.eventCount +
                          "/" +
                          festivals[eventIndex(s)][2]
                        : "Toca el suelo para caminar o el producto para recoger";
  return (
    <main
      id="tycoon"
      onPointerDownCapture={() => {
        if (s.sound) audio.current.unlock();
      }}
      onKeyDownCapture={() => {
        if (s.sound) audio.current.unlock();
      }}
      data-light={Math.min(j.look.decor, stage)}
      className={(s.low ? "simple " : "") + (menu ? "paused" : "")}
    >
      {profile}
      <svg
        width="0"
        height="0"
        style={{ position: "absolute" }}
        aria-hidden="true"
      >
        <defs>
          {["#1579c5", "#c04531"].map((color, i) => (
            <filter
              key={color}
              id={"uniform" + (i + 1)}
              colorInterpolationFilters="sRGB"
            >
              <feComponentTransfer>
                <feFuncR
                  type="table"
                  tableValues={i ? "0.55 .78 .8 1 1" : "0 .1 .5 .75 1"}
                />
                <feFuncG type="table" tableValues=".12 .3 .5 .75 1" />
                <feFuncB
                  type="table"
                  tableValues={i ? "0 .18 .5 .75 1" : ".55 .65 .68 .75 1"}
                />
              </feComponentTransfer>
            </filter>
          ))}
        </defs>
      </svg>
      <Desk s={s} act={act} open={open} side={false} hidden={!!menu} />
      <section className="cabinet">
        <header inert={!!menu}>
          <GameTitle demo={!!original} artwork={logo} />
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
          inert={!!menu}
          className={
            "room stage" +
            stage +
            (lowPower(s) ? " blackout " : " ") +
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
          <button
            disabled={learning}
            aria-label="Agenda"
            onClick={(e) => {
              e.stopPropagation();
              open("Agenda");
            }}
            className={"timepiece" + (shift.rush ? " rush" : "")}
          >
            {learning ? (
              <>
                <small>GUÍA</small>Sin prisa
              </>
            ) : (
              <>
                <small>
                  DÍA {shift.day}
                  {!s.eventStatus ? " ✦" : ""}
                </small>
                {shift.name}
                <small>
                  {Math.floor(shift.left / 60)}:
                  {String(shift.left % 60).padStart(2, "0")}
                </small>
              </>
            )}
          </button>
          {s.rewardUntil > s.clock && (
            <div className="award" role="status">
              {art("star")}
              {s.banner || "¡5 ventas seguidas! +45"} {art("coin")}
            </div>
          )}
          <Fixtures stage={stage} owned={s.owned} />
          <Door s={s} act={act} />
          {!menu && s.notice.endsWith("¡Listo!") && s.until > s.clock && (
            <i className="refit" />
          )}
          <div className="column left" />
          <div className="column right" />
          <div className="rail">
            <i />
            <i />
            <i />
            <i />
          </div>

          {products.slice(0, 5).map((p, i) => {
            const locked = i > 2 && !has(i - 2);
            const stationStep = tasks.findIndex(
              (j) => j.kind === "take" && (j.id === i || (i === 0 && j.id > 4)),
            );
            return (
              <button
                key={p.name}
                aria-label={i === 0 && market(s).length > 3 ? "Nevera" : p.name}
                disabled={learning && (i !== 0 || !!s.job || !!s.bag.length)}
                aria-description={
                  i === 0 && market(s).length > 3
                    ? "Elige una bebida"
                    : locked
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
                  (locked ? " pending" : "") +
                  (stationStep >= 0 ? " selected" : "") +
                  (i < 3 && freeStock(s, i) < 2 ? " scarce" : "") +
                  ((i === 0 && has(8)) || (i >= 3 && !locked) ? " fitted" : "")
                }
                onClick={(e) => {
                  e.stopPropagation();
                  if (locked) open("Mejoras");
                  else if (i === 0 && market(s).length > 3) open("Nevera");
                  else if (i < 3 && !freeStock(s, i)) open("Almacén");
                  else act("take", i);
                }}
              >
                {art(p.station)}
                {i === 1 && (
                  <span className="snackRow" aria-hidden="true">
                    {art("pelly")}
                    {art("pelly")}
                  </span>
                )}
                {i === 0 && (
                  <span className="coldRow" aria-hidden="true">
                    {art("tukola", freeStock(s, 0) ? "" : "soldOut")}
                    {s.sales >= 3 &&
                      art("agua", freeStock(s, 5) ? "" : "soldOut")}
                    {has(8) && art("cristal", freeStock(s, 6) ? "" : "soldOut")}
                  </span>
                )}
                {i === 0 && has(8) && (
                  <img
                    alt=""
                    className="cooler"
                    src="/elarcagame/fridge.webp"
                  />
                )}
                {i >= 3 && !locked && <span className="powerLight" />}
                {stationStep >= 0 && (
                  <em className="sequence">{stationStep + 1}</em>
                )}
                <b>
                  {locked ? art("lock") : i < 3 ? art(p.art) : null}
                  {i === 0 && market(s).length > 3
                    ? "▾"
                    : i < 3
                      ? freeStock(s, i)
                      : i === 3
                        ? "Taller"
                        : "CNC"}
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
                    {art(
                      s.chapter >= (i ? 4 : 2)
                        ? face(i ? 8 : 5)
                        : "local" + (i + 6),
                    )}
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
              {j.look.custom ? (
                <Avatar
                  look={j.look}
                  pose={pose}
                  action={
                    s.wait
                      ? s.job?.kind === "give"
                        ? "Cobrar"
                        : s.challenge
                          ? "Reparar"
                          : "Recoger"
                      : ""
                  }
                />
              ) : (
                art(pose)
              )}
              {!j.look.custom &&
                !!s.outfit &&
                art(pose, "uniform shirt" + s.outfit)}
            </div>
            {s.wait > 6 && (
              <b className="workingTime">{Math.ceil(s.wait / 20)} s</b>
            )}
            {!!s.bag.length && (
              <span key={s.bag.length} className="parcel">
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
                className={"profit" + (o.tip ? " tipped" : "")}
                style={{ left: Math.max(9, slots[o.slot] / 4 - 6) + "%" }}
              >
                +{o.amount}
                {art("coin")}
                <i aria-hidden="true">✦</i>
                {o.tip > 0 && <small>Propina +{o.tip}</small>}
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
                {!leaving && !o.entry && persona(o)[2] && (
                  <u className="persona" title={persona(o)[0]}>
                    {persona(o)[2]}
                  </u>
                )}
                {leaving && (
                  <b className="mood">{o.tip ? "★" : o.amount ? "♥" : "…"}</b>
                )}
                {!leaving && !o.entry && (
                  <button
                    aria-label={"Entregar pedido " + o.id}
                    aria-description={
                      persona(o)[0] +
                      ", " +
                      taskTitle(o) +
                      ", " +
                      due(s, o) +
                      " monedas. " +
                      (learning || o.prepared !== undefined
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
                        canDeliver(s, o) &&
                        !tasks.length)
                        ? "bubble coach "
                        : "bubble ") +
                      (agent >= 0
                        ? "handled"
                        : assigned(s, o)
                          ? "onway"
                          : canDeliver(s, o)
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
                      {due(s, o)}
                    </strong>
                    {o.prepared === undefined && o.time <= 200 && (
                      <time
                        className="deadline"
                        aria-label={
                          "Quedan " + Math.ceil(o.time / 20) + " segundos"
                        }
                      >
                        {learning || o.prepared !== undefined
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
                        {n === 3 && o.part !== undefined ? (
                          <Badge part={o.part} />
                        ) : n === 2 ? (
                          <Sample {...catalog[skuFor(o)]} />
                        ) : (
                          art(products[n].art)
                        )}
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
          inert={!!menu}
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
          {greeting && !response && (
            <span className="guideFace">{art(face(greeting.id))}</span>
          )}
          {help && !s.bag.length && (
            <span className="guideFace">
              <Avatar look={j.look} />
            </span>
          )}
          <span role="status" aria-live="polite">
            {message}
          </span>
        </button>
        <footer inert={!!menu}>
          {[
            ["Mejoras", "upgrade"],
            ["Personal", "local6"],
            ["Almacén", "cart"],
          ].map(([label, img]) => (
            <button
              key={label}
              disabled={learning}
              className={
                (s.lesson === 3 && label === "Almacén") ||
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
              className={
                order ||
                menu === "Ensayo" ||
                menu === "Jagua" ||
                menu === "Agenda"
                  ? "activity"
                  : ""
              }
              ref={panel}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-label={menu}
            >
              <h2>
                {menu === "Cierre"
                  ? "Día " + (shift.day - 1) + " · Cierre"
                  : menu}
              </h2>
              {menu === "Cierre" && s.previous && (
                <div className="closing">
                  <strong>
                    {s.previous.sales} ventas · Satisfacción{" "}
                    {satisfaction(s.previous)}
                  </strong>
                  <p>
                    Ingresos {s.previous.revenue + s.previous.bonus} · Compras y
                    comisiones {s.previous.cost + s.previous.commission}
                  </p>
                  <strong>
                    Ganancia antes de mejoras{" "}
                    {balance(s.previous) + s.previous.invested}
                  </strong>
                  <small>
                    Mejoras {s.previous.invested} · Cambio en caja{" "}
                    {balance(s.previous)}
                  </small>
                  <small>{s.previous.happy} clientes satisfechos</small>
                  <p>
                    Meta {s.previous.goalPaid ? "cobrada" : "sin cobrar"} ·
                    Evento {s.previous.eventWon ? "logrado" : "sin completar"}
                  </p>
                  <small>
                    Hoy · {festivals[eventIndex(s)][0]} · {daily(s).label}{" "}
                    {daily(s).target}
                  </small>
                  <button onClick={() => open("Agenda")}>
                    {shift.day % 2 === 0 && !s.decision
                      ? "Preparar y elegir reto de Beto"
                      : "Preparar la mañana"}
                  </button>
                </div>
              )}
              {menu === "Nevera" && (
                <>
                  <small>Toca una bebida para recogerla</small>
                  {market(s)
                    .filter((n) => n === 0 || n > 4)
                    .map((n) => {
                      const free =
                        freeStock(s, n) -
                        tasks.filter((j) => j.kind === "take" && j.id === n)
                          .length;
                      return (
                        <button
                          className="drink"
                          key={n}
                          aria-label={products[n].name}
                          disabled={free < 1}
                          onClick={() => {
                            act("take", n);
                            open("");
                          }}
                        >
                          {art(products[n].art)}
                          <span>
                            {products[n].name}
                            <small>
                              {free} libres · Venta {price(n, s.policy)}
                            </small>
                          </span>
                        </button>
                      );
                    })}
                  <button onClick={() => open("Almacén")}>
                    Reponer en Almacén
                  </button>
                </>
              )}
              {menu === "Práctica de taller" && (
                <>
                  <p>
                    Elige una falla. No se consume inventario ni se acreditan
                    monedas.
                  </p>
                  {services.map((v, n) => (
                    <button
                      key={v}
                      onClick={() => {
                        setService(n);
                        setPractice(3);
                        open("Ensayo");
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </>
              )}
              {(order || menu === "Ensayo") && (
                <Bench
                  key={order?.id ?? practice}
                  order={order || rehearsal}
                  practice={!order}
                  kit={has(12)}
                  level={s.skill}
                  seed={s.seed}
                  book={
                    order && appointment(s, order)
                      ? (q) => act("book", q)
                      : undefined
                  }
                  retry={() => act("retry")}
                  tone={play}
                  done={(q) => {
                    if (order) act("resolve", q);
                    else {
                      if (practice >= 3) act("drill");
                      if (practice === 2)
                        rotate((n) => (n + 8) % catalog.length);
                      open("Pausa");
                    }
                  }}
                />
              )}
              {menu === "Agenda" && <Agenda s={s} act={act} open={open} />}
              {menu === "Jagua" && has(6) && (
                <Harbor s={s} act={act} open={open} />
              )}
              {menu === "Mejoras" && has(6) && (
                <button onClick={() => open("Jagua")}>Gestionar Jagua</button>
              )}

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
              {menu === "Almacén" && s.lesson === 4 && (
                <p className="lessonText">
                  Noé · Compra aquí para reponer. La ganancia por unidad es lo
                  que te queda después de pagar el producto.
                </p>
              )}
              {menu === "Almacén" && (
                <Warehouse s={s} act={act} open={open} art={art} />
              )}
              {menu === "Precios de venta" && (
                <Pricing s={s} act={act} open={open} />
              )}
              {(menu === "Mejoras" || menu === "Personal") && (
                <>
                  <p>
                    {menu === "Personal"
                      ? "Elige una prioridad para cada empleado. Solo acepta trabajos que puede terminar a tiempo y cobra al entregar."
                      : "Abre nuevas zonas con las ganancias. Reserva 10 · Saldo " +
                        s.money +
                        " monedas"}
                  </p>
                  {menu === "Mejoras" && <Preview s={s} />}
                  {upgrades.map(
                    (u, i) =>
                      [3, 4].includes(i) === (menu === "Personal") && (
                        <div className="line" key={i}>
                          <span>
                            {u.name}
                            {i === 1 && (
                              <small>
                                12 repuestos · Desde 57 a precio normal
                              </small>
                            )}
                            {i === 2 && (
                              <small>Pedidos CNC · 90 a precio normal</small>
                            )}
                            {i === 6 && (
                              <small>
                                Gestiona tres envíos diarios desde Mejoras
                              </small>
                            )}
                            {i === 3 && (
                              <small>
                                Market y accesorios · Comisión 5 por venta
                              </small>
                            )}
                            {i === 4 && (
                              <small>
                                Taller y CNC · Comisión 12 por trabajo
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
                          {s.chapter >= (i ? 4 : 2)
                            ? i
                              ? " Leo"
                              : " Ada"
                            : ""}
                          <button onClick={() => act("priority", i)}>
                            Prioridad ·{" "}
                            {
                              ["Urgencia", "Importe", i ? "Taller" : "Simples"][
                                s.priority[i]
                              ]
                            }
                          </button>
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
                  <button disabled={learning} onClick={() => open("Agenda")}>
                    Agenda · {festivals[eventIndex(s)][0]}
                  </button>
                  <div className="dailyGoal">
                    <b>
                      Día {shift.day} · {shift.name}
                    </b>
                    <small>
                      {s.streakPaid
                        ? "Completado · +45 monedas"
                        : "Atiende 5 sin abandonos · " +
                          s.report.streak +
                          "/5 · +45 monedas"}
                    </small>
                    <progress
                      value={s.streakPaid ? 5 : s.report.streak}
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
                        #{o.id} {taskTitle(o)}{" "}
                        <small>
                          {neighbor(o.id)[0]} · {persona(o)[0]} · Visita{" "}
                          {1 + s.visits[(o.id - 1) % 8]}
                        </small>
                        <small>
                          {o.prepared !== undefined && o.entry
                            ? "Vuelve en " + Math.ceil(o.entry / 20) + " s"
                            : "«" + persona(o)[1] + "»"}
                        </small>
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
                        {learning || o.prepared !== undefined
                          ? "Sin límite"
                          : Math.ceil(o.time / 20) + " s"}
                        <small>
                          Base {quote(o)} · Coste {replacementCost(o)}
                          {o.prepared !== undefined
                            ? " · Calidad y cita +" + (due(s, o) - quote(o))
                            : ""}
                        </small>
                        <small>
                          Margen {due(s, o) - replacementCost(o)} ·{" "}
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
                            Propina +{r.tip} · Calidad +{r.extra} · Comisión −
                            {r.fee}
                            {r.reward ? " · Premio aparte +" + r.reward : ""}
                          </small>
                          {r.reaction && (
                            <small>
                              {neighbor(r.id)[0]} · «{r.reaction}»
                            </small>
                          )}
                        </div>
                      ))}
                      <small>
                        El coste se paga al reponer. El margen descuenta ese
                        coste, sin propinas ni comisiones.
                      </small>
                    </details>
                  )}
                  <button disabled={learning} onClick={() => open("Almacén")}>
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
                  {!original && (
                    <button className="myNoe" onClick={() => go("Mi perfil")}>
                      <Avatar look={j.look} />
                      Mi perfil · {j.look.alias}
                    </button>
                  )}
                  <p>
                    <span role="status">{j.status}</span> · Cienfuegos, Cuba
                    <br />
                    Atiende pronto para ganar propinas. La reputación atrae más
                    visitas. En hora punta hay menos tiempo.
                    <br />
                    Teclas 1–5 para recoger, 6 para Ciego Montero y 7 para
                    Cristal. Espacio entrega. Esc para pausar.
                  </p>
                  <button onClick={() => set({ ...s, sound: !s.sound })}>
                    Sonido · {s.sound ? "Sí" : "No"}
                  </button>
                  <label>
                    Volumen · {s.volume}%
                    <input
                      aria-label="Volumen"
                      type="range"
                      min="0"
                      max="100"
                      value={s.volume}
                      onChange={(e) =>
                        set({ ...s, volume: Number(e.target.value) })
                      }
                    />
                  </label>
                  <button onClick={() => set({ ...s, low: !s.low })}>
                    Calidad · {s.low ? "Baja" : "Alta"}
                  </button>
                  <button onClick={() => act("summary")}>
                    Resumen diario · {s.showClose ? "Sí" : "No"}
                  </button>
                  <strong>Accesorios, taller y CNC</strong>
                  <div className="benchOptions">
                    {skillNames.map((label, i) => (
                      <button
                        key={i}
                        disabled={i === 2 && !hardReady(s)}
                        aria-pressed={s.skill === i}
                        onClick={() => act("skill", i)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <small>
                    {
                      [
                        "Guía paso a paso",
                        "Compara las marcas y resuelve patrones",
                        "Menos pistas y patrones más largos",
                      ][s.skill]
                    }
                    {hardReady(s)
                      ? ""
                      : " · Difícil se abre con 3 trabajos o ensayos técnicos (" +
                        (s.crafts + s.drills) +
                        "/3)"}
                  </small>
                  <p>Ensaya con Noé · Sin gastar mercancía</p>
                  {[2, 3, 4].map((n) => (
                    <button
                      key={n}
                      onClick={() => {
                        setPractice(n);
                        open(n === 3 ? "Práctica de taller" : "Ensayo");
                      }}
                    >
                      Practicar {products[n].name}
                    </button>
                  ))}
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
                    j.look = {
                      ...j.look,
                      week: 1,
                      paid: false,
                      baseline: 0,
                      decor: 0,
                    };
                    set(initial());
                    open("Pausa");
                  }}
                >
                  Sí, borrar todo el progreso
                </button>
              )}
              <button
                className="resume"
                onClick={() => open(menu === "Ensayo" ? "Pausa" : "")}
              >
                {order
                  ? "Cancelar y conservar bolsa"
                  : menu === "Ensayo"
                    ? "Salir del ensayo"
                    : original
                      ? "Continuar práctica"
                      : "Volver al juego"}
              </button>
            </section>
          </div>
        )}
      </section>
      <Desk s={s} act={act} open={open} side hidden={!!menu} />
    </main>
  );
}
