// The season loop: start a season, play one week at a time, crown conference
// champions, then roll the league over into the next season.

import {
  DEV_GAIN, DIVISIONS, POLL, POSITION_STRENGTHS, POSITIONS, PRESTIGE, PRESTIGE_RATING_EFFECT, RATING_KEYS, ROSTER_TEMPLATE, SEASON,
} from '../data/balance';
import { assignNumbers, calcOvr, genPlayer, KEY_INDEX } from './player';
import { clamp, makeRng, type Rng } from './rng';
import { buildSchedule } from './schedule';
import { playByPlayGame } from './pbp';
import { emptyLine, SI, simGame, type SimResult } from './sim';
import { rosterOf, teamRatings } from './team';
import type { ClassYear, Game, League, Player, PlayLog, TeamRecord } from './types';

/* ---------------- records and standings ---------------- */

export const emptyRecord = (): TeamRecord => ({ w: 0, l: 0, cw: 0, cl: 0, pf: 0, pa: 0, streak: 0 });

export function records(lg: League): Map<number, TeamRecord> {
  const out = new Map<number, TeamRecord>(lg.teams.map(t => [t.id, emptyRecord()]));
  for (const g of [...lg.games].sort((a, b) => a.week - b.week)) {
    if (!g.played || !g.home_box || !g.away_box) continue;
    const h = out.get(g.home)!, a = out.get(g.away)!;
    const hw = g.home_box.pts > g.away_box.pts;
    h.pf += g.home_box.pts; h.pa += g.away_box.pts; a.pf += g.away_box.pts; a.pa += g.home_box.pts;
    const win = (r: TeamRecord) => { r.w++; r.streak = r.streak > 0 ? r.streak + 1 : 1; };
    const loss = (r: TeamRecord) => { r.l++; r.streak = r.streak < 0 ? r.streak - 1 : -1; };
    if (hw) { win(h); loss(a); } else { win(a); loss(h); }
    if (g.conf && g.kind === 'regular') { if (hw) { h.cw++; a.cl++; } else { a.cw++; h.cl++; } }
  }
  return out;
}

export const recText = (r: TeamRecord) => `${r.w}-${r.l}`;
const pct = (w: number, l: number) => (w + l ? w / (w + l) : 0.5);

/** Conference standings: conference record, then overall record, then point difference. */
export function confStandings(lg: League, confId: number, recs = records(lg)) {
  return lg.conferences[confId - 1].teamIds
    .map(id => ({ team: lg.teams[id - 1], rec: recs.get(id)! }))
    .sort((a, b) => pct(b.rec.cw, b.rec.cl) - pct(a.rec.cw, a.rec.cl) || pct(b.rec.w, b.rec.l) - pct(a.rec.w, a.rec.l)
      || (b.rec.pf - b.rec.pa) - (a.rec.pf - a.rec.pa) || b.team.prestige - a.team.prestige);
}

/* ---------------- polls ---------------- */

export function computePoll(lg: League, divisionId: number, weeksPlayed: number, recs = records(lg)): number[] {
  const teams = lg.teams.filter(t => t.divisionId === divisionId);
  const pre = Math.max(0, POLL.preseasonWeight - weeksPlayed * POLL.fadePerWeek);
  const margins = new Map<number, number[]>();
  const opps = new Map<number, number[]>();
  for (const g of lg.games) {
    if (!g.played || g.divisionId !== divisionId || !g.home_box || !g.away_box) continue;
    const d = clamp(g.home_box.pts - g.away_box.pts, -POLL.marginCap, POLL.marginCap);
    (margins.get(g.home) ?? margins.set(g.home, []).get(g.home)!).push(d);
    (margins.get(g.away) ?? margins.set(g.away, []).get(g.away)!).push(-d);
    (opps.get(g.home) ?? opps.set(g.home, []).get(g.home)!).push(g.away);
    (opps.get(g.away) ?? opps.set(g.away, []).get(g.away)!).push(g.home);
  }
  const score = teams.map(t => {
    const r = recs.get(t.id)!;
    const m = margins.get(t.id) ?? [];
    const o = opps.get(t.id) ?? [];
    const sos = o.length ? o.reduce((s, id) => { const x = recs.get(id)!; return s + pct(x.w, x.l); }, 0) / o.length : 0.5;
    const opinion = t.prestige * 0.35 + teamRatings(lg, t).ovr * 0.65;
    const results = r.w + r.l ? pct(r.w, r.l) * 60 + (m.reduce((a, b) => a + b, 0) / Math.max(1, m.length)) * 0.6 + sos * 25 - r.l * 4 : 0;
    return { id: t.id, s: results + opinion * pre * 1.2 };
  });
  return score.sort((a, b) => b.s - a.s).slice(0, SEASON.pollSize).map(x => x.id);
}

