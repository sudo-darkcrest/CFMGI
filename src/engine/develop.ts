// Player development: XP from practice and games, levels that grant skill
// points, the weekly practice focus, and the big offseason jump at camp.

import { DEV_GAIN, DEVELOP, OVR_WEIGHTS, POSITION_STRENGTHS, PRACTICE, RATING_KEYS, type RKey } from '../data/balance';
import { calcOvr, KEY_INDEX } from './player';
import { clamp, type Rng } from './rng';
import { SI } from './sim';
import { devMultipliers } from './staff';
import { checkAbilities, has } from './abilities';
import { rosterOf } from './team';
import type { League, Player } from './types';

export const xpForNext = (level: number) => DEVELOP.xpBase + level * DEVELOP.xpPerLevel;

/** Rating points a skill point buys: 1 up to 79, then it gets dearer. */
export const skillCost = (v: number) => (v >= 90 ? 3 : v >= 80 ? 2 : 1);

/** Can this rating still grow without pushing OVR past potential? */
function canRaise(p: Player, k: RKey): boolean {
  const i = KEY_INDEX[k];
  if (p.ratings[i] >= 99) return false;
  p.ratings[i]++;
  const ok = calcOvr(p.pos, p.ratings) <= p.potential;
  p.ratings[i]--;
  return ok;
}

/** Spend one skill point (or more for high ratings) on a rating. Returns false if not allowed. */
export function spendSkill(p: Player, k: RKey): boolean {
  const i = KEY_INDEX[k];
  const cost = skillCost(p.ratings[i]);
  if ((p.sp ?? 0) < cost || !canRaise(p, k)) return false;
  p.sp = (p.sp ?? 0) - cost;
  p.ratings[i]++;
  p.ovr = calcOvr(p.pos, p.ratings);
  return true;
}

/** The ratings that matter most for a position, most valuable first. */
export function keyRatings(p: Player): RKey[] {
  const w = OVR_WEIGHTS[p.pos];
  return [...POSITION_STRENGTHS[p.pos]].sort((a, b) => (w[b] ?? 0) - (w[a] ?? 0));
}

/** Auto helper: spend skill points on the most valuable ratings that can still grow. */
export function autoSpend(p: Player) {
  const keys = keyRatings(p);
  for (let guard = 0; guard < 60 && (p.sp ?? 0) > 0; guard++) {
    // the cheapest valuable upgrade: weight per cost, lowest rating breaks ties
    const w = OVR_WEIGHTS[p.pos];
    const options = keys.filter(k => canRaise(p, k) && skillCost(p.ratings[KEY_INDEX[k]]) <= (p.sp ?? 0));
    if (!options.length) break;
    options.sort((a, b) => (w[b] ?? 0.5) / skillCost(p.ratings[KEY_INDEX[b]]) - (w[a] ?? 0.5) / skillCost(p.ratings[KEY_INDEX[a]]) || p.ratings[KEY_INDEX[a]] - p.ratings[KEY_INDEX[b]]);
    spendSkill(p, options[0]);
  }
}

/** Give XP; level up and earn skill points. Returns the number of levels gained. */
export function addXp(p: Player, xp: number, autoSkill: boolean): number {
  p.xp += Math.round(xp);
  let ups = 0;
  while (p.xp >= xpForNext(p.level)) {
    p.xp -= xpForNext(p.level);
    p.level++;
    p.sp = (p.sp ?? 0) + DEVELOP.skillPerLevel;
    ups++;
  }
  if (ups && autoSkill) autoSpend(p);
  return ups;
}

const mult = (p: Player) => (DEVELOP.yearMult[p.year] ?? 1) * (DEVELOP.devMult[p.dev] ?? 1) * (0.8 + (p.ratings[KEY_INDEX.cch] ?? 60) / 250) * (has(p, 'gymrat') ? 1.1 : 1);

