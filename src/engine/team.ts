import type { League, Player, Position, Team } from './types';

/** Starters counted for team ratings (a basic 11 + 11 + kickers). */
export const STARTERS: Partial<Record<Position, number>> = {
  QB: 1, RB: 1, WR: 3, TE: 1, LT: 1, LG: 1, C: 1, RG: 1, RT: 1,
  DE: 2, DT: 2, OLB: 2, MLB: 1, CB: 2, FS: 1, SS: 1, K: 1, P: 1,
};
const OFFENSE: Position[] = ['QB', 'RB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'];
const DEFENSE: Position[] = ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'];

export const rosterOf = (lg: League, t: Team): Player[] => t.roster.map(id => lg.players[id]).filter(Boolean);

/** Best players at each position, in OVR order (a simple auto depth chart). */
export function depthByPos(players: Player[]): Map<Position, Player[]> {
  const m = new Map<Position, Player[]>();
  for (const p of players) (m.get(p.pos) ?? m.set(p.pos, []).get(p.pos)!).push(p);
  // injured players drop to the bottom of the depth chart until they heal
  for (const list of m.values()) list.sort((a, b) => (a.injury ? 1 : 0) - (b.injury ? 1 : 0) || b.ovr - a.ovr);
  return m;
}

/** The team's depth chart: the coach's manual order where set, then everyone else by OVR. */
export function depthChart(lg: League, t: Team): Map<Position, Player[]> {
  const auto = depthByPos(rosterOf(lg, t));
  if (!t.depth) return auto;
  for (const [pos, ids] of Object.entries(t.depth) as [Position, number[]][]) {
    const list = auto.get(pos);
    if (!list || !ids?.length) continue;
    const manual = ids.map(id => lg.players[id]).filter(p => p && p.teamId === t.id && p.pos === pos);
    const rest = list.filter(p => !manual.includes(p));
    const all = [...manual, ...rest];
    auto.set(pos, [...all.filter(p => !p.injury), ...all.filter(p => p.injury)]);
  }
  return auto;
}

export interface TeamRatings { ovr: number; off: number; def: number; st: number }

export function teamRatings(lg: League, t: Team): TeamRatings {
  const depth = depthChart(lg, t);
  const avg = (positions: Position[]) => {
    let sum = 0, n = 0;
    for (const pos of positions) for (const p of (depth.get(pos) ?? []).slice(0, STARTERS[pos] ?? 0)) { sum += p.ovr; n++; }
    return n ? sum / n : 0;
  };
  const off = avg(OFFENSE), def = avg(DEFENSE), st = avg(['K', 'P']);
  return { off: Math.round(off), def: Math.round(def), st: Math.round(st), ovr: Math.round(off * 0.46 + def * 0.46 + st * 0.08) };
}

/** Program prestige shown as 1-5 stars (half stars allowed). */
export const prestigeStars = (prestige: number) => Math.max(0.5, Math.round(prestige / 10) / 2);

export const fmtMoney = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`;
