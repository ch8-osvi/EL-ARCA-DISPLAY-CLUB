import { prepareGuest } from "./offline";
import { useEffect, useRef, useState } from "react";
import { Avatar, fabrics, tones } from "./Avatar";
import { classic, imported, type Snapshot, type Look } from "./snapshot";
import { period, fitout, finishes, type State } from "./engine";
import { api, reason, type Journal } from "./journal";
const pickers = [
  ["skin", "Piel", ["Miel", "Arena", "Canela", "Cacao", "Ébano"], tones],
  ["hair", "Cabello", ["Ondas", "Corto", "Moño", "Rizos"]],
  ["color", "Color", ["Tinta", "Jade", "Coral", "Azul", "Uva", "Oro"], fabrics],
  ["suit", "Uniforme", ["Polo", "Delantal", "Franjas"]],
  ["extra", "Accesorio", ["Ninguno", "Gafas", "Gorra", "Audífonos"]],
] as const;
function info(x?: Snapshot) {
  return x
    ? "Día " +
        period(x.state).day +
        " · " +
        x.state.sales +
        " ventas · " +
        x.state.money +
        " monedas · " +
        (x.at ? new Date(x.at).toLocaleString("es") : "sin fecha")
    : "Nueva partida · 100 monedas";
}
export default function Profile({
  j,
  s,
  mode,
  go,
}: {
  j: Journal;
  s: State;
  mode: string;
  go: (label: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [draft, edit] = useState<Look>(j.look);
  const [motion, move] = useState("Caminar"),
    [turn, rotate] = useState(0),
    [frame, tick] = useState(0);
  const [msg, say] = useState(""),
    [busy, wait] = useState(false),
    [copy, load] = useState<Snapshot>();
  const screen = j.choices ? "Elegir partida" : mode;
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    say("");
    ref.current?.scrollTo(0, 0);
    ref.current?.querySelector("h2")?.focus();
  }, [screen]);
  useEffect(() => {
    if (
      screen !== "Tu Noé" ||
      s.low ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const t = setInterval(() => tick((f) => (f + 1) % 4), 180);
    return () => clearInterval(t);
  }, [screen, s.low]);
  const close = () => {
    if (!j.choices && !busy) go("");
  };
  const current = (): Snapshot => ({
    schema: 1,
    at: Date.now(),
    state: s,
    look: j.look,
  });
  const run = async (f: () => Promise<void>) => {
    if (busy) return;
    wait(true);
    say("");
    try {
      await f();
    } catch (e) {
      say(reason(e));
    } finally {
      wait(false);
    }
  };
  const signup = screen === "Crear cuenta",
    remove = screen === "Eliminar cuenta";
  const week = 1 + Math.floor((period(s).day - 1) / 7);
  const goal = week % 2 ? 14 : 21;
  const progress =
    j.look.week === week ? Math.max(0, s.sales - j.look.baseline) : 0;
  const pose =
    motion === "Caminar"
      ? "stride" + ((turn >= 2 ? 0 : 4) + frame)
      : turn >= 2
        ? "back"
        : motion === "Recoger"
          ? "carry"
          : "pay";
  const download = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(current())], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.download = "arca-dia-" + period(s).day + ".json";
    a.href = url;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  return (
    <dialog
      ref={ref}
      aria-labelledby="accountTitle"
      className="account"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="accTop">
        <div>
          <small>EL ARCA / {j.uid ? "JUGADOR" : "INVITADO"}</small>
          <h2 tabIndex={-1} id="accountTitle">
            {screen}
          </h2>
        </div>
        {screen === "Tu Noé" && (
          <button
            aria-label="Guardar personaje"
            className="honey saveLook"
            onClick={() => {
              if (!/^[\p{L}\p{M}\d ._-]{1,20}$/u.test(draft.alias.trim()))
                return say("Elige un alias de 1 a 20 letras o números.");
              j.look = { ...draft, alias: draft.alias.trim() };
              j.save(s, true);
              j.changed();
              go("");
            }}
          >
            Guardar
          </button>
        )}
        {!j.choices && (
          <button disabled={busy} aria-label="Cerrar perfil" onClick={close}>
            ×
          </button>
        )}
      </div>
      {j.choices ? (
        <>
          <p>
            Elige el progreso que vas a usar. Conservaremos una copia anterior.
            Las monedas no se suman.
          </p>
          <button
            onClick={() => {
              edit(j.choices!.local.look);
              j.choose(true);
              go("Tu Noé");
            }}
          >
            Usar partida local<small>{info(j.choices.local)}</small>
          </button>
          <button
            onClick={() => {
              j.choose(false);
              go("Mi perfil");
            }}
          >
            Usar cuenta<small>{info(j.choices.cloud.data)}</small>
          </button>
        </>
      ) : j.unavailable && (signup || screen === "Iniciar sesión") ? (
        <>
          <p>
            Las cuentas aún no están habilitadas aquí. Tu partida se guarda en
            este navegador.
          </p>
          <button className="honey" onClick={() => go("Tu Noé")}>
            Personalizar como invitado
          </button>
          <button onClick={close}>Volver al juego</button>
        </>
      ) : signup || screen === "Iniciar sesión" || remove ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            const password = String(fields.get("password"));
            void run(async () => {
              if (remove) return j.exit(password);
              await j.session({
                action: signup ? "signup" : "login",
                name: fields.get("name"),
                password,
              });
              edit(j.look);
              go(signup ? "Tu Noé" : "Mi perfil");
            });
          }}
        >
          {remove ? (
            <p>
              Se eliminará de forma definitiva esta cuenta y sus partidas.
              Exporta primero la copia que quieras conservar. Confirma con tu
              contraseña.
            </p>
          ) : (
            <label>
              Usuario privado
              <input
                required
                name="name"
                autoComplete="username"
                pattern="[a-zA-Z0-9_]{4,24}"
                minLength={4}
                maxLength={24}
                autoCapitalize="none"
              />
              <small>4–24 letras sin tildes, números o guion bajo.</small>
            </label>
          )}
          <label>
            Contraseña
            <input
              type="password"
              required
              name="password"
              autoComplete={signup ? "new-password" : "current-password"}
              minLength={12}
              maxLength={128}
            />
            <small>
              Mínimo 12 caracteres. Guárdala en tu gestor. Sin recuperación por
              correo.
            </small>
          </label>
          {signup && (
            <p>
              Solo para el juego. Guardaremos una huella de tu usuario, tu
              perfil y progreso. No uses datos personales.
            </p>
          )}
          <button className="honey" disabled={busy}>
            {busy
              ? "Conectando…"
              : remove
                ? "Eliminar definitivamente"
                : screen}
          </button>
        </form>
      ) : screen === "Tu Noé" ? (
        <>
          <div className="portrait">
            <button
              aria-label="Girar a la izquierda"
              onClick={() => rotate((turn + 3) % 4)}
            >
              ‹
            </button>
            <div className="figure" data-motion={motion}>
              <Avatar
                look={draft}
                pose={pose}
                flip={turn === 1 || turn === 2}
                action={motion === "Caminar" ? "" : motion}
              />
            </div>
            <button
              aria-label="Girar a la derecha"
              onClick={() => rotate((turn + 1) % 4)}
            >
              ›
            </button>
          </div>
          <div className="samples">
            {["Caminar", "Recoger", "Reparar", "Cobrar"].map((m) => (
              <button
                key={m}
                aria-pressed={motion === m}
                onClick={() => move(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <label>
            Alias visible
            <input
              maxLength={20}
              value={draft.alias}
              onChange={(e) => edit({ ...draft, alias: e.target.value })}
            />
          </label>
          {pickers.map(([k, label, names, colors]) => (
            <fieldset key={k}>
              <legend>{label}</legend>
              <div className="samples">
                {names.map((name, i) => (
                  <button
                    key={name}
                    title={name}
                    aria-label={label + " " + name}
                    aria-pressed={draft[k] === i}
                    onClick={() => edit({ ...draft, custom: true, [k]: i })}
                  >
                    {colors ? <i style={{ background: colors[i] }} /> : name}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <button
            onClick={() =>
              edit({
                ...classic,
                decor: draft.decor,
                week: draft.week,
                paid: draft.paid,
                baseline: draft.baseline,
              })
            }
          >
            Restaurar Noé clásico
          </button>
        </>
      ) : (
        <>
          <div className="identity">
            <div className="figure">
              <Avatar look={j.look} />
            </div>
            <div>
              <h3>{j.look.alias}</h3>
              <p>
                {finishes[fitout(s).stage]} · Día {period(s).day}
              </p>
              <small>{j.status}</small>
            </div>
          </div>
          <div className="counts">
            {[
              [s.sales, "Ventas"],
              [s.crafts, "Servicios"],
              [s.daysWon, "Metas"],
              [s.eventsWon, "Eventos"],
            ].map(([n, k]) => (
              <div key={k}>
                <strong>{n}</strong>
                {k}
              </div>
            ))}
          </div>
          <button
            className="honey"
            onClick={() => {
              edit(j.look);
              go("Tu Noé");
            }}
          >
            Editar personaje
          </button>
          <details>
            <summary>Semana {week} · Reto opcional</summary>
            <p>
              {week % 2 ? "Ruta del Malecón" : "Fiesta del barrio"} ·{" "}
              {Math.min(goal, progress)} de {goal} ventas en siete jornadas del
              juego. +25 monedas ficticias.
            </p>
            <button
              disabled={progress < goal || j.look.paid}
              onClick={() => {
                if (!j.look.paid && progress >= goal) {
                  j.look = { ...j.look, paid: true };
                  j.replace(
                    {
                      ...current(),
                      state: {
                        ...s,
                        money: s.money + 25,
                        report: { ...s.report, bonus: s.report.bonus + 25 },
                      },
                    },
                    current(),
                  );
                  say("¡25 monedas!");
                }
              }}
            >
              {j.look.paid ? "Premio obtenido" : "Recibir premio"}
            </button>
          </details>
          <details>
            <summary>Ambiente del local</summary>
            <p>Galería y Gran Salón se desbloquean al mejorar el negocio.</p>
            <div className="samples">
              {finishes.map((v, i) => (
                <button
                  key={v}
                  disabled={fitout(s).stage < i}
                  aria-pressed={i === j.look.decor}
                  onClick={() => {
                    j.look = { ...j.look, decor: i };
                    j.save(s, true);
                    j.changed();
                  }}
                >
                  {v}
                </button>
              ))}
            </div>
          </details>
          <details open={!!copy}>
            <summary>Copias y dispositivos</summary>
            {process.env.NEXT_PUBLIC_VERCEL_ENV !== "preview" && (
              <button
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  say("Preparando imágenes…");
                  try {
                    await prepareGuest();
                    say(
                      "Invitado disponible sin internet. Abre /tycoon desde este navegador.",
                    );
                  } catch {
                    say(
                      "No se pudo preparar el modo sin conexión. Comprueba el espacio y la red.",
                    );
                  } finally {
                    wait(false);
                  }
                }}
              >
                Preparar juego sin conexión
              </button>
            )}
            <button onClick={download}>Exportar partida JSON</button>
            <label>
              Importar copia 2.4 o 2.5
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    try {
                      if (file.size > 64000) throw Error();
                      load(imported(await file.text()));
                      say("");
                    } catch {
                      load(undefined);
                      say("Copia no válida. Tu partida sigue intacta.");
                    }
                }}
              />
            </label>
            <button
              onClick={() =>
                void run(async () => {
                  const local = localStorage.getItem(j.slot + ".backup");
                  if (local) load(imported(local));
                  else say("Aún no hay copia anterior en este navegador.");
                })
              }
            >
              Ver copia anterior
            </button>
            {j.uid && (
              <button
                onClick={() =>
                  void run(async () => {
                    const c = await api(undefined, j.uid);
                    if (c.backup) load(c.backup);
                    else say("Sin copia anterior en la cuenta.");
                  })
                }
              >
                Ver respaldo de cuenta
              </button>
            )}
            {copy && (
              <>
                <p>{info(copy)}</p>
                <button
                  onClick={() => {
                    j.replace(copy, current());
                    load(undefined);
                    say("Copia restaurada.");
                  }}
                >
                  Reemplazar y conservar copia
                </button>
                <button onClick={() => load(undefined)}>
                  Cancelar importación
                </button>
              </>
            )}
          </details>
          {j.uid ? (
            <>
              <button
                disabled={busy || !j.pending}
                onClick={() => void j.flush()}
              >
                Reintentar guardado
              </button>
              <button disabled={busy} onClick={() => void run(() => j.exit())}>
                Cerrar sesión
              </button>
              {j.status.includes("caducada") && (
                <button onClick={() => go("Iniciar sesión")}>
                  Iniciar sesión
                </button>
              )}
              <button onClick={() => go("Eliminar cuenta")}>
                Eliminar cuenta
              </button>
            </>
          ) : (
            <>
              <button onClick={() => go("Crear cuenta")}>Crear cuenta</button>
              <button onClick={() => go("Iniciar sesión")}>
                Iniciar sesión
              </button>
            </>
          )}
        </>
      )}
      <p role="status">{msg}</p>
    </dialog>
  );
}
