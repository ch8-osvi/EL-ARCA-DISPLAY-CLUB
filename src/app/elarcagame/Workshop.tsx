import { useState, useRef } from "react";
import { parts, families, services } from "./engine";

export function Badge({ part }: { part: number }) {
  return (
    <svg viewBox="-26 -38 52 76" className="repairBadge" aria-hidden="true">
      <Piece kind={parts[part].kind} />
    </svg>
  );
}
function Piece({ kind }: { kind: number }) {
  return (
    <g stroke="#182739" strokeWidth="2.5" fill="#62dbd3">
      {kind === 0 ? (
        <>
          <rect
            x="-20"
            y="-34"
            width="40"
            height="68"
            rx="7"
            fill="url(#crystal) #449acb"
          />
          <path d="M-16 6L14 -24M-12 17L16 -11" stroke="#fff" opacity=".65" />
        </>
      ) : kind === 1 ? (
        <>
          <rect x="-25" y="-12" width="50" height="26" rx="8" fill="#b6cde2" />
          <rect x="-18" y="-5" width="36" height="12" rx="6" fill="#2b3542" />
          <path d="M-10 1h20" stroke="#ffd378" />
          <path fill="#ffb439" d="M-7 -12L0 -21 7 -12Z" />
        </>
      ) : kind === 2 ? (
        <>
          <rect x="-16" y="-29" width="32" height="56" rx="4" />
          <path d="M-6 -30V-34H6V-30" />
          <path fill="#fff5be" d="M5 -20L-9 3H0L-5 19 10 -5H1Z" />
        </>
      ) : (
        <>
          <path fill="#ffcf67" d="M-18 -23H7L18 -12V23H-18Z" />
          <rect x="-11" y="-10" width="22" height="26" rx="5" fill="#fff0be" />
          <path d="M0 -10V16M-10 -2H10M-10 7H10" />
        </>
      )}
    </g>
  );
}

