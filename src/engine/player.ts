import {
  BODY, DEV_SPEEDS, DEV_WEIGHTS, KEY_SKILL_BONUS, OVR_WEIGHTS, PERSONALITIES, PERSONALITY_WEIGHTS,
  POSITION_STRENGTHS, RATING_KEYS, RATING_SD, YEAR_BONUS, type RKey,
} from '../data/balance';
import { ARCHETYPES, FIRST_NAMES, LAST_NAMES, PLACES, STATES } from '../data/names';
import { clamp, type Rng } from './rng';
import type { ClassYear, Player, PotentialGrade, Position } from './types';

export const KEY_INDEX: Record<RKey, number> = Object.fromEntries(RATING_KEYS.map((k, i) => [k, i])) as Record<RKey, number>;

export const rating = (p: Pick<Player, 'ratings'>, k: RKey) => p.ratings[KEY_INDEX[k]];

/** Overall = weighted average of the position's key ratings, rounded. */
export function calcOvr(pos: Position, ratings: number[]): number {
  const w = OVR_WEIGHTS[pos];
  let sum = 0, tot = 0;
  for (const [k, wt] of Object.entries(w) as [RKey, number][]) { sum += ratings[KEY_INDEX[k]] * wt; tot += wt; }
  return Math.round(sum / tot);
}

export function potentialGrade(potential: number): PotentialGrade {
  if (potential >= 90) return 'A+';
  if (potential >= 82) return 'A';
  if (potential >= 74) return 'B';
  if (potential >= 66) return 'C';
  if (potential >= 58) return 'D';
  return 'F';
}

function weighted<T>(rng: Rng, items: readonly T[], weights: number[]): T {
  let r = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

const YEARS: ClassYear[] = ['FR', 'SO', 'JR', 'SR'];

export interface GenPlayerArgs {
  id: number;
  teamId: number;
  pos: Position;
  /** the division's rating mean, already shifted for team prestige */
  mean: number;
  year?: ClassYear;
}

/** Create one player with ratings shaped by position, class year and team quality. */
export function genPlayer(rng: Rng, a: GenPlayerArgs): Player {
  const year = a.year ?? rng.pick(YEARS);
  const yi = YEARS.indexOf(year);
  const strengths = new Set(POSITION_STRENGTHS[a.pos]);
  const talent = rng.normal(0, 5); // some players are simply better across the board
  const base = a.mean + yi * YEAR_BONUS + talent;
  const ratings = RATING_KEYS.map(k => {
    const key = strengths.has(k);
    const mental = ['iq', 'awr', 'cmp', 'ldr', 'wrk', 'cch', 'sta', 'inj'].includes(k);
    const mean = key ? base + KEY_SKILL_BONUS : mental ? base : base - 22;
    return Math.round(clamp(rng.normal(mean, key ? RATING_SD * 0.7 : RATING_SD), 1, 99));
  });
  // kickers and punters don't need to be fast, linemen are strong, etc.
  if (a.pos === 'K' || a.pos === 'P') ratings[KEY_INDEX.str] = Math.round(clamp(rng.normal(40, 8), 1, 99));
  const ovr = calcOvr(a.pos, ratings);
  const dev = weighted(rng, DEV_SPEEDS, DEV_WEIGHTS);
  const devRoom = { Slow: 4, Normal: 9, Fast: 14, Elite: 20 }[dev];
  const potential = Math.round(clamp(ovr + rng.normal(devRoom * (4 - yi) / 3, 4), ovr, 99));
  const [[hMin, hMax], [wMin, wMax]] = BODY[a.pos];
  const stars = ovr >= 80 ? 5 : ovr >= 72 ? 4 : ovr >= 62 ? 3 : ovr >= 50 ? 2 : 1;
  return {
    id: a.id,
    teamId: a.teamId,
    first: rng.pick(FIRST_NAMES),
    last: rng.pick(LAST_NAMES),
    pos: a.pos,
    year,
    redshirt: yi > 0 && rng.chance(0.2),
    num: 0, // assigned per team after the roster is built
    heightIn: rng.int(hMin, hMax),
    weightLb: rng.int(wMin, wMax),
    hometown: rng.pick(PLACES),
    state: rng.pick(STATES),
    ratings,
    potential,
    dev,
    personality: weighted(rng, PERSONALITIES, PERSONALITY_WEIGHTS),
    archetype: rng.pick(ARCHETYPES[a.pos]),
    abilities: [],
    level: 1 + yi,
    xp: 0,
    morale: rng.int(60, 90),
    stars,
    ovr,
    career: [],
  };
}

/** Jersey number ranges by position (college rules allow 0-99; these are the usual looks). */
const NUM_RANGES: Record<Position, [number, number][]> = {
  QB: [[1, 19]], RB: [[1, 49]], FB: [[30, 49]], WR: [[1, 19], [80, 89]], TE: [[80, 89], [40, 49]],
  LT: [[50, 79]], LG: [[50, 79]], C: [[50, 79]], RG: [[50, 79]], RT: [[50, 79]],
  DE: [[90, 99], [40, 59]], DT: [[90, 99], [50, 79]], OLB: [[40, 59], [1, 39]], MLB: [[40, 59]],
  CB: [[1, 39]], FS: [[1, 39]], SS: [[1, 39]], K: [[1, 49], [90, 99]], P: [[1, 49], [90, 99]],
};

/** Give everyone on a roster a unique jersey number in a believable range. */
export function assignNumbers(rng: Rng, players: Player[], used = new Set<number>()) {
  for (const p of players) {
    for (let tries = 0; tries < 60; tries++) {
      const [lo, hi] = rng.pick(NUM_RANGES[p.pos]);
      const n = rng.int(lo, hi);
      if (!used.has(n)) { used.add(n); p.num = n; break; }
    }
    if (!p.num) for (let n = 0; n < 100; n++) if (!used.has(n)) { used.add(n); p.num = n; break; }
  }
}

export const heightText = (inches: number) => `${Math.floor(inches / 12)}'${inches % 12}"`;
