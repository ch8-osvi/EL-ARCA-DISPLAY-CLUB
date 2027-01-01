import { initial, restore, key, period, type State } from "./engine";
import { classic, type Look, type Snapshot } from "./identity";
type Cloud = {
  uid: string;
  rev: number;
  data?: Snapshot;
  backup?: Snapshot;
  op?: string;
};
type Pending = { data: Snapshot; rev: number; op: string };
export const blank = (): Snapshot => ({
  schema: 1,
  at: Date.now(),
  state: initial(),
  look: { ...classic },
});
const local = "arca.tycoon.profile";
export function guest() {
  const raw =
    localStorage.getItem(key) ?? localStorage.getItem("arca.tycoon.v1");
  if (!raw) return;
  const meta = JSON.parse(localStorage.getItem(local) || "{}");
  return {
    ...blank(),
    state: restore(raw),
    look: meta.look || { ...classic },
    at: meta.at || 0,
  };
}
export async function api(body?: object, uid = ""): Promise<Cloud> {
  const res = await fetch("/tycoon/player", {
    method: body ? "POST" : "GET",
    cache: "no-store",
    headers: {
      "x-tycoon": "25",
      "x-player-view": uid,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(11000),
  });
  if (!res.ok) {
    if (res.status === 401 && (await res.json().catch(() => null))?.unavailable)
      throw 501;
    throw res.status;
  }
  return res.json();
}
export function reason(e: unknown) {
  return e === 429
    ? "Demasiados intentos. Espera unos minutos."
    : e === 401
      ? "Revisa tus datos o vuelve a iniciar sesión."
      : e === 403
        ? "No se pudo confirmar tu identidad."
        : e === 409
          ? "Ese usuario ya existe."
          : e === 422 || e === 400
            ? "Datos no válidos. Revisa la copia."
            : "Sin conexión · Sigue como invitado";
}
export class Journal {
  unavailable = false;
  uid = "";
  rev = 0;
  look = { ...classic };
  pending?: Pending;
  choices?: { local: Snapshot; cloud: Cloud };
  status = "Invitado · En este dispositivo";
  timer = 0;
  busy = false;
  active = true;
  cleanup = () => {};
  changed = () => {};
  apply = (x: Snapshot, saved: boolean) => {
    void x;
    void saved;
  };
  get slot() {
    return "arca.tycoon.user." + this.uid;
  }
  say(s: string) {
    this.status = s;
    this.changed();
  }
  boot() {
    const x = guest();
    if (x) {
      this.look = x.look;
      this.apply(x, true);
    }
  }
  async session(login?: object) {
    const cloud = await api(login).catch((e) => {
      if (e === 501) {
        this.unavailable = true;
        this.changed();
      }
      throw e;
    });
    if (!this.active || (!login && this.started)) return;
    const cache = JSON.parse(
      localStorage.getItem("arca.tycoon.user." + cloud.uid) || "null",
    ) as Pending | null;
    const g = guest();
    if (cache && cloud.op !== cache.op) {
      if (cache.rev !== cloud.rev) {
        this.conflict(cache.data, cloud);
        return;
      }
      this.bind(cloud, cache.data);
      this.pending = cache;
      void this.flush();
      return;
    }
    if (login && g) {
      this.conflict(g, cloud);
      return;
    }
    if (cache?.op === cloud.op && cache)
      localStorage.removeItem("arca.tycoon.user." + cloud.uid);
    this.bind(cloud, cloud.data);
  }
  started = false;
  conflict(local: Snapshot, cloud: Cloud) {
    clearTimeout(this.timer);
    this.choices = { local, cloud };
    this.say("Elige una partida");
  }
  bind(cloud: Cloud, data?: Snapshot) {
    this.uid = cloud.uid;
    this.rev = cloud.rev;
    this.pending = undefined;
    this.choices = undefined;
    const x = data || blank();
    this.look = x.look;
    this.apply(x, !!data);
    this.say("Cuenta · Guardado");
  }
  choose(local: boolean) {
    const c = this.choices!;
    const x = local ? c.local : c.cloud.data;
    localStorage.setItem(
      "arca.tycoon.user." + c.cloud.uid + ".backup",
      JSON.stringify(c.local),
    );
    localStorage.removeItem("arca.tycoon.user." + c.cloud.uid);
    this.bind(c.cloud, x);
    if (local) this.save(c.local.state, true);
  }
  save(state: State, urgent = false) {
    if (this.choices || !this.active) return;
    const week = 1 + Math.floor((period(state).day - 1) / 7);
    if (week !== this.look.week)
      this.look = { ...this.look, week, baseline: state.sales, paid: false };
    const data: Snapshot = {
      schema: 1,
      at: Date.now(),
      state,
      look: this.look,
    };
    try {
      if (!this.uid) {
        localStorage.setItem(key, JSON.stringify(state));
        localStorage.setItem(
          local,
          JSON.stringify({ at: data.at, look: this.look }),
        );
        return;
      }
      if (!this.pending) this.say("Pendiente de sincronizar");
      this.pending = { data, rev: this.rev, op: crypto.randomUUID() };
      localStorage.setItem(this.slot, JSON.stringify(this.pending));
      if (!this.timer || urgent) {
        clearTimeout(this.timer);
        this.timer = window.setTimeout(
          () => void this.flush(),
          urgent ? 350 : 12000,
        );
      }
    } catch {
      this.say("Sin espacio · Exporta una copia");
    }
  }
  async flush() {
    clearTimeout(this.timer);
    this.timer = 0;
    if (this.busy || !this.pending || this.choices || !this.active) return;
    const p = this.pending;
    this.busy = true;
    this.say("Guardando…");
    try {
      const result = await api({ action: "save", ...p }, this.uid);
      this.rev = result.rev;
      if (this.pending === p) {
        this.pending = undefined;
        if (JSON.parse(localStorage.getItem(this.slot) || "null")?.op === p.op)
          localStorage.removeItem(this.slot);
        this.say("Guardado");
      } else {
        this.pending.rev = result.rev;
        localStorage.setItem(this.slot, JSON.stringify(this.pending));
        clearTimeout(this.timer);
        this.timer = window.setTimeout(() => void this.flush(), 2500);
        this.say("Guardando…");
      }
    } catch (e) {
      if (e === 409) {
        try {
          const cloud = await api(undefined, this.uid);
          if (cloud.uid === this.uid) {
            this.conflict((this.pending || p).data, cloud);
            return;
          }
        } catch {}
      }
      this.say(
        e === 401 || e === 403
          ? "Sesión caducada · Inicia sesión"
          : e === 422
            ? "Copia pendiente · Datos no válidos"
            : "Sin conexión · Reintentar",
      );
      if (e !== 401 && e !== 403 && e !== 422)
        this.timer = window.setTimeout(() => void this.flush(), 30000);
    } finally {
      this.busy = false;
    }
  }
  replace(x: Snapshot, previous: Snapshot) {
    localStorage.setItem(this.slot + ".backup", JSON.stringify(previous));
    this.look = x.look;
    this.apply(x, true);
    this.save(x.state, true);
    this.changed();
  }
  async exit(password?: string) {
    if (this.busy) throw Error();
    if (this.pending && !password) {
      await this.flush();
      if (this.pending || this.choices) throw Error();
    }
    await api(
      password ? { action: "delete", password } : { action: "logout" },
      this.uid,
    );
    this.active = false;
    localStorage.removeItem(this.slot);
    localStorage.removeItem(this.slot + ".backup");
    location.reload();
  }
}
