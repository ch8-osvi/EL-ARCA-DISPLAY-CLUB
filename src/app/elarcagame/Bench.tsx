import { useState, useEffect } from "react";
import {
  challengePlan,
  skillNames,
  challengeKind,
  itemName,
  models,
  model,
  taskTitle,
  quote,
  replacementCost,
  type Order,
} from "./engine";
import { Phone, Mill } from "./Workshop";
export function Bench({
  order: o,
  practice,
  done,
  tone,
  kit,
  seed,
  level,
  retry,
}: {
  order: Order;
  practice: boolean;
  done: (q: number) => void;
  tone: (n: number) => void;
  kit: boolean;
  seed: number;
  level: number;
  retry: () => void;
}) {
  const kind = challengeKind(o);
  const [errors, miss] = useState(o.retried ? 1 : 0),
    [note, hint] = useState(""),
    [picked, pick] = useState(false),
    [finished, finish] = useState(false),
    [checked, check] = useState(false);
  const grade = kind === 2 ? 0 : errors ? 5 : 12;
  const reward = grade + (grade && kit ? 5 : 0);
  useEffect(() => {
    let t = 0;
    const id = setInterval(() => {
      if (!document.hidden && ++t >= 40) {
        check(true);
        clearInterval(id);
      }
    }, 100);
    return () => clearInterval(id);
  }, []);
  function wrong(msg: string) {
    tone(8);
    if (!practice && !errors) retry();
    hint(msg + " · Reintenta");
    miss((n) => n + 1);
  }
  function win() {
    hint("");
    finish(true);
  }
  const plan = challengePlan(seed, o.id, level, o.part);
  const game = {
    plan,
    id: o.id,
    finished,
    win,
    wrong,
    tone,
    clear: () => hint(""),
  };
  return (
    <div className="bench">
      {kind >= 3 && (
        <small className="skillLabel">
          {skillNames[level]} · {practice ? "Ensayo" : "Pedido " + o.id}
        </small>
      )}
      {kind === 4 ? (
        <Mill {...game} />
      ) : kind === 3 ? (
        <Phone {...game} part={o.part ?? Math.floor(o.id / 3) % 3} />
      ) : (
        <>
          <div className="clientCard">
            <img alt="" src="/elarcagame/rack.webp" />
            <strong>{taskTitle(o)}</strong>
          </div>
          {!finished && (
            <>
              <p>
                {picked
                  ? "Busca el modelo compatible"
                  : "Elige el accesorio solicitado"}
              </p>
              <div className="benchOptions">
                {(picked ? models : ["Funda", "Mica", "Cable"]).map((name) => (
                  <button
                    key={name}
                    onClick={() => {
                      if (name !== (picked ? model(o.id) : itemName(2, o.id)))
                        return wrong("Revisa el pedido");
                      tone(0);
                      hint("");
                      if (picked) win();
                      else pick(true);
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {note && (
        <p className="oops" role="alert">
          {note}
        </p>
      )}
      {finished ? (
        <>
          <h3 className="victory" role="status">
            {kind === 2
              ? "Modelo correcto"
              : errors
                ? "Buen trabajo"
                : "Excelente"}
          </h3>
          <small>
            {practice
              ? "Práctica · Premio simulado de " +
                reward +
                " monedas. Tu saldo no cambia."
              : "Pedido " +
                quote(o) +
                (reward ? " · Calidad +" + reward : "") +
                " · Total antes de propina " +
                (quote(o) + reward)}
          </small>
          <button disabled={!checked} onClick={() => done(grade)}>
            {!checked
              ? "Comprobando…"
              : practice
                ? "Terminar práctica"
                : "Entregar y cobrar"}
          </button>
        </>
      ) : (
        <small>
          {practice
            ? "Ensayo gratuito · Sin cobro ni consumo"
            : "Venta " +
              quote(o) +
              " · Coste " +
              replacementCost(o) +
              " · Margen " +
              (quote(o) - replacementCost(o))}
        </small>
      )}
    </div>
  );
}
