/**
 * Milestone 7: the history layer. Team seasons, head-to-head, record books, the Hall of Fame
 * and coach achievements. Everything here is small and append-only so a league can run for
 * hundreds of seasons.
 */
import { ACHIEVEMENTS, HOF, RECORD_STATS, RECORDS } from '../data/balance';
import { production, statLine } from './awards';
import { coachXp } from './program';
import { recordRivalry } from './rivalry';
import { SI } from './sim';
import type { Game, League, Player, RecEntry, RecordBook, TeamRecord, TeamSeasonRow } from './types';

export const emptyBook = (): RecordBook => ({ g: {}, s: {}, c: {} });

/** Make sure a league has every history field (new leagues and old saves). */
export function initHistory(lg: League) {
  lg.teamSeasons ??= {};
  lg.h2h ??= {};
  lg.records ??= { league: emptyBook(), teams: {} };
  lg.legends ??= [];
  lg.coachNames ??= {};
  lg.achievements ??= [];
}

const fullName = (p: { first: string; last: string }) => `${p.first} ${p.last}`;
const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Insert into a best-first list, keeping at most `keep` entries. Returns true when it made the list. */
function insert(list: RecEntry[], e: RecEntry, keep: number): boolean {
  if (list.length >= keep && e[0] <= list[list.length - 1][0]) return false;
  let i = list.length;
  while (i > 0 && list[i - 1][0] < e[0]) i--;
  list.splice(i, 0, e);
  if (list.length > keep) list.length = keep;
  return true;
}

function teamBook(lg: League, teamId: number): RecordBook {
  return lg.records.teams[teamId] ??= emptyBook();
}

function offer(lg: League, kind: 'g' | 's' | 'c', key: string, teamId: number, mk: () => RecEntry, value: number) {
  const tb = teamBook(lg, teamId);
  const tl = tb[kind][key] ??= [];
  const ll = lg.records.league[kind][key] ??= [];
  const beatsTeam = tl.length < RECORDS.teamKeep || value > tl[tl.length - 1][0];
  const beatsLeague = ll.length < RECORDS.leagueKeep || value > ll[ll.length - 1][0];
  if (!beatsTeam && !beatsLeague) return;
  const e = mk();
  if (beatsTeam) insert(tl, e, RECORDS.teamKeep);
  if (beatsLeague) insert(ll, [...e] as RecEntry, RECORDS.leagueKeep);
}

/* ---------------- after every game ---------------- */

export function recordGame(lg: League, g: Game, lines: Iterable<[number, number[]]>) {
  if (!g.home_box || !g.away_box) return;
  initHistory(lg);
  const hp = g.home_box.pts, ap = g.away_box.pts;
  const key = pairKey(g.home, g.away);
  const h = lg.h2h[key] ??= [0, 0, 0, 0, 0];
  const lowIsHome = g.home < g.away;
  const lowPts = lowIsHome ? hp : ap, highPts = lowIsHome ? ap : hp;
  if (lowPts > highPts) h[0]++; else if (highPts > lowPts) h[1]++;
  h[2] = g.season; h[3] = lowPts; h[4] = highPts;

  for (const [pid, line] of lines) {
    const p = lg.players[pid];
    if (!p || !line[SI.gp]) continue;
    const opp = p.teamId === g.home ? g.away : g.home;
    for (const k of RECORD_STATS) {
      const v = line[SI[k]];
      if (v > 0) offer(lg, 'g', k, p.teamId, () => [v, pid, fullName(p), p.teamId, g.season, opp, g.week], v);
    }
  }

  recordRivalry(lg, g);
  // beat a rival
  if (g.rivalry && (g.home === lg.userTeamId || g.away === lg.userTeamId)) {
    const won = (g.home === lg.userTeamId) === (hp > ap);
    if (won) unlock(lg, 'rival');
  }
}

/* ---------------- at the end of the season ---------------- */

