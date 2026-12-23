// End-of-season honors (player of the year with its weekly watch list,
// position awards, coach and freshman of the year, All-American and
// All-Conference teams) and the pro draft.

import { proDraftBoost, proDraftOrder } from './pro';
import { addRookie, userPickIndex } from './proCareer';
import { ALL_TEAM_SLOTS, AWARD_NAMES, DIVISIONS, DRAFT, PRO_TEAMS } from '../data/balance';
import { clamp, type Rng } from './rng';
import { SI } from './sim';
import type { AwardEntry, League, Player, TeamRecord } from './types';

const zero = new Array(40).fill(0);
const statsOf = (lg: League, p: Player) => lg.seasonStats[p.id] ?? zero;

/** What a player produced this season, in rough "points". */
export function production(p: Player, s: number[]): number {
  switch (p.pos) {
    case 'QB': return s[SI.pyd] / 25 + s[SI.ptd] * 4 - s[SI.int] * 2 + s[SI.ryd] / 10 + s[SI.rtd] * 6;
    case 'RB': case 'FB': return s[SI.ryd] / 10 + s[SI.rtd] * 6 + s[SI.recyd] / 10 + s[SI.rectd] * 6;
    case 'WR': case 'TE': return s[SI.recyd] / 10 + s[SI.rectd] * 6 + s[SI.rec] * 0.5;
    case 'DE': case 'DT': return s[SI.tkl] + s[SI.tfl] * 2 + s[SI.dsk] * 4 + s[SI.ff] * 3;
    case 'OLB': case 'MLB': return s[SI.tkl] + s[SI.tfl] * 2 + s[SI.dsk] * 4 + s[SI.dint] * 5 + s[SI.pbu] * 2 + s[SI.ff] * 3;
    case 'CB': case 'FS': case 'SS': return s[SI.tkl] * 0.7 + s[SI.dint] * 6 + s[SI.pbu] * 3 + s[SI.ff] * 3;
    case 'K': return s[SI.fgm] * 3 - (s[SI.fga] - s[SI.fgm]) * 2 + s[SI.xpm];
    case 'P': return s[SI.pnt] ? (s[SI.pntyd] / s[SI.pnt] - 35) * 4 + s[SI.pnt] * 0.3 : 0;
    default: return 0; // linemen: judged on ratings and games played
  }
}

/** Score for All-American style teams: talent plus production, needs real playing time. */
function honorScore(lg: League, p: Player): number {
  const s = statsOf(lg, p);
  const gp = s[SI.gp];
  if (gp < 5) return -1;
  return p.ovr * 2 + production(p, s) / Math.max(1, gp) * 3 + gp;
}

