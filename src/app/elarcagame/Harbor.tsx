import {
  cargo,
  lowPower,
  artSrc,
  daily,
  eventIndex,
  festivals,
  mission,
  period,
  products,
  spare,
  type State,
} from "./engine";
type Props = {
  s: State;
  act: (name: string, i?: number) => void;
  open: (m: string) => void;
};
export function Harbor({ s, act, open }: Props) {
  const c = cargo(s),
    complete = s.shipped === 3,
    ready = s.manifest.every((v, i) => c.needs[i] === v);
  return (
    <div className="harbor">
      <div className="bay">
        <b>JAGUA · DÍA {period(s).day}</b>
        <div className="pier">
          {s.manifest.flatMap((v, i) =>
            Array.from({ length: v }, (_, k) => (
              <img key={i + "-" + k} alt="" src={artSrc(products[i].art)} />
            )),
          )}
        </div>
      </div>
      <h3>
        {s.shipped}/3 despachos · Caja local {s.branchCash}
      </h3>
      {complete ? (
        <p>¡Ruta completa! Recibiste 40 de premio. Vuelve mañana.</p>
      ) : (
        <>
          <p>
            {c.name} · +{c.pay} monedas
          </p>
          <small>
            Prepara la cantidad exacta. Solo usamos excedentes del local.
            Completa tres rutas hoy para ganar 40 extra.
          </small>
          <button
            disabled={s.manifest.some(Boolean)}
            onClick={() => act("port")}
          >
            Cambiar destino
          </button>
          {c.needs.map(
            (n, i) =>
              n > 0 && (
                <div className="line" key={i}>
                  <img alt="" src={artSrc(products[i].art)} />
                  <span>
                    {products[i].name} · {s.manifest[i]}/{n}
                    <small>Excedente {spare(s, i)}</small>
                  </span>
                  <button
                    aria-label={"Cargar " + products[i].name}
                    disabled={!spare(s, i) || s.manifest[i] >= n}
                    onClick={() => act("load", i)}
                  >
                    +1
                  </button>
                </div>
              ),
          )}
          <button disabled={!ready} onClick={() => act("dispatch")}>
            Despachar · +{c.pay}
          </button>
          <button
            disabled={!s.manifest.some(Boolean)}
            onClick={() => act("unload")}
          >
            Devolver carga
          </button>
          <button onClick={() => open("Almacén")}>Comprar mercancía</button>
          <small>
            La carga pendiente vuelve al almacén al terminar el día.
          </small>
        </>
      )}
    </div>
  );
}
export function Agenda({ s, act, open }: Props) {
  const day = period(s).day,
    index = eventIndex(s),
    ev = festivals[index],
    d = daily(s),
    m = mission(s);
  const locked = index === 6 && !s.owned.includes(11);
  return (
    <div className="agenda">
      {s.clock % 3600 < 1200 && (
        <article className="daily">
          <b>Preparar la mañana</b>
          <small>
            Opcional · +12 % de paciencia en pedidos nuevos de una zona durante
            el día.
          </small>
          <div className="benchOptions">
            <button
              disabled={!!s.prep}
              aria-pressed={s.prep === 1}
              onClick={() => act("prepare", 1)}
            >
              Market y accesorios
            </button>
            <button
              disabled={
                !!s.prep || !(s.owned.includes(1) || s.owned.includes(2))
              }
              aria-pressed={s.prep === 2}
              onClick={() => act("prepare", 2)}
            >
              Taller y CNC
            </button>
          </div>
          <button onClick={() => open("Almacén")}>Preparar existencias</button>
        </article>
      )}
      {day % 3 === 2 && s.sales >= 5 && (
        <p>
          Feria de micas · Más demanda si tienes stock. +4 de propina rápida.
        </p>
      )}
      <article className="dailyGoal">
        <small>DÍA {day} · EVENTO OPCIONAL</small>
        <h3>
          {ev[0]} · +{ev[3]}
        </h3>
        <p>{ev[1]}</p>
        {s.eventStatus ? (
          <strong role="status">
            {s.eventStatus === 2
              ? "¡Premio cobrado!"
              : s.eventCount + " de " + ev[2]}
          </strong>
        ) : locked ? (
          <>
            <button onClick={() => act("eco")}>Aceptar en ahorro · 25 s</button>
            <button onClick={() => open("Mejoras")}>Ver generador</button>
          </>
        ) : (
          <button onClick={() => act("event")}>Aceptar evento</button>
        )}
        {index === 6 && (
          <small>
            {lowPower(s)
              ? "Ahorro activo"
              : s.owned.includes(11)
                ? "Generador listo · Todas las zonas abiertas"
                : "El generador mantiene el taller abierto."}
          </small>
        )}
        <small>Mañana · {festivals[eventIndex(s, day + 1)][0]}</small>
      </article>
      {day % 2 === 0 && (
        <article className="daily">
          <b>El reto de Beto</b>
          <p>«A ver si hoy me ganas, Noé»</p>
          {[
            "Calma · +15 % de paciencia",
            "Más visitas · 10 ventas por +45",
          ].map((v, i) => (
            <button
              key={i}
              disabled={!!s.decision}
              aria-pressed={s.decision === i + 1}
              onClick={() => act("choice", i + 1)}
            >
              {v}
            </button>
          ))}
          <small>La elección dura hasta el cierre.</small>
        </article>
      )}
      <article className="daily">
        <small>OBJETIVO · {s.daysWon} DÍAS SEGUIDOS</small>
        <div className="benchOptions">
          {["Fácil", "Medio", "Difícil"].map((v, i) => (
            <button
              key={i}
              disabled={s.claimed}
              aria-pressed={s.tier === i}
              onClick={() => act("tier", i)}
            >
              {v}
            </button>
          ))}
        </div>
        <b>
          {d.label} · {d.value}/{d.target}
        </b>
        <progress value={d.value} max={d.target} />
        <button
          disabled={s.claimed || d.value < d.target}
          onClick={() => act("claim")}
        >
          {s.claimed ? "Cobrado" : "Reclamar"} · +{d.reward}
        </button>
        <small>
          Reclama antes del cierre. Cada día consecutivo añade 4, hasta 20.
        </small>
      </article>
      <article className="daily">
        <small>HISTORIAS DE CIENFUEGOS</small>
        {m ? (
          <>
            <h3>{m[0]}</h3>
            <p>
              {m[1]} · {m[2]}/{m[3]}
            </p>
            <button disabled={m[2] < m[3]} onClick={() => act("story")}>
              {m[4]} · +25
            </button>
          </>
        ) : (
          <p>¡La bahía conoce a Noé! Ya tienes todo el equipo.</p>
        )}
        {s.chapter > 0 && (
          <div className="benchOptions">
            {["Negra", "Azul", "Coral"].map((v, i) => (
              <button
                key={v}
                disabled={s.chapter < i * 2 - 1}
                aria-pressed={s.outfit === i}
                onClick={() => act("outfit", i)}
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </article>
      <button onClick={() => open("Mejoras")}>Ver ampliaciones</button>
    </div>
  );
}
