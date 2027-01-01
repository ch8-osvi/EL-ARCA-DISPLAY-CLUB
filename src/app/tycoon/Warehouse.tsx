import { Wholesale } from "./Casa";
import { useState } from "react";
import {
  market,
  prices,
  price,
  products,
  pack,
  freeStock,
  catalog,
  retail,
  parts,
  partPrice,
  type State,
} from "./engine";
import { Supply } from "./Desk";
import { Rack } from "./Accessories";

type Props = {
  s: State;
  act: (action: string, i?: number) => void;
  open: (menu: string) => void;
};
export function Pricing({ s, act, open }: Props) {
  return (
    <div className="warehouse">
      <p>
        Solo cambia lo que cobras en pedidos nuevos. El coste de compra sigue
        igual.
      </p>
      {prices.map((p, i) => (
        <article key={p.name} className={i === s.policy ? "current" : ""}>
          <strong>
            {p.name} {i === s.policy ? "· Activa" : ""}
          </strong>
          <p>{p.detail}</p>
          <b>Tukola · Coste 10 · Venta {price(0, i)}</b>
          <small>Ganancia por unidad +{price(0, i) - 10}</small>
          <details>
            <summary>Comparar otros productos</summary>
            {market(s)
              .filter((n) => n !== 2 && n !== 0)
              .map((n) => (
                <small key={n}>
                  {products[n].name} · Venta {price(n, i)} · Ganas{" "}
                  {price(n, i) - products[n].cost}
                </small>
              ))}
            {catalog.map((a, n) => (
              <small key={a.name}>
                {a.name} · Venta {retail(n, i)} · Ganas {retail(n, i) - a.cost}
              </small>
            ))}
            {s.owned.includes(1) &&
              parts.map((a, n) => (
                <small key={a.name}>
                  {a.name} · Venta {partPrice(n, i)} · Ganas{" "}
                  {partPrice(n, i) - a.cost}
                </small>
              ))}
            {s.owned.includes(2) && (
              <small>
                CNC · Venta {price(4, i)} · Ganas {price(4, i)}
              </small>
            )}
          </details>
          <button
            aria-pressed={i === s.policy}
            disabled={i === s.policy}
            onClick={() => {
              act("policy", i);
              open("Almacén");
            }}
          >
            {i === s.policy
              ? "Precio actual"
              : i === 1
                ? "Volver a Normal"
                : "Aplicar " + p.name}
          </button>
        </article>
      ))}
      <button onClick={() => open("Almacén")}>Volver al almacén</button>
    </div>
  );
}
export function Warehouse({
  s,
  act,
  open,
  art,
}: Props & { art: (name: string) => React.ReactNode }) {
  const [note, set] = useState("");
  function buy(action: string, i: number) {
    const a =
      action === "part"
        ? parts[i]
        : action === "variant"
          ? catalog[i]
          : products[i];
    const qty = action === "buy" ? pack(s.money, i) : 1;
    const cost = a.cost * qty;
    if (cost > s.money)
      return set("Te faltan " + (cost - s.money) + " monedas");
    act(action, i);
    set("Compra · " + qty + " × " + a.name + " · −" + cost + " monedas");
  }
  return (
    <div className="warehouse">
      <div className="till" role="status">
        Saldo {s.money} · {prices[s.policy].name}
        {note && <span>{note}</span>}
      </div>
      <Wholesale s={s} act={act} />
      {market(s).map((i) => {
        const p = products[i],
          qty = pack(s.money, i),
          total = p.cost * qty;
        return (
          <article key={i}>
            <div className="stockInfo">
              {art(p.art)}
              <div>
                <strong>{p.name}</strong>
                <small>
                  En stock {s.stock[i]} · Libres {freeStock(s, i)}
                </small>
              </div>
            </div>
            {i === 2 ? (
              <>
                <small>Surtido variado · Coste unitario 16</small>
                <small>
                  Consulta venta y ganancia por variante abajo. El margen usa el
                  coste de reponer una sola unidad.
                </small>
              </>
            ) : (
              <>
                <small>
                  Coste unitario {p.cost} · Venta actual {price(i, s.policy)}
                </small>
                <b>Ganancia por unidad +{price(i, s.policy) - p.cost}</b>
              </>
            )}
            <button disabled={s.money < total} onClick={() => buy("buy", i)}>
              Comprar {qty} · {total} monedas
            </button>
            {i !== 2 && qty > 1 && (
              <button className="single" onClick={() => buy("single", i)}>
                Solo 1 · {p.cost} monedas
              </button>
            )}
            {s.money < total && (
              <small className="short">
                Te faltan {total - s.money} monedas
              </small>
            )}
          </article>
        );
      })}
      <Rack s={s} act={buy} />
      {s.owned.includes(1) && <Supply s={s} act={buy} />}
      <button
        aria-pressed={s.auto}
        onClick={() => {
          set("");
          act("auto");
        }}
      >
        Reposición automática · {s.auto ? "ON" : "OFF"}
      </button>
      <small>
        Al quedar una unidad libre o menos, compra hasta cinco. Repone también
        repuestos agotados. Siempre deja 20 monedas para ti.
      </small>
      {s.sales >= 2 || s.policy !== 1 ? (
        <button onClick={() => open("Precios de venta")}>
          Precios de venta
        </button>
      ) : (
        <small>Precios de venta se abre al completar dos ventas.</small>
      )}
      <button
        disabled={!s.bag.length}
        onClick={() => {
          set("");
          act("return");
        }}
      >
        Devolver bolsa al almacén
      </button>
      {s.owned.includes(6) && (
        <button onClick={() => open("Jagua")}>Gestionar Jagua</button>
      )}
      <small>
        Simulación con monedas ficticias. Las marcas identifican productos y no
        patrocinan el juego.
      </small>
    </div>
  );
}