export function archiveSeason(lg: League, recs: Map<number, TeamRecord>, rank: (teamId: number) => number | null, confChamps: Set<number>, post: (teamId: number) => string | undefined) {
  initHistory(lg);
  const hcByTeam = new Map<number, number>();
  for (const c of lg.coaches) {
    if (c.teamId != null && c.role === 'HC') hcByTeam.set(c.teamId, c.id);
  }
  for (const t of lg.teams) {
    const r = recs.get(t.id);
    if (!r) continue;
    const hc = hcByTeam.get(t.id) ?? 0;
    if (hc) {
      const c = lg.coaches.find(x => x.id === hc)!;
      lg.coachNames[hc] = fullName(c);
    }
    const row: TeamSeasonRow = [lg.season, r.w, r.l, r.cw, r.cl, r.pf, r.pa, rank(t.id) ?? 0, confChamps.has(t.id) ? 1 : 0, hc, post(t.id) ?? ''];
    (lg.teamSeasons[t.id] ??= []).push(row);
  }
}

/** Season record book entries, from this season's stats (run before the stats are cleared). */
export function seasonRecords(lg: League) {
  initHistory(lg);
  for (const [pidS, s] of Object.entries(lg.seasonStats)) {
    const pid = Number(pidS);
    const p = lg.players[pid];
    if (!p || !s[SI.gp]) continue;
    for (const k of RECORD_STATS) {
      const v = s[SI[k]];
      if (v > 0) offer(lg, 's', k, p.teamId, () => [v, pid, fullName(p), p.teamId, lg.season, 0, 0], v);
    }
  }
}

/** Score a finished career for the Hall of Fame. */
export function hofScore(p: Player): number {
  let score = 0;
  for (const a of p.awards ?? []) {
    if (a.includes('Player of the Year')) score += HOF.poy;
    else if (a.includes('All-American (1st')) score += HOF.aa1;
    else if (a.includes('All-American (2nd')) score += HOF.aa2;
    else if (a.includes('All-American (3rd')) score += HOF.aa3;
    else if (a.includes('Award (best')) score += HOF.posAward;
    else if (a.includes('Freshman of the Year')) score += HOF.froy;
    else if (a.includes('All-Conference')) score += HOF.ac;
    else if (a.includes('draft: Round 1,')) score += HOF.firstRound;
    else if (a.includes('draft: Round')) score += HOF.otherRound;
  }
  const prod = p.career.reduce((a, c) => a + Math.max(0, production(p, c.stats)), 0);
  return Math.round(score + prod / HOF.perProduction);
}

/** Careers that just ended: career record books and the Hall of Fame. Returns names of new Hall of Famers from the user's program. */
export function endCareers(lg: League, leaving: Player[]): string[] {
  initHistory(lg);
  const mine: string[] = [];
  for (const p of leaving) {
    if (!p.career.length) continue;
    const total = p.career[0].stats.map((_, i) => p.career.reduce((a, c) => a + (i === SI.fglng ? 0 : c.stats[i] ?? 0), 0));
    const byTeam = new Map<number, number[]>();
    for (const c of p.career) {
      const t = byTeam.get(c.teamId) ?? c.stats.map(() => 0);
      c.stats.forEach((v, i) => { t[i] += v; });
      byTeam.set(c.teamId, t);
    }
    const lastSeason = p.career[p.career.length - 1].season;
    for (const k of RECORD_STATS) {
      const v = total[SI[k]];
      // league career board: the team he finished with
      if (v > 0) {
        const ll = lg.records.league.c[k] ??= [];
        if (ll.length < RECORDS.leagueKeep || v > ll[ll.length - 1][0]) insert(ll, [v, p.id, fullName(p), p.teamId, lastSeason, 0, 0], RECORDS.leagueKeep);
      }
      for (const [teamId, s] of byTeam) {
        const tv = s[SI[k]];
        if (tv <= 0) continue;
        const tl = teamBook(lg, teamId).c[k] ??= [];
        if (tl.length < RECORDS.teamKeep || tv > tl[tl.length - 1][0]) insert(tl, [tv, p.id, fullName(p), teamId, lastSeason, 0, 0], RECORDS.teamKeep);
      }
    }
    const score = hofScore(p);
    if (score >= HOF.min) {
      // credit the school he played the most seasons for
      const counts = new Map<number, number>();
      for (const c of p.career) counts.set(c.teamId, (counts.get(c.teamId) ?? 0) + 1);
      const teamId = [...counts].sort((a, b) => b[1] - a[1])[0][0];
      const drafted = p.awards?.find(a => a.includes('draft:'))?.replace(/^\d+ draft: /, '');
      lg.legends.push({
        id: p.id, name: fullName(p), pos: p.pos, teamId, first: p.career[0].season, last: lastSeason,
        awards: (p.awards ?? []).filter(a => !a.includes('draft:') && !a.includes('All-Conference')),
        ...(drafted ? { drafted } : {}), score, line: statLine(p, total), inducted: lg.season,
      });
      if (lg.history.some(h => h.user.teamId === teamId && h.season >= p.career[0].season && h.season <= lastSeason)) mine.push(`${fullName(p)} (${p.pos})`);
    }
  }
  if (lg.legends.length > HOF.keep) {
    lg.legends.sort((a, b) => b.score - a.score);
    lg.legends.length = HOF.keep;
  }
  if (mine.length) unlock(lg, 'hof');
  return mine;
}

