import { useEffect, useState } from "react";
import {
  challengeKind,
  itemName,
  model,
  models,
  neighbor,
  products,
  taskTitle,
  type Order,
} from "./engine";

const faults = [
  ["La imagen se ve, pero al tocar no responde.", "Táctil", "Panel"],
  ["Solo enciende con el cargador conectado.", "Batería", "Celda"],
  ["La imagen funciona, pero no suena al llamar.", "Audio", "Altavoz"],
];
export function Bench({
  order: o,
  practice,
  done,
  tone,
  kit,
}: {
  order: Order;
  practice: boolean;
  done: (q: number) => void;
  tone: (n: number) => void;
  kit: boolean;
}) {
  const kind = challengeKind(o),
    tech = kind > 2,
    cnc = kind === 4,
    fault = o.id % 3;
  const [stage, next] = useState(0),
    [mistakes, miss] = useState(0),
    [note, hint] = useState(""),
    [value, setValue] = useState(50),
    [elapsed, tick] = useState(0);
  const [grade, finish] = useState(-1);
  const [checkTime, checkTick] = useState(0);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (!document.hidden) {
        checkTick(++n);
        if (n >= 40) clearInterval(id);
      }
    }, 100);
    return () => clearInterval(id);
  }, []);
  const target = [25, 75, 35, 65][o.id % 4];
  const timed = cnc ? stage === 1 : stage === 2;
  const goal = cnc ? [45, 55, 60, 70][o.id % 4] : [50, 40, 65][fault];
  const auto = timed && tech && grade < 0;
  const [manual, setManual] = useState(false);
  useEffect(() => {
    if (!auto || manual) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setManual(true);
      return;
    }
    const id = setInterval(() => {
      if (!document.hidden) tick((v) => (v + 1) % 80);
    }, 50);
    return () => clearInterval(id);
  }, [auto, manual]);
  const reading =
    auto && !manual ? Math.round(100 - Math.abs(elapsed - 40) * 2.5) : value;
  const answer = tech
    ? faults[fault][stage + 1]
    : stage
      ? model(o.id)
      : itemName(2, o.id);
  const options = tech
    ? faults.map((f) => f[stage + 1])
    : stage
      ? models
      : ["Funda", "Mica", "Cable"];
  const offset = (o.id + stage + 1) % options.length;
  const person = neighbor(o.id);
  function wrong(msg: string) {
    miss((n) => n + 1);
    hint(msg + " · Prueba otra vez");
  }
  function accept() {
    tone(cnc ? 10 : tech ? 9 : 0);
    if (!tech && stage === 1) {
      finish(0);
      return;
    }
    next((n) => n + 1);
    hint("¡Correcto!");
    setValue(goal - 20);
  }
  function check() {
    const distance = Math.abs(reading - (timed ? goal : target));
    if (distance > (timed ? 10 : 0)) {
      wrong(
        reading < (timed ? goal : target) ? "Sube un poco" : "Baja un poco",
      );
      return;
    }
    if (!timed) {
      accept();
      return;
    }
    tone(cnc ? 10 : 9);
    finish(!mistakes && distance <= 5 ? 12 : 5);
  }
  return (
    <div className="bench">
      <div className="clientCard">
        <img alt="" src={"/elarcagame/" + products[kind].station + ".webp"} />
        <span>
          {practice ? "Práctica libre" : person[0] + " · " + person[1]}
          <strong>{taskTitle(o)}</strong>
        </span>
      </div>
      {grade >= 0 ? (
        <>
          <h3 role="status">
            {tech
              ? (grade === 12 ? "Excelente" : "Buen trabajo") +
                " · +" +
                (grade + (kit ? 5 : 0))
              : "Modelo correcto"}
          </h3>
          {checkTime < 40 && (
            <small>
              Verificando pedido… <progress value={checkTime} max={40} />
            </small>
          )}
          <button disabled={checkTime < 40} onClick={() => done(grade)}>
            {practice ? "Terminar práctica" : "Entregar y cobrar"}
          </button>
        </>
      ) : (
        <>
          <small>
            Noé ·{" "}
            {practice
              ? "Sin cobros ni consumo"
              : "La tienda espera. Puedes reintentar."}
          </small>
          {!cnc && !timed ? (
            <>
              <h3>
                {tech
                  ? faults[fault][0]
                  : "«Necesito " +
                    itemName(2, o.id).toLowerCase() +
                    " para el modelo " +
                    model(o.id) +
                    "»"}
              </h3>
              <p>
                {tech
                  ? stage
                    ? "2/3 · Repuesto para " +
                      faults[fault][1] +
                      " · " +
                      model(o.id)
                    : "1/3 · Identifica la avería"
                  : stage
                    ? "2/2 · Busca el modelo compatible"
                    : "1/2 · Elige el accesorio"}
              </p>
              <div className="benchOptions">
                {[...options.slice(offset), ...options.slice(0, offset)].map(
                  (option) => (
                    <button
                      key={option}
                      onClick={() =>
                        option === answer
                          ? accept()
                          : wrong(
                              tech
                                ? "No encaja con el diagnóstico"
                                : "Revisa la solicitud",
                            )
                      }
                    >
                      {option}
                      {tech && stage === 1
                        ? " " +
                          models[
                            (options.indexOf(option) +
                              3 -
                              fault +
                              Math.floor(o.id / 3)) %
                              3
                          ]
                        : ""}
                    </button>
                  ),
                )}
              </div>
            </>
          ) : (
            <>
              <h3>
                {!timed
                  ? "1/2 · Centra la guía en " + target + " %"
                  : cnc
                    ? "2/2 · Graba entre " +
                      (goal - 10) +
                      " y " +
                      (goal + 10) +
                      " %"
                    : "3/3 · Sella entre " +
                      (goal - 10) +
                      " y " +
                      (goal + 10) +
                      " %"}
              </h3>
              <div className="gauge">
                <i
                  style={{
                    left: (timed ? goal - 10 : target - 2) + "%",
                    width: timed ? "20%" : "4%",
                  }}
                />
                <b style={{ left: reading + "%" }} />
              </div>
              <output aria-live="off">{reading} %</output>
              {timed && (
                <button
                  aria-pressed={manual}
                  onClick={() => {
                    setValue(Math.round(reading / 5) * 5);
                    setManual(!manual);
                  }}
                >
                  {manual ? "Modo manual" : "Ajustar sin tiempo"}
                </button>
              )}
              {(!timed || manual) && (
                <>
                  <input
                    aria-label="Precisión"
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={reading}
                    onChange={(e) => setValue(Number(e.target.value))}
                  />
                  <div className="benchOptions">
                    <button onClick={() => setValue(Math.max(0, value - 5))}>
                      −5
                    </button>
                    <button onClick={() => setValue(Math.min(100, value + 5))}>
                      +5
                    </button>
                  </div>
                </>
              )}
              <button onClick={check}>
                {!timed ? "Alinear" : cnc ? "Grabar" : "Sellar"}
              </button>
              <small>
                {timed
                  ? "Pulsa al entrar en verde o usa el modo manual."
                  : "Usa los botones o las flechas del control."}
              </small>
            </>
          )}
          <p role="status">{note}</p>
        </>
      )}
    </div>
  );
}
