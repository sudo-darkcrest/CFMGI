// Bowls and playoffs. After championship week the playoff committee seeds a
// bracket in every division (size from league settings) and Division I fills
// its bowl games. Each round is played a week apart; the last game crowns the
// national champion.

import { BOWLS, POSTSEASON, SEASON } from '../data/balance';
import type { Bracket, Game, League, TeamRecord } from './types';

const nextPow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));

/** Seeds in bracket order, e.g. 8 -> [1, 8, 4, 5, 2, 7, 3, 6]. */
export function bracketOrder(n: number): number[] {
  let order = [1, 2];
  while (order.length < n) {
    const m = order.length * 2 + 1;
    order = order.flatMap(s => [s, m - s]);
  }
  return order;
}

export const roundsOf = (b: Bracket) => Math.log2(b.rounds[0].length);

export function roundName(b: Bracket, r: number): string {
  const left = roundsOf(b) - r;
  return left === 1 ? 'National Championship' : left === 2 ? 'Semifinal' : left === 3 ? 'Quarterfinal' : r === 0 ? 'First round' : 'Second round';
}

const winnerOf = (g: Game) => (g.home_box!.pts > g.away_box!.pts ? g.home : g.away);

/** Pick the playoff field: the best conference champions get automatic spots, then the highest-ranked teams. */
export function playoffField(lg: League, divisionId: number, ranking: number[], size: number): number[] {
  const champs = new Set(lg.games.filter(g => g.kind === 'confChamp' && g.played && g.divisionId === divisionId).map(winnerOf));
  const n = Math.min(size, ranking.length);
  const auto = n >= 12 ? Math.round(n * 5 / 12) : 0;
  const field = ranking.filter(id => champs.has(id)).slice(0, auto);
  for (const id of ranking) { if (field.length >= n) break; if (!field.includes(id)) field.push(id); }
  // seeds follow the committee's ranking
  return field.sort((a, b) => ranking.indexOf(a) - ranking.indexOf(b));
}

/** Set up the postseason after championship week. Returns headlines. */
export function startPostseason(lg: League, recs: Map<number, TeamRecord>, rank: (divisionId: number) => number[]): string[] {
  const week = SEASON.champWeek + 1;
  const headlines: string[] = [];
  lg.post = { brackets: [], startWeek: week };
  const inPlayoff = new Set<number>();
  for (const d of lg.divisions) {
    const ranking = rank(d.id);
    const seeds = playoffField(lg, d.id, ranking, lg.settings.playoffSize);
    seeds.forEach(id => inPlayoff.add(id));
    const P = nextPow2(seeds.length);
    const first = bracketOrder(P).map(s => seeds[s - 1] ?? 0);
    const rounds: number[][] = [first];
    for (let size = P / 2; size >= 1; size /= 2) rounds.push(Array(size).fill(0));
    const b: Bracket = { divisionId: d.id, seeds, rounds };
    lg.post.brackets.push(b);
    advanceByes(b);
    scheduleRound(lg, b, 0, week);
    if (seeds.includes(lg.userTeamId)) headlines.push(`You made the ${d.name} playoff as the No. ${seeds.indexOf(lg.userTeamId) + 1} seed!`);
  }
  headlines.push(...scheduleBowls(lg, recs, rank(1), inPlayoff, week));
  return headlines;
}

/** First-round byes: a team facing an empty slot moves straight on. */
function advanceByes(b: Bracket) {
  const r0 = b.rounds[0];
  for (let i = 0; i < r0.length; i += 2) {
    const [a, c] = [r0[i], r0[i + 1]];
    if (a && !c) b.rounds[1][i / 2] = a;
    else if (c && !a) b.rounds[1][i / 2] = c;
  }
}

function scheduleRound(lg: League, b: Bracket, r: number, week: number) {
  const teams = b.rounds[r];
  const late = roundsOf(b) - r <= 3 && r > 0;
  let site = 0;
  for (let i = 0; i < teams.length; i += 2) {
    const [a, c] = [teams[i], teams[i + 1]];
    if (!a || !c) continue;
    // the higher seed hosts the early rounds
    const [home, away] = b.seeds.indexOf(a) <= b.seeds.indexOf(c) ? [a, c] : [c, a];
    const name = roundName(b, r);
    const bowl = late && b.divisionId === 1 && name !== 'National Championship' ? BOWLS[site++ % 6].name : '';
    lg.games.push({
      id: lg.nextIds.game++, season: lg.season, week, divisionId: b.divisionId, kind: 'playoff', round: r,
      name: bowl ? `${bowl} · Playoff ${name}` : `Playoff ${name}`, home, away, neutral: late || roundsOf(b) - r === 1, conf: false, rivalry: false, played: false,
    });
  }
}

