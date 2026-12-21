import type { League, Player, Position, Team } from './types';

/** Starters counted for team ratings (a basic 11 + 11 + kickers). */
export const STARTERS: Partial<Record<Position, number>> = {
  QB: 1, RB: 1, WR: 3, TE: 1, LT: 1, LG: 1, C: 1, RG: 1, RT: 1,
  DE: 2, DT: 2, OLB: 2, MLB: 1, CB: 2, FS: 1, SS: 1, K: 1, P: 1,
};
const OFFENSE: Position[] = ['QB', 'RB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'];
const DEFENSE: Position[] = ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'];

export const rosterOf = (lg: League, t: Team): Player[] => t.roster.map(id => lg.players[id - 1]).filter(Boolean);

/** Best players at each position, in OVR order (a simple auto depth chart). */
export function depthByPos(players: Player[]): Map<Position, Player[]> {
  const m = new Map<Position, Player[]>();
  for (const p of players) (m.get(p.pos) ?? m.set(p.pos, []).get(p.pos)!).push(p);
  for (const list of m.values()) list.sort((a, b) => b.ovr - a.ovr);
  return m;
}

export interface TeamRatings { ovr: number; off: number; def: number; st: number }

export function teamRatings(lg: League, t: Team): TeamRatings {
  const depth = depthByPos(rosterOf(lg, t));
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
