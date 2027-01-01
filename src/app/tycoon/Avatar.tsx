import type { Look } from "./snapshot";
import { artSrc } from "./engine";
export const fabrics = [
  "#302538",
  "#1a8783",
  "#c24437",
  "#3456a2",
  "#714496",
  "#ffb433",
];
export const tones = ["#efaa71", "#ffcf98", "#cc8156", "#985135", "#653926"];
export function Avatar({
  look: a,
  pose = "noe",
  action = "",
  flip = false,
}: {
  look: Look;
  pose?: string;
  action?: string;
  flip?: boolean;
}) {
  if (!a.custom)
    return (
      <img
        alt=""
        draggable={false}
        src={artSrc(pose)}
        style={{ transform: flip ? "scaleX(-1)" : undefined }}
      />
    );
  const back = pose === "back" || /^stride[0123]/.test(pose),
    skin = tones[a.skin],
    cloth = fabrics[a.color],
    hair = ["#342029", "#211828", "#603324", "#181722"][a.hair];
  const step = pose.startsWith("stride")
    ? [1, 0, -1, 0][Number(pose.at(-1)) % 4]
    : 0;
  return (
    <svg
      className="doll"
      viewBox="0 0 100 158"
      aria-hidden="true"
      style={{ transform: flip ? "scaleX(-1)" : undefined }}
    >
      <ellipse cx="51" cy="150" rx="33" ry="6" fill="#2c100533" />
      <g stroke="#321e26" strokeWidth="2.1" strokeLinejoin="round">
        {[-1, 1].map((d) => (
          <g key={d} transform={`rotate(${step * d * 22} ${50 + d * 10} 112)`}>
            <rect
              x={40 + d * 11}
              y="105"
              width="19"
              height="39"
              rx="8"
              fill="#293044"
            />
            <path
              transform={`translate(${39 + d * 12} 137)`}
              d="M0 0Q11 -7 21 0L27 5Q29 14 16 13H3Q-3 12 0 0"
              fill="#fff2d6"
            />
            <path d={`M${40 + d * 12} 145h24`} stroke="#cb8c41" />
          </g>
        ))}
        <path
          d="M29 111Q24 74 48 73Q78 71 72 112Q52 120 29 111Z"
          fill={cloth}
        />
        <path
          d="M31 101Q50 109 71 102V112Q45 120 29 111Z"
          fill="#0002"
          stroke="none"
        />
        {a.suit === 1 && <path d="M39 80v13h24V80h4v34H34V80" fill="#624037" />}
        {a.suit === 2 && (
          <path d="M49 81v31M32 99h39" stroke="#fff4bb" strokeWidth="5" />
        )}
        <path
          d="M45 100q10-9 19 0m-16-5q7-7 13 0"
          stroke="#ffce69"
          fill="none"
        />
        {[-1, 1].map((d) => (
          <g
            key={d}
            transform={`rotate(${-step * d * 26 + (d === 1 && action ? -64 : 0)} ${50 + d * 20} 87)`}
          >
            <rect
              x={42 + d * 23}
              y="86"
              width="15"
              height="29"
              rx="8"
              fill={skin}
            />
            <rect
              x={41 + d * 22}
              y="80"
              width="18"
              height="18"
              rx="7"
              fill={cloth}
            />
          </g>
        ))}
        <g transform={`translate(0 ${step ? 0 : 2})`}>
          <circle cx="20" cy="58" r="10" fill={skin} />
          <rect x="19" y="15" width="67" height="65" rx="29" fill={skin} />
          {!back && (
            <>
              <path
                d="M44 43q6-5 12-1m13-1q6-4 11 0"
                fill="none"
                strokeWidth="3"
              />
              {[52, 75].map((x) => (
                <g key={x}>
                  <ellipse cx={x} cy="52" rx="4" ry="6" fill="#301a20" />
                  <circle
                    cx={x + 1}
                    cy="50"
                    r="1.8"
                    stroke="none"
                    fill="white"
                  />
                </g>
              ))}
              <path d="M57 63q7 4 14-1q-4 15-14 1" fill="#e75953" />
              <ellipse
                cx="39"
                cy="61"
                rx="8"
                ry="4"
                stroke="none"
                fill="#ff685052"
              />
              {a.extra === 1 && (
                <g fill="none" strokeWidth="3">
                  <circle cx="51" cy="52" r="11" />
                  <circle cx="76" cy="52" r="10" />
                  <path d="M62 52h4M40 49l-18-4" />
                </g>
              )}
            </>
          )}
          <path
            d={
              back
                ? "M17 55Q3 12 40 10Q90 2 88 44Q88 78 56 78Q23 79 17 55"
                : a.hair === 1
                  ? "M17 47Q4 9 47 8Q85 4 88 35L65 27L34 32L28 49Z"
                  : "M17 50Q-2 16 33 12Q60 -3 85 18Q101 39 68 28Q39 45 32 33L26 52Z"
            }
            fill={hair}
          />
          {a.hair === 2 && <circle cx="17" cy="23" r="15" fill={hair} />}
          {a.hair === 3 &&
            [20, 34, 49, 64, 78].map((x, i) => (
              <circle
                key={x}
                cx={x}
                cy={i === 0 || i === 4 ? 26 : 16}
                r="13"
                fill={hair}
              />
            ))}
          {a.extra === 2 && (
            <path
              d="M13 30Q14 4 46 4Q80 1 88 22L98 28Q96 34 68 28Z"
              fill={cloth}
            />
          )}
          {a.extra === 3 && (
            <path
              d="M12 51Q7 8 49 8Q90 6 90 51M16 48v13"
              fill="none"
              stroke="#ffb53e"
              strokeWidth="9"
            />
          )}
        </g>
      </g>
      {action && (
        <g className="handProp" transform="translate(85 82)">
          {action === "Cobrar" ? (
            <circle r="12" fill="#ffcf43" stroke="#ab5913" strokeWidth="4" />
          ) : action === "Reparar" ? (
            <path
              stroke="#e6f1ff"
              strokeWidth="6"
              d="M-5 10L7 -11M0 -12l10 6"
            />
          ) : (
            <rect
              x="-8"
              y="-10"
              width="16"
              height="24"
              rx="4"
              fill="#db3328"
              stroke="#fff4cd"
              strokeWidth="3"
            />
          )}
        </g>
      )}
    </svg>
  );
}
