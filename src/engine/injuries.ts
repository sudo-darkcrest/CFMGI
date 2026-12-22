// Injuries: after each week's games, a few players get hurt and miss time. Injured players drop to the
// bottom of the depth chart (team.ts), so the next man up plays. The Settings slider scales how often.

import { INJURY, RATING_KEYS } from '../data/balance';
import type { Rng } from './rng';
import { depthChart, STARTERS } from './team';
import type { Game, League, Player, Team } from './types';

const INJ = RATING_KEYS.indexOf('inj' as never);

/** Heal a week: everyone hurt is one week closer. Returns players who came back on the user's team. */
export function healWeek(lg: League): Player[] {
  const back: Player[] = [];
  for (const p of Object.values(lg.players)) {
    if (!p.injury) continue;
    p.injury.weeks--;
    if (p.injury.weeks <= 0) { delete p.injury; if (p.teamId === lg.userTeamId) back.push(p); }
  }
  return back;
}

function rollWeeks(rng: Rng, t: Team): { weeks: number; type: string } {
  const total = INJURY.lengths.reduce((a, x) => a + x[0], 0);
  let r = rng.next() * total, k = 0;
  while (k < INJURY.lengths.length - 1 && r >= INJURY.lengths[k][0]) { r -= INJURY.lengths[k][0]; k++; }
  const [, lo, hi] = INJURY.lengths[k];
  const raw = rng.int(lo, hi);
  const weeks = k === INJURY.lengths.length - 1 ? raw : Math.max(1, Math.round(raw * (1 - t.facilities.training * INJURY.trainingPerLevel)));
  const kind = (['short', 'mid', 'long', 'season'] as const)[k];
  return { weeks, type: rng.pick(INJURY.types[kind]) };
}

/** Roll injuries for both teams of every game just played. Returns the user's new injuries as text. */
export function injuryWeek(lg: League, rng: Rng, games: Game[]): string[] {
  const level = (lg.settings.injuries ?? 60) / 100;
  const out: string[] = [];
  if (level <= 0) return out;
  for (const g of games) {
    for (const tid of [g.home, g.away]) {
      const t = lg.teams[tid - 1];
      if (!t) continue;
      let n = 0;
      const expected = INJURY.perGame * level;
      while (n < 3 && rng.chance(n === 0 ? expected : expected * 0.25)) n++;
      if (!n) continue;
      // the players on the field: starters at every position
      const depth = depthChart(lg, t);
      const pool: Player[] = [];
      for (const [pos, list] of depth) pool.push(...list.filter(p => !p.injury).slice(0, STARTERS[pos] ?? 1));
      for (let i = 0; i < n && pool.length; i++) {
        // tougher players (injury resistance) get hurt less
        const w = pool.map(p => Math.max(5, 110 - (p.ratings[INJ] ?? 60)));
        let r = rng.next() * w.reduce((a, b) => a + b, 0), j = 0;
        while (j < pool.length - 1 && r >= w[j]) { r -= w[j]; j++; }
        const p = pool.splice(j, 1)[0];
        p.injury = rollWeeks(rng, t);
        if (tid === lg.userTeamId) {
          const text = `${p.pos} ${p.first} ${p.last}: ${p.injury.type.toLowerCase()}, ${p.injury.weeks >= 20 ? 'out for the season' : `out ${p.injury.weeks} week${p.injury.weeks > 1 ? 's' : ''}`}.`;
          out.push(text);
          lg.news.push({ season: lg.season, week: lg.week, text: `Injury: ${text}`, teamIds: [tid] });
        }
      }
    }
  }
  return out;
}

/** A new season: everyone is healthy again. */
export function healAll(lg: League) { for (const p of Object.values(lg.players)) delete p.injury; }