export function rankOf(lg: League, teamId: number, week = lg.polls.length - 1): number | null {
  const t = lg.teams[teamId - 1];
  const poll = lg.polls[week]?.[t.divisionId - 1];
  const i = poll ? poll.indexOf(teamId) : -1;
  return i >= 0 ? i + 1 : null;
}

/* ---------------- season start ---------------- */

export function startSeason(lg: League): void {
  const rng = makeRng(lg.rngState);
  lg.seasonStats = {};
  buildSchedule(lg, rng);
  lg.week = 1;
  lg.phase = 'preseason';
  lg.polls = [lg.divisions.map(d => computePoll(lg, d.id, 0))];
  lg.rngState = rng.state();
  lg.news.push({ season: lg.season, week: 0, text: `The ${lg.season} season is about to begin.`, teamIds: [] });
  trimNews(lg);
}

function trimNews(lg: League) { if (lg.news.length > 200) lg.news.splice(0, lg.news.length - 200); }

/* ---------------- playing a week ---------------- */

function applyResult(lg: League, g: Game, rng: Rng) {
  const userGame = g.home === lg.userTeamId || g.away === lg.userTeamId;
  // the user's games are always played snap by snap so they have a play log and replays
  if (userGame) recordResult(lg, g, playByPlayGame(lg, g, rng.int(1, 2 ** 31 - 1)));
  else recordResult(lg, g, simGame(lg, g, rng));
}

/** Write a finished game into the league: box scores, season stats and (for the user's games) player lines and the play log. */
export function recordResult(lg: League, g: Game, r: SimResult & { log?: PlayLog[] }) {
  g.played = true;
  g.home_box = r.home; g.away_box = r.away;
  if (r.ot) g.ot = r.ot;
  const userGame = g.home === lg.userTeamId || g.away === lg.userTeamId;
  if (userGame) { g.lines = []; if (r.log) g.log = r.log; }
  for (const [pid, line] of r.lines) {
    const p = lg.players[pid];
    if (!p) continue;
    const tot = lg.seasonStats[pid] ?? (lg.seasonStats[pid] = emptyLine());
    for (let i = 0; i < line.length; i++) tot[i] = i === SI.fglng ? Math.max(tot[i], line[i]) : tot[i] + line[i];
    if (userGame) g.lines!.push({ id: pid, teamId: p.teamId, stats: line });
  }
}

/** The user's game this week, if it hasn't been played yet. */
export function pendingUserGame(lg: League): Game | undefined {
  if (lg.phase === 'offseason') return undefined;
  return lg.games.find(g => g.week === lg.week && !g.played && (g.home === lg.userTeamId || g.away === lg.userTeamId));
}

export interface WeekReport { week: number; userGame?: Game; headlines: string[] }