/** Player of the year race: skill players, production plus team success. */
export function poyRace(lg: League, divisionId: number, recs: Map<number, TeamRecord>, n = 10) {
  const out: { p: Player; score: number; line: string }[] = [];
  for (const t of lg.teams) {
    if (t.divisionId !== divisionId) continue;
    const w = recs.get(t.id)?.w ?? 0;
    for (const id of t.roster) {
      const p = lg.players[id];
      if (!p || !['QB', 'RB', 'WR', 'TE'].includes(p.pos)) continue;
      const s = statsOf(lg, p);
      if (!s[SI.gp]) continue;
      out.push({ p, score: production(p, s) + w * 6 + p.ovr / 2, line: statLine(p, s) });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, n);
}

export function statLine(p: Player, s: number[]): string {
  switch (p.pos) {
    case 'QB': return `${s[SI.pyd]} pass yds, ${s[SI.ptd]} TD, ${s[SI.int]} INT${s[SI.ryd] > 200 ? `, ${s[SI.ryd]} rush yds` : ''}`;
    case 'RB': case 'FB': return `${s[SI.ryd]} rush yds, ${s[SI.rtd]} TD${s[SI.recyd] > 150 ? `, ${s[SI.recyd]} rec yds` : ''}`;
    case 'WR': case 'TE': return `${s[SI.rec]} catches, ${s[SI.recyd]} yds, ${s[SI.rectd]} TD`;
    case 'K': return `${s[SI.fgm]}/${s[SI.fga]} FG`;
    case 'P': return `${s[SI.pnt] ? (s[SI.pntyd] / s[SI.pnt]).toFixed(1) : 0} yds a punt`;
    case 'LT': case 'LG': case 'C': case 'RG': case 'RT': return `${s[SI.gp]} starts, ${p.ovr} OVR`;
    default: return `${s[SI.tkl]} tackles${s[SI.dsk] ? `, ${s[SI.dsk]} sacks` : ''}${s[SI.dint] ? `, ${s[SI.dint]} INT` : ''}`;
  }
}

const entry = (_lg: League, k: string, d: number, p: Player, note?: string, c?: number): AwardEntry =>
  ({ k, d, ...(c ? { c } : {}), pid: p.id, name: `${p.first} ${p.last}`, pos: p.pos, teamId: p.teamId, ...(note ? { note } : {}) });

/** Hand out every award for the season that just ended. Returns headlines for the user. */
export function seasonAwards(lg: League, recs?: Map<number, TeamRecord>, expected?: (teamId: number) => number): string[] {
  const list: AwardEntry[] = [];
  const finalists: NonNullable<import('./types').SeasonAwards['finalists']> = [];
  const r = recs ?? recordsLite(lg);
  for (const d of lg.divisions) {
    const players = lg.teams.filter(t => t.divisionId === d.id).flatMap(t => t.roster.map(id => lg.players[id]).filter(Boolean));
    const scored = players.map(p => ({ p, s: honorScore(lg, p) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    // player of the year and finalists
    const race = poyRace(lg, d.id, r, 4);
    race.forEach(x => finalists.push({ d: d.id, pid: x.p.id, name: `${x.p.first} ${x.p.last}`, pos: x.p.pos, teamId: x.p.teamId, note: x.line }));
    if (race[0]) list.push(entry(lg, 'poy', d.id, race[0].p, race[0].line));
    // position awards
    for (const [group, positions] of ALL_TEAM_SLOTS) {
      const best = scored.find(x => positions.includes(x.p.pos));
      if (best) list.push(entry(lg, `pos:${group}`, d.id, best.p, statLine(best.p, statsOf(lg, best.p))));
    }
    const fr = scored.find(x => x.p.year === 'FR');
    if (fr) list.push(entry(lg, 'froy', d.id, fr.p, statLine(fr.p, statsOf(lg, fr.p))));
    // All-American teams
    const used = new Set<number>();
    for (const tier of ['aa1', 'aa2', 'aa3']) {
      for (const [, positions, n] of ALL_TEAM_SLOTS) {
        const picks = scored.filter(x => positions.includes(x.p.pos) && !used.has(x.p.id)).slice(0, n);
        for (const x of picks) { used.add(x.p.id); list.push(entry(lg, tier, d.id, x.p)); }
      }
    }
    // coach of the year: most wins above what the roster suggested
    let best = { id: 0, v: -99 };
    for (const t of lg.teams) {
      if (t.divisionId !== d.id) continue;
      const w = r.get(t.id)?.w ?? 0;
      const v = w - (expected ? expected(t.id) : t.prestige / 12) + (lg.post?.brackets.some(b => b.champion === t.id) ? 3 : 0);
      if (v > best.v) best = { id: t.id, v };
    }
    const hc = lg.coaches.find(c => c.teamId === best.id && c.role === 'HC');
    if (hc) list.push({ k: 'coy', d: d.id, pid: -hc.id, name: `${hc.first} ${hc.last}`, pos: 'HC', teamId: best.id, note: `${r.get(best.id)?.w ?? 0}-${r.get(best.id)?.l ?? 0}` });
  }
  // All-Conference first teams
  for (const c of lg.conferences) {
    const players = c.teamIds.flatMap(id => lg.teams[id - 1].roster.map(pid => lg.players[pid]).filter(Boolean));
    const scored = players.map(p => ({ p, s: honorScore(lg, p) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    for (const [, positions, n] of ALL_TEAM_SLOTS) {
      for (const x of scored.filter(y => positions.includes(y.p.pos)).slice(0, n)) list.push(entry(lg, 'ac', c.divisionId, x.p, undefined, c.id));
    }
  }
  // older seasons keep only national honors
  for (const old of lg.awards) old.list = old.list.filter(e => e.k !== 'ac');
  lg.awards.push({ season: lg.season, list, finalists });
  // honors go on each player's record
  for (const e of list) {
    if (e.pid < 0) continue;
    const p = lg.players[e.pid];
    if (!p) continue;
    const label = e.k === 'ac' ? `All-${lg.conferences[e.c! - 1].abbr} (1st team)` : e.k.startsWith('aa') ? AWARD_NAMES[e.k] : (AWARD_NAMES[e.k] ?? e.k).replace(/ \(.*\)$/, '');
    (p.awards ??= []).push(`${lg.season} ${label}`);
  }
  // headlines about your program
  const me = lg.userTeamId, out: string[] = [];
  const mine = list.filter(e => e.teamId === me && e.k !== 'ac');
  for (const e of mine.filter(x => !x.k.startsWith('aa'))) out.push(`${e.name} won the ${AWARD_NAMES[e.k]}.`);
  const aa = mine.filter(x => x.k.startsWith('aa')).length;
  if (aa) out.push(`${aa} of your players made an All-American team.`);
  const ac = list.filter(e => e.teamId === me && e.k === 'ac').length;
  if (ac) out.push(`${ac} of your players made All-Conference.`);
  const poy = list.find(e => e.k === 'poy' && e.d === lg.teams[me - 1].divisionId);
  if (poy && poy.teamId !== me) out.push(`${poy.name} of ${lg.teams[poy.teamId - 1].school} won the ${AWARD_NAMES.poy}.`);
  lg.news.push(...list.filter(e => e.k === 'poy').map(e => ({ season: lg.season, week: lg.week, text: `${e.name} (${lg.teams[e.teamId - 1].school}) wins the ${lg.divisions[e.d - 1].name} ${AWARD_NAMES.poy}.`, teamIds: [e.teamId] })));
  return out;
}

function recordsLite(lg: League): Map<number, TeamRecord> {
  const out = new Map<number, TeamRecord>(lg.teams.map(t => [t.id, { w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0, streak: 0 }]));
  for (const g of lg.games) {
    if (!g.played) continue;
    const hw = g.home_box!.pts > g.away_box!.pts;
    out.get(hw ? g.home : g.away)!.w++;
    out.get(hw ? g.away : g.home)!.l++;
  }
  return out;
}

/* ---------------- the pro draft ---------------- */

const POS_VALUE: Record<string, number> = { QB: 5, DE: 3, CB: 2, LT: 3, WR: 2, OLB: 1, DT: 1, RB: 0, TE: 0, MLB: 0, FS: 0, SS: 0, LG: -1, RG: -1, C: -1, RT: 1, FB: -6, K: -10, P: -11 };

/** Grade a player for the draft: talent, upside, position and level of competition. */
export function draftValue(lg: League, p: Player, rng: Rng): number {
  const div = lg.teams[p.teamId - 1]?.divisionId ?? 1;
  return p.ovr + (p.potential - p.ovr) * 0.3 + (POS_VALUE[p.pos] ?? 0) - (div - 1) * 7 + rng.normal(0, 2.5);
}

/** Run the draft from this year's departing players. Returns picks of the user's players. */
export function runDraft(lg: League, rng: Rng, pool: Player[]): { mine: string[]; byTeam: Map<number, number> } {
  const graded = pool.map(p => ({ p, v: draftValue(lg, p, rng) })).filter(x => x.v >= 66).sort((a, b) => b.v - a.v);
  const total = Math.min(graded.length, DRAFT.rounds * DRAFT.perRound);
  // pick order: worst pro record first (a random order if the pro season wasn't played)
  let order = PRO_TEAMS.map((_, i) => i).slice(0, DRAFT.perRound);
  for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  order = proDraftOrder(lg) ?? order;
  const picks: import('./types').DraftPick[] = [];
  const mine: string[] = [];
  const byTeam = new Map<number, number>();
  const prestige = new Map<number, number>();
  const avail = [...graded];
  for (let i = 0; i < total && avail.length; i++) {
    const round = Math.floor(i / DRAFT.perRound) + 1, pick = (i % DRAFT.perRound) + 1;
    const pro = order![i % order!.length];
    // your pro team (Coach mode pro career) picks from your board, or by need
    const mineNow = lg.proCareer?.team === pro;
    const x = avail.splice(mineNow ? userPickIndex(lg, avail.map(y => y.p)) : 0, 1)[0];
    if (mineNow) addRookie(lg, x.p, round, pick);
    picks.push([round, pick, `${x.p.first} ${x.p.last}`, x.p.pos, x.p.teamId, x.p.ovr, pro]);
    byTeam.set(x.p.teamId, (byTeam.get(x.p.teamId) ?? 0) + 1);
    prestige.set(x.p.teamId, (prestige.get(x.p.teamId) ?? 0) + (round === 1 ? DRAFT.prestigeFirstRound : DRAFT.prestigePerPick));
    const text = `Round ${round}, pick ${pick} by the ${PRO_TEAMS[pro]}`;
    (x.p.awards ??= []).push(`${lg.season + 1} draft: ${text}`);
    if (x.p.teamId === lg.userTeamId) {
      mine.push(`${x.p.pos} ${x.p.first} ${x.p.last} (${x.p.ovr} OVR): ${text}`);
      const al = lg.alumni.find(a => a.id === x.p.id);
      if (al) al.drafted = text;
    }
  }
  for (const [id, v] of prestige) {
    const t = lg.teams[id - 1];
    const d = DIVISIONS[t.divisionId - 1];
    t.prestige = Math.round(clamp(t.prestige + Math.min(DRAFT.prestigeCap, v), d.prestige[0], d.prestige[1]));
  }
  proDraftBoost(lg, picks.map(p => ({ ovr: p[5], pro: p[6] })));
  lg.drafts.push({ season: lg.season, picks });
  if (lg.drafts.length > 400) lg.drafts.shift();
  return { mine, byTeam };
}