type Play = {
  id: number;
  tone: (n: number) => void;
  win: () => void;
  wrong: (msg: string) => void;
  clear: () => void;
  finished: boolean;
};
export function Phone({
  part,
  id,
  tone,
  win,
  wrong,
  clear,
  finished,
}: Play & { part: number }) {
  const { kind, family } = parts[part];
  const [chosen, choose] = useState(false),
    [phase, setPhase] = useState(0),
    [rot, turn] = useState(90 * (1 + (id % 3))),
    [drag, move] = useState<number[] | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const keys = ["Luna", "Sol", "Ola"],
    symbols = ["☾", "☀", "≈"];
  const sequence = [id % 3, (id + 2) % 3, (id + 1) % 3];
  const action = [
    "Monta el cristal sobre el teléfono",
    "Gira la pieza hasta que la marca apunte arriba",
    "Coloca la batería y prueba las tres celdas",
    "Conecta en orden · " + sequence.map((n) => symbols[n]).join("  "),
  ][kind];
  function step() {
    clear();
    tone(11 + kind);
    if (
      (kind === 0 && phase === 1) ||
      kind === 1 ||
      (kind === 2 && phase === 3) ||
      (kind === 3 && phase === 2)
    )
      win();
    else setPhase((v) => v + 1);
  }
  function position(e: React.PointerEvent) {
    const box = board.current!.getBoundingClientRect();
    return [
      ((e.clientX - box.left) * 360) / box.width,
      ((e.clientY - box.top) * 198) / box.height,
    ];
  }
  const fitted = finished || (phase > 0 && kind !== 3);
  return (
    <>
      <div className="toolHead">
        <strong>
          {services[kind]} · {family}
        </strong>
        <small>
          {finished
            ? "Prueba superada"
            : chosen
              ? "Pieza seleccionada"
              : "Elige repuesto"}
        </small>
      </div>
      <div className="workMat" ref={board}>
        <svg
          viewBox="0 0 360 198"
          role="img"
          aria-label={
            finished
              ? "Teléfono funcionando"
              : [
                  "Cristal agrietado",
                  "Puerto sin carga",
                  "Batería agotada",
                  "Red desconectada",
                ][kind]
          }
        >
          <defs>
            <linearGradient id="crystal" x2="1" y2="1">
              <stop stopColor="#a7faff" />
              <stop offset=".48" stopColor="#468ac8" />
              <stop offset="1" stopColor="#32346c" />
            </linearGradient>
            <linearGradient id="frame" x2="1" y2="1">
              <stop stopColor="#fff2c2" />
              <stop offset=".36" stopColor="#aa7542" />
              <stop offset=".6" stopColor="#ffdda3" />
              <stop offset="1" stopColor="#956131" />
            </linearGradient>
            <pattern
              id="grid"
              width="14"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <path d="M14 0H0V14" fill="none" stroke="#82e2ec" opacity=".19" />
            </pattern>
          </defs>
          <rect width="360" height="198" fill="url(#grid)" />
          <g fill="#102736" stroke="#467382" strokeWidth="2">
            <rect x="13" y="41" width="81" height="104" rx="11" />
            <rect x="266" y="41" width="81" height="104" rx="11" />
          </g>
          <g fontSize="13" textAnchor="middle" fill="#cde9e6" fontWeight="700">
            <text x="54" y="30">
              Retirada
            </text>
            <text x="306" y="30">
              {fitted ? "Instalada" : "Nueva"}
            </text>
          </g>
          <g transform="translate(53 93)" opacity=".62">
            <Piece kind={kind} />
            <path
              stroke="#ff775f"
              strokeWidth="5"
              d="M-19 -23L19 23M19 -23L-19 23"
            />
          </g>
          <g stroke="#afc8d5" strokeWidth="4" strokeLinecap="round">
            <path d="M21 168H93M269 168H339M277 180L332 177" />
            <path strokeWidth="11" stroke="#ffac38" d="M30 168H60" />
            <path stroke="#45baac" strokeWidth="9" d="M305 168H335" />
          </g>
          <rect
            x="127"
            y="11"
            width="110"
            height="184"
            rx="21"
            fill="#0e202d"
          />
          <rect
            x="124"
            y="6"
            width="110"
            height="184"
            rx="21"
            fill="#151525"
            stroke="url(#frame)"
            strokeWidth="4"
          />
          <rect
            x="131"
            y="13"
            width="96"
            height="169"
            rx="15"
            fill={
              finished || fitted || kind === 0 ? "url(#crystal)" : "#1c3046"
            }
          />
          <rect x="160" y="16" width="38" height="8" rx="4" fill="#101622" />
          <path
            stroke="#fff"
            opacity=".7"
            strokeWidth="3"
            strokeLinecap="round"
            d="M165 176h28"
          />
          {finished ? (
            <g className="boot">
              <circle cx="179" cy="88" r="31" fill="#0d806d" />
              <path
                d="M161 88L174 101 198 75"
                stroke="white"
                strokeWidth="6"
                fill="none"
              />
              <text
                x="179"
                y="144"
                fontWeight="800"
                fontSize="15"
                textAnchor="middle"
                fill="white"
              >
                {[family, "100 %", "100 %", "eSIM ✓"][kind]}
              </text>
            </g>
          ) : kind === 0 ? (
            <g stroke="white" fill="none" strokeWidth="2">
              {!phase ? (
                <path d="M135 42L166 65 173 61 190 93 216 61 227 60M190 93L153 105 134 96M190 93L209 138 197 176M190 93L224 104M177 98L173 119 150 149M190 93L182 74 195 42" />
              ) : (
                <path className="boot" d="M139 80L193 27M167 120L216 71" />
              )}
            </g>
          ) : kind === 1 ? (
            <g>
              <path d="M185 46L154 98H177L168 130 204 79H180Z" fill="#ffcd67" />
              <path stroke="#ff7268" strokeWidth="7" d="M152 54L208 121" />
              <path d="M169 170L179 158 189 170Z" fill="#ffb439" />
              <rect
                x="155"
                y="178"
                width="48"
                height="10"
                rx="4"
                stroke="#f26855"
                fill="#0b1421"
              />
            </g>
          ) : kind === 2 ? (
            <g stroke="#e5ffff" strokeWidth="3">
              <rect
                x="155"
                y="56"
                width="49"
                height="82"
                rx="7"
                fill="#193245"
              />
              <path d="M169 54V49H189V54" />
              {[0, 1, 2].map((i) => (
                <rect
                  key={i}
                  x="161"
                  y={111 - i * 24}
                  rx="3"
                  width="37"
                  height="20"
                  stroke="none"
                  fill={
                    phase > i + 1
                      ? "#59eeba"
                      : i === 0 && !phase
                        ? "#ff514b"
                        : "#37536e"
                  }
                />
              ))}
            </g>
          ) : (
            <g>
              <path
                d="M146 71Q179 40 212 71M155 82Q179 59 203 82M165 94Q179 81 193 94"
                fill="none"
                stroke={phase ? "#65e6c1" : "#91aabe"}
                strokeWidth="5"
              />
              {!phase && (
                <path d="M154 49L205 104" stroke="#ff735c" strokeWidth="5" />
              )}
              {sequence.map((k, n) => (
                <text
                  key={k}
                  x={149 + n * 30}
                  y="139"
                  fontSize="24"
                  textAnchor="middle"
                  fill={phase > n ? "#61ffba" : "#faf4d9"}
                >
                  {symbols[k]}
                </text>
              ))}
            </g>
          )}
          {fitted && (
            <g className="seat" opacity="0">
              <Piece kind={kind} />
            </g>
          )}
          {fitted ? (
            <path
              d="M290 90L302 101 324 78"
              fill="none"
              stroke="#61efbc"
              strokeWidth="6"
            />
          ) : (
            <g
              transform={
                "translate(" +
                (drag ? drag.join(" ") : "306 93") +
                ") rotate(" +
                (kind === 1 ? rot : 0) +
                ")"
              }
              opacity={chosen ? 1 : 0.55}
            >
              <Piece kind={kind} />
            </g>
          )}
        </svg>
        {chosen && kind === 0 && !fitted && (
          <button
            className="dragGlass"
            aria-label="Arrastrar cristal"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              move(position(e));
            }}
            onPointerMove={(e) => {
              if (drag) move(position(e));
            }}
            onPointerCancel={() => move(null)}
            onPointerUp={(e) => {
              const [x, y] = position(e);
              move(null);
              if (x > 114 && x < 244 && y > 5 && y < 195) step();
              else wrong("Suelta el cristal sobre el teléfono");
            }}
            onClick={(e) => {
              if (!e.detail) step();
            }}
          />
        )}
      </div>
      {!finished && (
        <>
          <p>
            {!chosen
              ? "Busca la pieza de " + family
              : kind === 0 && phase
                ? "Fija el cristal al marco"
                : action}
          </p>
          <div className="benchOptions">
            {!chosen ? (
              families.map((f) => (
                <button
                  key={f}
                  onClick={() => {
                    if (f !== family) return wrong("Modelo distinto");
                    clear();
                    choose(true);
                    tone(11 + kind);
                  }}
                >
                  {f}
                </button>
              ))
            ) : kind === 0 ? (
              <button onClick={step}>
                {phase ? "Fijar esquinas" : "Montar cristal"}
              </button>
            ) : kind === 1 ? (
              <>
                <button
                  onClick={() => {
                    turn((rot + 90) % 360);
                    tone(12);
                    clear();
                  }}
                >
                  Girar ↻
                </button>
                <button
                  onClick={() =>
                    rot ? wrong("La marca debe apuntar arriba") : step()
                  }
                >
                  Encajar
                </button>
              </>
            ) : kind === 2 ? (
              <button onClick={step}>
                {phase ? "Probar celda " + phase : "Colocar batería"}
              </button>
            ) : (
              keys.map((k, n) => (
                <button
                  aria-label={k}
                  key={k}
                  disabled={sequence.indexOf(n) < phase}
                  onClick={() =>
                    sequence[phase] === n
                      ? step()
                      : wrong("Sigue la secuencia de la tarjeta")
                  }
                >
                  {symbols[n]} {k}
                </button>
              ))
            )}
          </div>
          {chosen && kind === 1 && (
            <small>
              Marca {["arriba", "derecha", "abajo", "izquierda"][rot / 90]}
            </small>
          )}
          {chosen && kind === 3 && (
            <small>{sequence.map((k) => keys[k]).join(" → ")}</small>
          )}
        </>
      )}
    </>
  );
}
const shapes = [
  [
    [63, 135],
    [126, 59],
    [191, 137],
    [284, 68],
  ],
  [
    [71, 65],
    [183, 40],
    [288, 98],
    [181, 156],
  ],
  [
    [68, 129],
    [150, 45],
    [267, 64],
    [201, 146],
  ],
];
export function Mill({ id, win, wrong, clear, tone, finished }: Play) {
  const [x, X] = useState(id % 2 ? 1 : -1),
    [y, Y] = useState(id % 3 ? 1 : -1),
    [locked, lock] = useState(false),
    [n, setN] = useState(0);
  const shape = shapes[id % 3];
  const [cx, cy] = locked
    ? shape[Math.max(0, n - 1)]
    : [180 + x * 39, 99 + y * 35];
  const cut = (i: number) => {
    if (i !== n) return wrong("Sigue el punto " + (n + 1));
    clear();
    tone(10);
    setN(n + 1);
    if (n === 3) win();
  };
  const points = shape.map((p) => p.join(","));
  return (
    <>
      <div className="toolHead">
        <strong>Placa · {["Sierra", "Velero", "Bahía"][id % 3]}</strong>
        <small>
          {finished
            ? "Grabado terminado"
            : locked
              ? "Trazo " + n + "/4"
              : "Centrado"}
        </small>
      </div>
      <div className="workMat mill">
        <svg
          viewBox="0 0 360 198"
          role="img"
          aria-label={"Plantilla, desfase horizontal " + x + ", vertical " + y}
        >
          <defs>
            <linearGradient id="brass" x2=".9" y2=".5">
              <stop stopColor="#91552e" />
              <stop offset=".45" stopColor="#f9d88b" />
              <stop offset=".68" stopColor="#d09c56" />
              <stop offset="1" stopColor="#f7da94" />
            </linearGradient>
          </defs>
          {Array.from({ length: 10 }, (_, k) => (
            <rect
              key={k}
              x="0"
              y={3 + k * 20}
              width="360"
              height="15"
              rx="4"
              fill="#42556b"
              stroke="#65798f"
            />
          ))}
          <rect x="27" y="19" width="306" height="164" rx="18" fill="#131921" />
          <rect
            x="26"
            y="14"
            width="306"
            height="164"
            rx="18"
            fill="url(#brass)"
            stroke="#ffe1a6"
            strokeWidth="3"
          />
          {[28, 328].map((a) => (
            <g key={a}>
              <rect
                x={a - 19}
                y="64"
                width="38"
                height="70"
                rx="5"
                fill="#203040"
                stroke="#95a3ab"
                strokeWidth="3"
              />
              <circle cx={a} cy="99" r="9" fill="#adbbc3" />
              <path
                d={"M" + (a - 6) + " 99h12"}
                stroke="#142331"
                strokeWidth="3"
              />
            </g>
          ))}
          <polyline
            points={points.join(" ")}
            stroke="#725639"
            strokeDasharray="6 6"
            strokeWidth="3"
            fill="none"
          />
          {!locked ? (
            <g stroke="#523220" fill="none" strokeWidth="3">
              <circle cx="180" cy="99" r="23" />
              <path d="M180 65v68M146 99h68" />
            </g>
          ) : (
            <polyline
              points={points.slice(0, n).join(" ")}
              fill="none"
              stroke="#663714"
              strokeLinejoin="round"
              strokeWidth="9"
            />
          )}
          {finished ? (
            <g className="boot">
              <polyline
                className="trace"
                points={points.join(" ")}
                stroke="#fff6c2"
                strokeWidth="3"
                fill="none"
              />
              {shape.map(([a, b]) => (
                <circle
                  key={a}
                  cx={a}
                  cy={b}
                  r="7"
                  fill="#fff"
                  stroke="#764b1f"
                  strokeWidth="3"
                />
              ))}
            </g>
          ) : (
            <g
              style={{
                transform: "translate(" + cx + "px," + cy + "px)",
                transition: "transform .24s",
              }}
            >
              <path
                d="M-16 -160V-22L-5 -7H5L16 -22V-160"
                fill="#414550"
                stroke="#0d2136"
                strokeWidth="3"
              />
              <rect
                x="-21"
                y="-58"
                width="42"
                height="32"
                rx="6"
                fill="#b4ced6"
                stroke="#253041"
                strokeWidth="3"
              />
              <circle
                r="9"
                fill={x || y ? "#ff5533" : "#19845f"}
                stroke="white"
                strokeWidth="3"
              />
            </g>
          )}
        </svg>
        {locked &&
          !finished &&
          shape.map(([a, b], i) => (
            <button
              key={i}
              className="millPoint"
              aria-label={"Punto " + (i + 1)}
              aria-current={i === n}
              disabled={i < n}
              style={{ left: a / 3.6 + "%", top: b / 1.98 + "%" }}
              onClick={() => cut(i)}
            >
              {i < n ? "✓" : i + 1}
            </button>
          ))}
      </div>
      {!finished &&
        (locked ? (
          <>
            <p>Pulsa los puntos del 1 al 4 para grabar.</p>
            <button onClick={() => cut(n)}>Trazar punto {n + 1}</button>
          </>
        ) : (
          <>
            <p role="status">
              {x || y
                ? "Mueve el cabezal " +
                  [
                    x
                      ? Math.abs(x) +
                        (x > 0 ? " a la izquierda" : " a la derecha")
                      : "",
                    y ? Math.abs(y) + (y > 0 ? " arriba" : " abajo") : "",
                  ]
                    .filter(Boolean)
                    .join(" y ")
                : "¡Centrado! Fija la plantilla."}
            </p>
            <div className="benchOptions">
              {["Izquierda", "Arriba", "Abajo", "Derecha"].map((label, i) => (
                <button
                  key={label}
                  aria-label={label}
                  onClick={() => {
                    clear();
                    tone(15);
                    X((v) => Math.max(-2, Math.min(2, v + [-1, 0, 0, 1][i])));
                    Y((v) => Math.max(-2, Math.min(2, v + [0, -1, 1, 0][i])));
                  }}
                >
                  {["←", "↑", "↓", "→"][i]}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                if (x || y) return wrong("Aún no coincide con la marca");
                clear();
                lock(true);
                tone(10);
              }}
            >
              Fijar plantilla
            </button>
          </>
        ))}
    </>
  );
}