/** Play every game of the current week (or advance into the next season when the season is over). */
export function advanceWeek(lg: League): WeekReport {
  if (lg.phase === 'offseason') {
    newSeason(lg);
    return { week: 0, headlines: [`Welcome to the ${lg.season} season.`] };
  }
  const rng = makeRng(lg.rngState);
  const week = lg.week;
  // the user's game may already have been played on the live game screen
  const games = lg.games.filter(g => g.week === week);
  const before = lg.polls[lg.polls.length - 1];
  for (const g of games) if (!g.played) applyResult(lg, g, rng);

  const recs = records(lg);
  lg.polls.push(lg.divisions.map(d => computePoll(lg, d.id, week, recs)));
  const headlines: string[] = [];
  const name = (id: number) => lg.teams[id - 1].school;
  const rk = (id: number) => { const t = lg.teams[id - 1]; const i = before?.[t.divisionId - 1]?.indexOf(id) ?? -1; return i >= 0 ? i + 1 : null; };

  // upsets: an unranked team beats a top-10 team (news for every division, headlines for the user's)
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  let upsets = 0;
  for (const g of games) {
    const hw = g.home_box!.pts > g.away_box!.pts;
    const [w, l] = hw ? [g.home, g.away] : [g.away, g.home];
    const rl = rk(l), rw = rk(w);
    const score = `${Math.max(g.home_box!.pts, g.away_box!.pts)}-${Math.min(g.home_box!.pts, g.away_box!.pts)}`;
    if (rl && rl <= 10 && !rw) {
      const text = `Upset: ${name(w)} stuns No. ${rl} ${name(l)}, ${score}${g.ot ? ' in OT' : ''}.`;
      if (g.divisionId === myDiv && upsets++ < 4) headlines.push(text);
      lg.news.push({ season: lg.season, week, text, teamIds: [w, l] });
    }
    if (g.kind === 'confChamp') {
      const conf = lg.conferences[lg.teams[w - 1].conferenceId - 1];
      const text = `${name(w)} wins the ${conf.name} championship, ${score} over ${name(l)}.`;
      if (g.divisionId === myDiv) headlines.push(text);
      lg.news.push({ season: lg.season, week, text, teamIds: [w, l] });
    }
  }
  const userGame = games.find(g => g.home === lg.userTeamId || g.away === lg.userTeamId);
  if (userGame) {
    const me = lg.userTeamId, home = userGame.home === me;
    const my = home ? userGame.home_box!.pts : userGame.away_box!.pts, their = home ? userGame.away_box!.pts : userGame.home_box!.pts;
    const opp = home ? userGame.away : userGame.home;
    const text = `${my > their ? 'Win' : 'Loss'}: ${name(me)} ${my}, ${name(opp)} ${their}${userGame.ot ? ` (${userGame.ot}OT)` : ''}.`;
    lg.news.push({ season: lg.season, week, text, teamIds: [me, opp] });
  }

  if (week < SEASON.regularWeeks) {
    lg.week = week + 1;
    lg.phase = 'regular';
  } else if (week === SEASON.regularWeeks) {
    scheduleChampionships(lg, recs);
    lg.week = SEASON.champWeek;
    lg.phase = 'postseason';
    headlines.push('The regular season is over. Conference championship games are set.');
  } else {
    endSeason(lg, records(lg));
    lg.week = SEASON.champWeek + 1;
    lg.phase = 'offseason';
    headlines.push(`The ${lg.season} season is complete.`);
  }
  lg.rngState = rng.state();
  trimNews(lg);
  return { week, userGame, headlines };
}

function scheduleChampionships(lg: League, recs: Map<number, TeamRecord>) {
  for (const c of lg.conferences) {
    const [a, b] = confStandings(lg, c.id, recs);
    if (!a || !b) continue;
    lg.games.push({
      id: lg.nextIds.game++, season: lg.season, week: SEASON.champWeek, divisionId: c.divisionId, kind: 'confChamp',
      home: a.team.id, away: b.team.id, neutral: true, conf: true, rivalry: false, played: false,
    });
  }
}

/* ---------------- season end and rollover ---------------- */

function endSeason(lg: League, recs: Map<number, TeamRecord>) {
  const finalPoll = lg.polls[lg.polls.length - 1];
  const confChamps = lg.games.filter(g => g.kind === 'confChamp' && g.played).map(g => {
    const w = g.home_box!.pts > g.away_box!.pts ? g.home : g.away;
    return { conferenceId: lg.teams[w - 1].conferenceId, teamId: w };
  });
  const me = recs.get(lg.userTeamId)!;
  lg.history.push({
    season: lg.season,
    divisionNo1: lg.divisions.map(d => ({ divisionId: d.id, teamId: finalPoll[d.id - 1][0], record: recText(recs.get(finalPoll[d.id - 1][0])!) })),
    confChamps,
    user: {
      teamId: lg.userTeamId, record: recText(me), confRecord: `${me.cw}-${me.cl}`,
      finalRank: rankOf(lg, lg.userTeamId), confChamp: confChamps.some(c => c.teamId === lg.userTeamId),
    },
  });
  // prestige moves with results and drifts slowly toward the division's middle
  for (const t of lg.teams) {
    const r = recs.get(t.id)!;
    const d = DIVISIONS[t.divisionId - 1];
    const mid = (d.prestige[0] + d.prestige[1]) / 2;
    let delta = (r.w - r.l) / 2 * PRESTIGE.perWinAbove500 + (mid - t.prestige) * PRESTIGE.drift;
    if (confChamps.some(c => c.teamId === t.id)) delta += PRESTIGE.confTitle;
    if (finalPoll[t.divisionId - 1][0] === t.id) delta += PRESTIGE.no1;
    t.prestige = Math.round(clamp(t.prestige + delta, d.prestige[0], d.prestige[1]));
  }
}

