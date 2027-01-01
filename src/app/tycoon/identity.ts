import type { State } from "./engine";
export const classic = {
  alias: "Noé",
  skin: 0,
  hair: 0,
  color: 0,
  suit: 0,
  extra: 0,
  custom: false,
  decor: 0,
  week: 0,
  baseline: 0,
  paid: false,
};
export type Look = typeof classic;
export type Snapshot = { schema: 1; at: number; look: Look; state: State };
