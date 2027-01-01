import { useState } from "react";
import {
  categories,
  catalog,
  styles,
  skuFor,
  families,
  rackFree,
  retail,
  orderName,
  type Order,
  type State,
} from "./engine";

// Original illustrations of retail packaging, not to scale.
export function Sample({
  group: g,
  design: d,
}: {
  group: number;
  design: number;
}) {
  return (
    <svg
      viewBox="0 0 56 60"
      className="sample"
      aria-hidden="true"
      stroke="#45291c"
      strokeWidth="2"
      strokeLinejoin="round"
    >
      <ellipse
        cx="28"
        cy="55"
        rx="19"
        ry="3"
        fill="#542700"
        opacity=".18"
        stroke="none"
      />
      {g === 1 ? (
        <>
          <path d="M28 33v24" strokeWidth="12" />
          <path d="M28 33v24" strokeWidth="8" stroke="#fff2cd" />
          {d === 0 ? (
            <>
              <rect x="18" y="3" width="20" height="24" rx="5" fill="#e9eff4" />
              <path d="M21 10h14v10H21z" fill="#675444" />
              <path d="M23 11v8m3-8v8m4-8v8m3-8v8" stroke="#ffca45" />
            </>
          ) : d === 1 ? (
            <>
              <path d="M10 26V12l7-6h22l7 6v14" fill="#c1cddb" />
              <path d="M14 16l5-5h18l5 5v3H14z" fill="#423232" />
              <path d="M20 17h16" stroke="#ffc459" />
            </>
          ) : (
            <>
              <rect
                x="10"
                y="5"
                width="36"
                height="23"
                rx="10"
                fill="#d0dfed"
              />
              <rect x="14" y="9" width="28" height="11" rx="5" fill="#352b34" />
              <path d="M19 15h18" stroke="#c8edff" />
            </>
          )}
          <rect
            x="10"
            y="24"
            width="36"
            height="23"
            rx="7"
            fill={["#fff3cf", "#fca64b", "#57ced8"][d]}
          />
          <path d="M16 30h23" stroke="white" opacity=".75" />
        </>
      ) : g === 0 ? (
        <g transform="rotate(9 28 30)">
          <rect
            x="11"
            y="3"
            width="34"
            height="51"
            rx="7"
            fill={["#e5fbff", "#fc9d37", "#b799ef"][d]}
            fillOpacity={d ? 1 : 0.62}
            strokeWidth={d === 1 ? 4 : 2}
          />
          <rect x="15" y="7" width="13" height="14" rx="4" fill="#fff4da" />
          {d === 1 ? (
            <path
              d="M18 3h-7v9m27-9h7v9M11 44v10h8m19 0h7V44"
              strokeWidth="6"
              fill="none"
            />
          ) : d === 0 ? (
            <path d="M15 40l25-24M20 47l20-20" stroke="white" strokeWidth="4" />
          ) : (
            <path d="M16 27v17q0 5 6 5" fill="none" stroke="#eedcff" />
          )}
        </g>
      ) : (
        <g transform="rotate(-8 28 30)">
          <rect
            x="11"
            y="3"
            width="34"
            height="51"
            rx="6"
            fill={["#a9edfa", "#87cab3", "#363856"][d]}
          />
          <path d="M23 7h10" strokeLinecap="round" />
          {d === 0 ? (
            <path d="M15 36l26-24M15 47l26-24" stroke="white" strokeWidth="4" />
          ) : d === 1 ? (
            <>
              <path d="M12 37h16q8 0 8 6v10z" fill="#e8ffef" />
              {[14, 21, 28].map((y) => (
                <path
                  key={y}
                  d={"M17 " + y + "h22"}
                  strokeDasharray="2 3"
                  stroke="#e4f6dc"
                />
              ))}
            </>
          ) : (
            <g stroke="#fbebc9" fill="none">
              <path d="M15 29q13-15 26 0-13 15-26 0Z" />
              <circle cx="28" cy="29" r="4" />
              <path d="M18 41l20-24" strokeWidth="3" />
            </g>
          )}
        </g>
      )}
    </svg>
  );
}
export function Selection({
  order,
  level,
  seed,
  wrong,
  win,
  clear,
  tone,
}: {
  order: Order;
  level: number;
  seed: number;
  wrong: (msg: string) => void;
  win: () => void;
  clear: () => void;
  tone: (i: number) => void;
}) {
  const [stage, set] = useState(0),
    a = catalog[skuFor(order)];
  const target = [categories[a.group], a.style, a.phone][stage];
  const options = [categories, styles[a.group], families][stage];
  const choices = options.map((_, k) =>
    level
      ? (seed + order.id + stage + level + k * (level === 2 ? 2 : 1)) % 3
      : k,
  );
  return (
    <>
      <div className="clientCard">
        <Sample group={a.group} design={a.design} />
        <strong>Busco {orderName(order)}</strong>
      </div>
      <p>
        {
          [
            "Elige el accesorio",
            a.group === 1 ? "Compara los conectores" : "Busca el acabado",
            "Comprueba el nombre exacto",
          ][stage]
        }
      </p>
      <div className="benchOptions retailChoices">
        {choices.map((i) => {
          const name = options[i];
          return (
            <button
              key={name}
              aria-label={name}
              onClick={() => {
                if (name !== target)
                  return wrong(
                    [
                      "Prueba otra categoría",
                      a.group === 1
                        ? "Ese conector es distinto"
                        : "Fíjate en el acabado",
                      "Es para otro modelo",
                    ][stage],
                  );
                tone(0);
                clear();
                if (stage === (a.phone ? 2 : 1)) win();
                else set(stage + 1);
              }}
            >
              {stage < 2 && (
                <Sample group={stage ? a.group : i} design={stage ? i : 0} />
              )}
              {stage === 1 && level === 2 ? (
                <span className="spoken">{name}</span>
              ) : (
                name
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
export function Rack({
  s,
  act,
}: {
  s: State;
  act: (a: string, i: number) => void;
}) {
  const [group, set] = useState(0);
  return (
    <details className="rackList">
      <summary>Accesorios por variante</summary>
      <small>
        Unidades totales, incluidas las de la bolsa y las apartadas. El surtido
        rota. Los encargos anteriores mantienen su precio.
      </small>
      <div className="benchOptions">
        {categories.map((c, i) => (
          <button key={c} aria-pressed={group === i} onClick={() => set(i)}>
            {c}
          </button>
        ))}
      </div>
      {catalog.map(
        (a, i) =>
          a.group === group && (
            <div className="line" key={i}>
              <Sample group={group} design={a.design} />
              <span>
                {a.style} {a.phone} × {s.bins[i]}
                <small>
                  Venta {retail(i, s.policy)} · Coste {a.cost} · Margen +
                  {retail(i, s.policy) - a.cost}
                </small>
                <small>
                  Para pedidos {s.bins[i] - rackFree(s, i)}
                  {s.money < a.cost && (
                    <small>Te faltan {a.cost - s.money} monedas</small>
                  )}
                </small>
              </span>
              <button
                disabled={s.money < a.cost}
                aria-label={"Comprar " + a.name}
                onClick={() => act("variant", i)}
              >
                Comprar 1 · {a.cost} monedas
              </button>
            </div>
          ),
      )}
    </details>
  );
}
