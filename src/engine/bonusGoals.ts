// Bonus goals: three extra targets each season. Meeting one pays the booster club's bonus, coach XP and a
// little job security; missing one costs nothing.

import { BONUS_GOALS as B, DIVISIONS, type StatKey } from '../data/balance';
import { SI } from './sim';
import { makeRng } from './rng';
import type { BonusGoal, League, TeamRecord } from './types';

const STAT: Partial<Record<BonusGoal['kind'], { key: StatKey; label: string }>> = {
  passer: { key: 'pyd', label: 'passing yards' }, rusher: { key: 'ryd', label: 'rushing yards' },
  receiver: { key: 'recyd', label: 'receiving yards' }, sacker: { key: 'dsk', label: 'sacks' },
};

/** Pick this season's bonus goals (different from the main goal). */
export function makeBonusGoals(lg: League, exp: number, main: { kind: string; target: number }[] = []): BonusGoal[] {
  const t = lg.teams[lg.userTeamId - 1];
  const rng = makeRng((lg.seed ^ Math.imul(lg.season, 0x45d9f3b) ^ 0xb0b0) >>> 0);
  const reward = Math.round(t.budget * B.rewardShare / 10_000) * 10_000;
  const lower = t.divisionId === 1 ? 1 : 0.85;
  const div = DIVISIONS[t.divisionId - 1];
  const r10 = (v: number) => Math.round(v / 10) * 10;
  const pool = ([
    { id: 'confWins', kind: 'confWins', target: Math.min(8, Math.round(exp * 0.6) + 1), text: '', reward },
    { id: 'points', kind: 'points', target: r10((22 + exp * 1.6) * 12), text: '', reward },
    { id: 'defense', kind: 'defense', target: r10((32 - exp * 1.3) * 12), text: '', reward },
    { id: 'passer', kind: 'passer', target: Math.round(3500 * lower / 100) * 100, text: '', reward },
    { id: 'rusher', kind: 'rusher', target: Math.round(1000 * lower / 50) * 50, text: '', reward },
    { id: 'receiver', kind: 'receiver', target: Math.round(1000 * lower / 50) * 50, text: '', reward },
    { id: 'sacker', kind: 'sacker', target: 9, text: '', reward },
    { id: 'rank', kind: 'rank', target: exp >= 9 ? 10 : 25, text: '', reward },
    { id: 'class', kind: 'class', target: exp >= 9 ? 15 : 40, text: '', reward },
  ] as BonusGoal[]).filter(g => !main.some(m => m.kind === g.kind && m.target === g.target));
  for (let i = pool.length - 1; i > 0; i--) { const j = rng.int(0, i); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const out = pool.slice(0, B.perSeason);
  for (const g of out) g.text = bonusText(g, div.name);
  return out;
}

function bonusText(g: BonusGoal, div: string): string {
  switch (g.kind) {
    case 'confWins': return `Win at least ${g.target} conference games`;
    case 'points': return `Score ${g.target} points this season`;
    case 'defense': return `Allow ${g.target} points or fewer this season`;
    case 'rank': return `Finish in the ${div} Top ${g.target}`;
    case 'class': return `Sign a top-${g.target} recruiting class`;
    default: return `A player with ${g.target.toLocaleString('en-US')} ${STAT[g.kind]!.label}`;
  }
}

/** Where a goal stands: the current number (if it has one) and whether it is met. Rank and class goals are judged at season end. */
export function bonusProgress(lg: League, g: BonusGoal, rec?: TeamRecord): { now: number | null; done: boolean } {
  const st = STAT[g.kind];
  if (st) {
    const roster = lg.teams[lg.userTeamId - 1].roster;
    const now = Math.max(0, ...roster.map(id => lg.seasonStats[id]?.[SI[st.key]] ?? 0));
    return { now, done: now >= g.target };
  }
  if (!rec) return { now: null, done: !!g.met };
  if (g.kind === 'confWins') return { now: rec.cw, done: rec.cw >= g.target };
  if (g.kind === 'points') return { now: rec.pf, done: rec.pf >= g.target };
  if (g.kind === 'defense') return { now: rec.pa, done: false }; // only known at the end
  return { now: null, done: !!g.met };
}

/** Season end: mark each goal met or not. Returns the goals met. */
export function judgeBonusGoals(lg: League, rec: TeamRecord, rank: number | null, classRank: number | null): BonusGoal[] {
  const goals = lg.job.bonusGoals ?? [];
  for (const g of goals) {
    if (g.kind === 'defense') g.met = rec.pa <= g.target;
    else if (g.kind === 'rank') g.met = rank !== null && rank <= g.target;
    else if (g.kind === 'class') g.met = classRank !== null && classRank <= g.target;
    else g.met = bonusProgress(lg, g, rec).done;
  }
  return goals.filter(g => g.met);
}