/* ---------------- achievements ---------------- */

/** Unlock one achievement (once). Returns its name when it is new. */
export function unlock(lg: League, id: string): string | null {
  initHistory(lg);
  if (lg.achievements.some(a => a.id === id)) return null;
  const def = ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return null;
  lg.achievements.push({ id, season: lg.season });
  try { coachXp(lg, def.xp); } catch { /* no user coach (tests) */ }
  lg.news.push({ season: lg.season, week: lg.week, text: `Achievement unlocked: ${def.name}. ${def.desc}.`, teamIds: [lg.userTeamId] });
  return def.name;
}

const wl = (rec: string) => { const [w, l] = rec.split('-').map(Number); return { w: w || 0, l: l || 0 }; };

/** Check every achievement against the league's records. Returns headlines for new ones. */
export function checkAchievements(lg: League): string[] {
  initHistory(lg);
  const H = lg.history;
  const got: string[] = [];
  const test = (id: string, ok: boolean) => { if (ok) { const n = unlock(lg, id); if (n) got.push(`Achievement unlocked: ${n}!`); } };
  const seasons = H.map(h => ({ ...wl(h.user.record), ...h.user, season: h.season }));
  const wins = seasons.reduce((a, s) => a + s.w, 0);
  const natl = seasons.filter(s => s.post === 'National champions').length;
  const teamIn = (season: number) => H.find(h => h.season === season)?.user.teamId;
  test('first', H.length >= 1);
  test('winning', seasons.some(s => s.w > s.l));
  test('ten', seasons.some(s => s.w >= 10));
  test('unbeaten', seasons.some(s => s.l === 0 && s.w > 0));
  test('conf', seasons.some(s => s.confChamp));
  test('bowl', seasons.some(s => s.post?.startsWith('Won the')));
  test('playoff', seasons.some(s => s.post === 'National champions' || !!s.post?.includes('playoff')));
  test('natl', natl >= 1);
  test('dynasty', natl >= 3);
  test('top10', seasons.some(s => s.finalRank != null && s.finalRank <= 10));
  test('no1', seasons.some(s => s.finalRank === 1));
  test('w50', wins >= 50); test('w100', wins >= 100); test('w250', wins >= 250);
  test('s10', H.length >= 10); test('s25', H.length >= 25); test('s100', H.length >= 100);
  test('class', seasons.some(s => s.classRank != null && s.classRank <= 10));
  test('poy', lg.awards.some(a => a.list.some(e => e.k === 'poy' && e.teamId === teamIn(a.season))));
  test('aa', lg.awards.some(a => a.list.some(e => e.k === 'aa1' && e.teamId === teamIn(a.season))));
  test('r1', lg.drafts.some(d => d.picks.some(pk => pk[0] === 1 && (pk[4] === teamIn(d.season) || pk[4] === teamIn(d.season - 1)))));
  const divs = H.map(h => lg.teams[h.user.teamId - 1]?.divisionId ?? 1);
  test('climb', divs.some((d, i) => d === 1 && divs.slice(0, i).some(x => x > 1)));
  return got;
}

