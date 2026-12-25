// Rivalry trophies. Every pair of rivals plays for its own named trophy in the last week of the regular season.
// The winner takes it home and keeps it until he loses it.

import { RIVALRY } from '../data/balance';
import { RIVALRY_OBJECTS, RIVALRY_WORDS } from '../data/names';
import type { Game, League, Rivalry } from './types';

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
const TOTAL = RIVALRY_WORDS.length * RIVALRY_OBJECTS.length;

/** Give every pair of rivals a trophy. Names are never shared; saved pairs keep theirs. */
export function ensureRivalries(lg: League): void {
  const all = (lg.rivalries ??= {});
  let used: Set<string> | null = null;
  for (const t of lg.teams) for (const r of t.rivals) {
    const k = key(t.id, r);
    if (all[k]) continue;
    used ??= new Set(Object.values(all).map(x => x.name));
    // spread the names around without using the league's random stream
    let i = (Math.imul(Math.min(t.id, r) * 1009 + Math.max(t.id, r) + 1, 2654435761) ^ lg.seed) >>> 0;
    let name = '', art = '';
    for (let n = 0; n < TOTAL; n++, i++) {
      const o = RIVALRY_OBJECTS[i % RIVALRY_OBJECTS.length];
      art = o.art;
      name = `The ${RIVALRY_WORDS[Math.floor((i % TOTAL) / RIVALRY_OBJECTS.length)]} ${o.name}`;
      if (!used.has(name)) break;
    }
    used.add(name);
    all[k] = { name, art, holder: 0, since: 0, streak: 0, w: [0, 0] };
    // older saves: the games these two already played count, and whoever won last has the trophy
    const h = lg.h2h?.[k];
    if (h && h[0] + h[1] > 0) {
      const [lo, hi] = k.split('-').map(Number);
      Object.assign(all[k], { w: [h[0], h[1]], holder: h[3] > h[4] ? lo : hi, since: h[2], streak: 1 });
    }
  }
}

export const rivalryOf = (lg: League, a: number, b: number): Rivalry | undefined => lg.rivalries?.[key(a, b)];

/** The trophy on the line in a game, if it is a rivalry game. */
export const trophyGame = (lg: League, g: Game) => (g.rivalry ? rivalryOf(lg, g.home, g.away) : undefined);

/** A series from one school's side. */
export function rivalrySeries(lg: League, team: number, rival: number) {
  const r = rivalryOf(lg, team, rival);
  if (!r) return null;
  const [w, l] = team < rival ? r.w : [r.w[1], r.w[0]];
  return { r, w, l, has: r.holder === team };
}

export function streakText(lg: League, r: Rivalry): string {
  if (!r.holder) return 'Nobody has won it yet';
  const who = lg.teams[r.holder - 1].school;
  return r.streak > 1 ? `${who} has won ${r.streak} in a row` : `${who} has it, won in ${r.since}`;
}

/** A rivalry game was played: hand over the trophy. */
export function recordRivalry(lg: League, g: Game): void {
  const r = trophyGame(lg, g);
  if (!r || !g.home_box || !g.away_box || g.home_box.pts === g.away_box.pts) return;
  const homeWon = g.home_box.pts > g.away_box.pts;
  const [win, lose] = homeWon ? [g.home, g.away] : [g.away, g.home];
  const took = r.holder !== win;
  r.w[win < lose ? 0 : 1]++;
  r.streak = took ? 1 : r.streak + 1;
  if (took) r.since = g.season;
  r.holder = win;
  const me = lg.userTeamId;
  if (win !== me && lose !== me) return;
  const won = win === me;
  const t = lg.teams[me - 1];
  t.fanBase = Math.max(1, Math.min(100, t.fanBase + (won ? RIVALRY.fans : -RIVALRY.fans)));
  const [hi, lo] = [Math.max(g.home_box.pts, g.away_box.pts), Math.min(g.home_box.pts, g.away_box.pts)];
  (lg.rivalryLog ??= []).push({ season: g.season, teamId: me, opp: won ? lose : win, won, score: `${hi}-${lo}`, name: r.name, art: r.art });
}

/** What the rivalry game did to your job security this season (0 if you didn't play one). */
export function rivalrySecurity(lg: League): { delta: number; text: string } | null {
  const x = lg.rivalryLog?.find(e => e.season === lg.season && e.teamId === lg.userTeamId);
  if (!x) return null;
  const school = lg.teams[x.opp - 1].school;
  return x.won ? { delta: RIVALRY.securityWin, text: `You beat your rival ${school} for ${x.name} (+${RIVALRY.securityWin}).` }
    : { delta: -RIVALRY.securityLoss, text: `Your rival ${school} won ${x.name} (-${RIVALRY.securityLoss}).` };
}
