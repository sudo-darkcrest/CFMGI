// Seeded random numbers. The same seed always gives the same league, so any
// generation or (later) any game can be replayed exactly.

export interface Rng {
  /** float in [0, 1) */
  next(): number;
  /** integer in [min, max] inclusive */
  int(min: number, max: number): number;
  /** pick one item */
  pick<T>(list: readonly T[]): T;
  /** normally distributed value (Box-Muller) */
  normal(mean: number, sd: number): number;
  /** true with probability p */
  chance(p: number): boolean;
  /** the current internal state, so a save can resume the exact sequence */
  state(): number;
}

/** mulberry32: tiny, fast, good enough for games. */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: list => list[Math.floor(next() * list.length)],
    normal: (mean, sd) => {
      const u = Math.max(next(), 1e-12), v = next();
      return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    chance: p => next() < p,
    state: () => s,
  };
  return rng;
}

/** A fresh random seed for a new league. */
export const newSeed = () => Math.floor(Math.random() * 2 ** 31);

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