function scheduleBowls(lg: League, recs: Map<number, TeamRecord>, ranking: number[], inPlayoff: Set<number>, week: number): string[] {
  const order = (id: number) => { const i = ranking.indexOf(id); return i >= 0 ? i : 999 - (recs.get(id)!.w * 10) - lg.teams[id - 1].prestige / 10; };
  const pool = lg.teams.filter(t => t.divisionId === 1 && !inPlayoff.has(t.id) && recs.get(t.id)!.w >= POSTSEASON.bowlWins)
    .map(t => t.id).sort((a, b) => order(a) - order(b));
  const bowls = BOWLS.slice(6);
  const n = Math.min(bowls.length, Math.floor(pool.length / 2));
  const out: string[] = [];
  const met = new Set(lg.games.filter(g => g.played).map(g => `${Math.min(g.home, g.away)}-${Math.max(g.home, g.away)}`));
  for (let i = 0; i < n; i++) {
    const a = pool.shift()!;
    const conf = lg.teams[a - 1].conferenceId;
    // tie-ins: each bowl prefers an opponent from another conference that it hasn't played
    let j = pool.findIndex(id => lg.teams[id - 1].conferenceId !== conf && !met.has(`${Math.min(a, id)}-${Math.max(a, id)}`));
    if (j < 0) j = 0;
    const c = pool.splice(j, 1)[0];
    if (!c) break;
    const bowl = bowls[i];
    lg.games.push({
      id: lg.nextIds.game++, season: lg.season, week, divisionId: 1, kind: 'bowl', name: bowl.name, home: a, away: c,
      neutral: true, conf: false, rivalry: false, played: false, round: i,
    });
    if (a === lg.userTeamId || c === lg.userTeamId) out.push(`Bowl bid! You'll play ${lg.teams[(a === lg.userTeamId ? c : a) - 1].school} in the ${bowl.name} (${bowl.site}).`);
  }
  return out;
}

/** After a postseason week: move winners on and schedule the next round. Returns true while games remain. */
export function advancePlayoffs(lg: League, week: number): { more: boolean; headlines: string[] } {
  const headlines: string[] = [];
  let more = false;
  if (!lg.post) return { more, headlines };
  for (const b of lg.post.brackets) {
    if (b.champion) continue;
    const games = lg.games.filter(g => g.kind === 'playoff' && g.divisionId === b.divisionId && g.week === week && g.played);
    let r = -1;
    for (const g of games) {
      r = g.round!;
      const i = b.rounds[r].indexOf(g.home);
      b.rounds[r + 1][Math.floor(i / 2)] = winnerOf(g);
    }
    if (r < 0) continue;
    if (r + 1 === b.rounds.length - 1) {
      b.champion = b.rounds[r + 1][0];
      const div = lg.divisions[b.divisionId - 1];
      const text = `${lg.teams[b.champion - 1].school} are the ${div.name} national champions!`;
      headlines.push(text);
      lg.news.push({ season: lg.season, week, text, teamIds: [b.champion] });
      continue;
    }
    scheduleRound(lg, b, r + 1, week + 1);
    more = true;
  }
  return { more, headlines };
}

/** Payout and prestige for a team's postseason game. */
export function postseasonPayout(lg: League, g: Game): number {
  const t = lg.teams[lg.userTeamId - 1];
  if (g.kind === 'playoff') return t.budget * POSTSEASON.playoffPayout;
  if (g.kind === 'bowl') {
    const [hi, lo] = POSTSEASON.bowlPayout;
    const n = lg.games.filter(x => x.kind === 'bowl').length;
    return t.budget * (hi - (hi - lo) * ((g.round ?? 0) / Math.max(1, n - 1)));
  }
  return 0;
}

/** The champion of a division this season, if decided. */
export const championOf = (lg: League, divisionId: number) => lg.post?.brackets.find(b => b.divisionId === divisionId)?.champion;