const NEXT_YEAR: Record<ClassYear, ClassYear | null> = { FR: 'SO', SO: 'JR', JR: 'SR', SR: null };

/** Offseason growth: key ratings rise by development speed, capped by potential. */
export function developPlayer(rng: Rng, p: Player) {
  const gain = DEV_GAIN[p.dev] * (0.7 + p.ratings[KEY_INDEX.wrk] / 200);
  const keys = new Set(POSITION_STRENGTHS[p.pos]);
  RATING_KEYS.forEach((k, i) => {
    const g = keys.has(k) ? gain * (0.5 + rng.next()) : k === 'iq' || k === 'awr' || k === 'cmp' ? 1.5 * rng.next() + 0.5 : rng.next() < 0.3 ? 1 : 0;
    p.ratings[i] = clamp(Math.round(p.ratings[i] + g), 1, 99);
  });
  // never grow past potential: trim the key ratings back if needed
  for (let guard = 0; guard < 10 && calcOvr(p.pos, p.ratings) > p.potential; guard++) {
    for (const k of keys) p.ratings[KEY_INDEX[k]] = Math.max(1, p.ratings[KEY_INDEX[k]] - 1);
  }
  p.ovr = calcOvr(p.pos, p.ratings);
  p.level += 1;
}

export function newSeason(lg: League): void {
  const rng = makeRng(lg.rngState);
  const season = lg.season;
  // 1. archive this season's stats into each player's career
  for (const p of Object.values(lg.players)) {
    const s = lg.seasonStats[p.id];
    if (s && s[SI.gp] > 0) p.career.push({ season, teamId: p.teamId, year: p.year, ovr: p.ovr, stats: s });
  }
  // 2. seniors graduate (the user's program keeps them in its alumni book), everyone else grows a year
  for (const t of lg.teams) {
    const keep: number[] = [];
    for (const id of t.roster) {
      const p = lg.players[id];
      const next = NEXT_YEAR[p.year];
      if (!next) {
        if (t.id === lg.userTeamId) lg.alumni.push({ id: p.id, first: p.first, last: p.last, pos: p.pos, teamId: t.id, lastSeason: season, ovr: p.ovr, career: p.career });
        delete lg.players[id];
        continue;
      }
      p.year = next;
      developPlayer(rng, p);
      keep.push(id);
    }
    t.roster = keep;
  }
  // 3. freshmen fill each position back to the roster template (recruiting replaces this in milestone 4)
  for (const t of lg.teams) {
    const d = DIVISIONS[t.divisionId - 1];
    const mean = d.ratingMean + (t.prestige - 50) * PRESTIGE_RATING_EFFECT - 2;
    const have = new Map<string, number>();
    for (const id of t.roster) have.set(lg.players[id].pos, (have.get(lg.players[id].pos) ?? 0) + 1);
    const added: Player[] = [];
    for (const pos of POSITIONS) {
      const want = Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale));
      for (let n = have.get(pos) ?? 0; n < want; n++) {
        const p = genPlayer(rng, { id: lg.nextIds.player++, teamId: t.id, pos, mean, year: 'FR' });
        lg.players[p.id] = p;
        added.push(p);
        t.roster.push(p.id);
      }
    }
    // new players need numbers that nobody on the team is wearing
    const taken = new Set(t.roster.map(id => lg.players[id]).filter(p => !added.includes(p)).map(p => p.num));
    assignNumbers(rng, added, taken);
  }
  // 4. coaches age
  for (const c of lg.coaches) c.age += 1;
  lg.season = season + 1;
  lg.rngState = rng.state();
  startSeason(lg);
}

/** Sum of a team's roster OVR, handy for tests and quick checks. */
export const rosterSize = (lg: League, teamId: number) => rosterOf(lg, lg.teams[teamId - 1]).length;