/** Pick a practice focus for the user's team: work on the weakest unit. */
export function autoFocus(lg: League): string {
  const t = lg.teams[lg.userTeamId - 1];
  const roster = rosterOf(lg, t);
  const unit = (pos: string[]) => {
    const ps = roster.filter(p => pos.includes(p.pos)).sort((a, b) => b.ovr - a.ovr).slice(0, 6);
    return ps.length ? ps.reduce((s, p) => s + p.ovr, 0) / ps.length : 99;
  };
  const options = Object.entries(PRACTICE).filter(([k]) => k !== 'balanced' && k !== 'kicking').map(([k, v]) => ({ k, v: unit(v.positions) }));
  options.sort((a, b) => a.v - b.v);
  return options[0]?.k ?? 'balanced';
}

/** One week of practice for every team (the user's team uses its practice focus). */
export function practiceWeek(lg: League, rng: Rng) {
  const me = lg.userTeamId;
  if (lg.practice.auto) lg.practice.focus = autoFocus(lg);
  const focus = PRACTICE[lg.practice.focus] ?? PRACTICE.balanced;
  for (const t of lg.teams) {
    const facility = 0.75 + t.facilities.practice / 20;
    const mine = t.id === me;
    const staff = devMultipliers(lg, t);
    for (const id of t.roster) {
      const p = lg.players[id];
      if (!p) continue;
      let xp = DEVELOP.practiceXp * facility * mult(p) * (staff[p.pos] ?? 1);
      if (!mine) xp *= DEVELOP.cpuPracticeXp;
      if (mine && focus.positions.includes(p.pos)) {
        xp *= DEVELOP.focusXp;
        if (rng.chance(DEVELOP.focusChance)) {
          const k = rng.pick(focus.ratings);
          if (canRaise(p, k)) { p.ratings[KEY_INDEX[k]]++; p.ovr = calcOvr(p.pos, p.ratings); }
        }
      }
      if (addXp(p, xp, !mine || lg.practice.autoSkill)) checkAbilities(p, rng);
    }
  }
}

/** XP for playing in a game. */
export function gameXp(lg: League, p: Player, line: number[]) {
  // a little extra for production (yards, tackles, scores)
  const prod = (line[SI.pyd] + line[SI.ryd] + line[SI.recyd]) / 40 + line[SI.tkl] / 3 + (line[SI.ptd] + line[SI.rtd] + line[SI.rectd]) * 2 + line[SI.dsk] * 3 + line[SI.dint] * 3;
  const staff = devMultipliers(lg, lg.teams[p.teamId - 1])[p.pos] ?? 1;
  addXp(p, (DEVELOP.gameXp + Math.min(12, prod)) * mult(p) * staff, p.teamId !== lg.userTeamId || lg.practice.autoSkill);
}

/** Offseason training camp: the big yearly jump, capped by potential. Returns OVR gained. */
export function trainingCamp(rng: Rng, p: Player, weightRoom: number, staffMult = 1): number {
  const before = p.ovr;
  const gain = DEV_GAIN[p.dev] * DEVELOP.campShare * (0.7 + p.ratings[KEY_INDEX.wrk] / 200) * (0.85 + weightRoom / 30) * staffMult;
  const keys = new Set(POSITION_STRENGTHS[p.pos]);
  RATING_KEYS.forEach((k, i) => {
    const g = keys.has(k) ? gain * (0.5 + rng.next()) : k === 'iq' || k === 'awr' || k === 'cmp' ? 1.5 * rng.next() + 0.5 : rng.next() < 0.3 ? 1 : 0;
    p.ratings[i] = clamp(Math.round(p.ratings[i] + g), 1, 99);
  });
  for (let guard = 0; guard < 12 && calcOvr(p.pos, p.ratings) > p.potential; guard++) {
    for (const k of keys) p.ratings[KEY_INDEX[k]] = Math.max(1, p.ratings[KEY_INDEX[k]] - 1);
  }
  p.ovr = calcOvr(p.pos, p.ratings);
  return p.ovr - before;
}
