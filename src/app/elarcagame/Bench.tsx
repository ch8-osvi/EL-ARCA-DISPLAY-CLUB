import { useState, useEffect } from "react";
import {
  challengePlan,
  skillNames,
  challengeKind,
  quote,
  replacementCost,
  type Order,
} from "./engine";
import { Selection } from "./Accessories";
import { Phone, Mill } from "./Workshop";
export function Bench({
  order: o,
  practice,
  done,
  book,
  tone,
  kit,
  seed,
  level,
  retry,
}: {
  order: Order;
  practice: boolean;
  done: (q: number) => void;
  book?: (q: number) => void;
  tone: (n: number) => void;
  kit: boolean;
  seed: number;
  level: number;
  retry: () => void;
}) {
  const kind = challengeKind(o);
  const [errors, miss] = useState(o.retried ? 1 : 0),
    [note, hint] = useState(""),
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
        !finished && (
          <Selection
            order={o}
            level={level}
            seed={seed}
            wrong={wrong}
            win={win}
            clear={game.clear}
            tone={tone}
          />
        )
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
              ? "Accesorio correcto"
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
          {book && (
            <button disabled={!checked} onClick={() => book(grade)}>
              Dejar listo · vuelve en 17 s · +6 al entregar
            </button>
          )}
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