/* ---------------- read helpers for the screens ---------------- */

export interface AllTime { seasons: number; w: number; l: number; conf: number; natl: number; bowlW: number; bowlL: number; playoffs: number; top10: number; best?: TeamSeasonRow }

export function allTime(lg: League, teamId: number): AllTime {
  const rows = lg.teamSeasons?.[teamId] ?? [];
  const out: AllTime = { seasons: rows.length, w: 0, l: 0, conf: 0, natl: 0, bowlW: 0, bowlL: 0, playoffs: 0, top10: 0 };
  for (const r of rows) {
    out.w += r[1]; out.l += r[2]; out.conf += r[8];
    if (r[10] === 'National champions') out.natl++;
    if (r[10].startsWith('Won the')) out.bowlW++;
    if (r[10].startsWith('Lost the')) out.bowlL++;
    if (r[10] === 'National champions' || r[10].includes('playoff')) out.playoffs++;
    if (r[7] && r[7] <= 10) out.top10++;
    if (!out.best || r[1] - r[2] > out.best[1] - out.best[2]) out.best = r;
  }
  return out;
}

/** Head-to-head from team a's point of view. */
export function headToHead(lg: League, a: number, b: number): { w: number; l: number; last: number; lastScore: string } | null {
  const h = lg.h2h?.[pairKey(a, b)];
  if (!h) return null;
  const aLow = a < b;
  const [aw, bw] = aLow ? [h[0], h[1]] : [h[1], h[0]];
  const [ap, bp] = aLow ? [h[3], h[4]] : [h[4], h[3]];
  return { w: aw, l: bw, last: h[2], lastScore: `${ap}-${bp}` };
}

/** Every opponent a team has played, most games first. */
export function opponents(lg: League, teamId: number) {
  const out: { teamId: number; w: number; l: number; last: number; lastScore: string }[] = [];
  for (const k of Object.keys(lg.h2h ?? {})) {
    const [a, b] = k.split('-').map(Number);
    if (a !== teamId && b !== teamId) continue;
    const other = a === teamId ? b : a;
    out.push({ teamId: other, ...headToHead(lg, teamId, other)! });
  }
  return out.sort((x, y) => y.w + y.l - (x.w + x.l));
}

export interface CoachStop { teamId: number; from: number; to: number; w: number; l: number; conf: number; natl: number }
export interface CoachCareer { id: number; name: string; w: number; l: number; conf: number; natl: number; seasons: number; stops: CoachStop[]; active: boolean }

/** Build every head coach's career from the team season archive. */
export function coachCareers(lg: League): Map<number, CoachCareer> {
  const rows: { teamId: number; r: TeamSeasonRow }[] = [];
  for (const [tid, list] of Object.entries(lg.teamSeasons ?? {})) for (const r of list) if (r[9]) rows.push({ teamId: Number(tid), r });
  rows.sort((a, b) => a.r[0] - b.r[0]);
  const out = new Map<number, CoachCareer>();
  const active = new Set(lg.coaches.filter(c => c.teamId != null && c.role === 'HC').map(c => c.id));
  for (const { teamId, r } of rows) {
    const id = r[9];
    let c = out.get(id);
    if (!c) out.set(id, c = { id, name: lg.coachNames?.[id] ?? 'Unknown', w: 0, l: 0, conf: 0, natl: 0, seasons: 0, stops: [], active: active.has(id) });
    const natl = r[10] === 'National champions' ? 1 : 0;
    c.w += r[1]; c.l += r[2]; c.conf += r[8]; c.natl += natl; c.seasons++;
    const last = c.stops[c.stops.length - 1];
    if (last && last.teamId === teamId && last.to === r[0] - 1) { last.to = r[0]; last.w += r[1]; last.l += r[2]; last.conf += r[8]; last.natl += natl; }
    else c.stops.push({ teamId, from: r[0], to: r[0], w: r[1], l: r[2], conf: r[8], natl });
  }
  return out;
}
