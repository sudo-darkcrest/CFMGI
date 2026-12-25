// The season loop: start a season, play one week at a time, crown conference
// champions, then roll the league over into the next season.

import { acceptTalks } from './contract';
import {
  DEVELOP, DIVISIONS, POLL, POSITIONS, PRESTIGE, PRESTIGE_RATING_EFFECT, RECRUIT, ROSTER_TEMPLATE, SEASON,
} from '../data/balance';
import { assignNumbers, genPlayer } from './player';
import { clamp, makeRng, type Rng } from './rng';
import { buildSchedule } from './schedule';
import { playByPlayGame } from './pbp';
import { emptyLine, SI, simGame, type SimResult } from './sim';
import { gameXp, practiceWeek, trainingCamp } from './develop';
import { runMoves } from './divisionMove';
import { healAll, healWeek, injuryWeek } from './injuries';
import { checkRetirement, chooseSuccessor } from './retirement';
import { resolvePending, storySeasonStart, storyWeek } from './story';
import { proCoachMoves, proNewSeason, proPlayoffs, proSeasonOver, proWeek } from './pro';
import { chooseProSuccessor, ownerReview, returnToCollege, rosterOffseason, rosterSeasonStart } from './proCareer';
import { PRO } from '../data/balance';
import { classRank, classScores, earlySigning, generateClass, recruitWeek, signingDay } from './recruiting';
import { rosterOf, teamRatings } from './team';
import { academicPrestige, campMult, clearEffectCache, staffWeek } from './staff';
import { acceptJob, autoBuild, autoFillStaff, coachingCarousel, coachXp, progressBuild, resolveStaffOffers, seasonReview, seasonStartProgram, weeklyFinance } from './program';
import { COACH, FACILITY_INFO, POSTSEASON } from '../data/balance';
import { advancePlayoffs, startPostseason } from './postseason';
import { runDraft, seasonAwards } from './awards';
import { checkAbilities } from './abilities';
import { closePortal, openPortal, resetNil } from './portal';
import { academyAuto, academyCamp, academyOverflow, academyPractice, academySeasonEnd } from './academy';
import { archiveSeason, checkAchievements, endCareers, recordGame, seasonRecords } from './history';
import { ensureRivalries, trophyGame } from './rivalry';
import { planReview } from './gamePlan';
import type { ClassYear, Game, GamePlan, League, Player, PlayLog, Position, TeamRecord } from './types';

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

export function computePoll(lg: League, divisionId: number, weeksPlayed: number, recs = records(lg), size: number = SEASON.pollSize): number[] {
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
  return score.sort((a, b) => b.s - a.s).slice(0, size).map(x => x.id);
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
  healAll(lg);
  storySeasonStart(lg);
  runMoves(lg, rng);
  ensureRivalries(lg);
  buildSchedule(lg, rng);
  proNewSeason(lg, proRng(lg, 0));
  lg.week = 1;
  lg.phase = 'preseason';
  lg.polls = [lg.divisions.map(d => computePoll(lg, d.id, 0))];
  lg.offStep = 0;
  lg.post = null;
  lg.portal.met = {};
  if (lg.nil) resetNil(lg);
  generateClass(lg, rng);
  if (lg.job && lg.finance) seasonStartProgram(lg, rng);
  lg.rngState = rng.state();
  lg.news.push({ season: lg.season, week: 0, text: `The ${lg.season} season is about to begin.`, teamIds: [] });
  trimNews(lg);
}

/** the pro league draws from its own random stream so it never changes college results */
const proRng = (lg: League, step: number) => makeRng((Math.imul(lg.seed ^ 0x2545f491, 31) + lg.season * 1009 + step * 7919) >>> 0);

function trimNews(lg: League) { if (lg.news.length > 200) lg.news.splice(0, lg.news.length - 200); }

/* ---------------- playing a week ---------------- */

function applyResult(lg: League, g: Game, rng: Rng) {
  const userGame = g.home === lg.userTeamId || g.away === lg.userTeamId;
  // the user's games are always played snap by snap so they have a play log and replays
  if (userGame) recordResult(lg, g, playByPlayGame(lg, g, rng.int(1, 2 ** 31 - 1)));
  else recordResult(lg, g, simGame(lg, g, rng));
}

/** Write a finished game into the league: box scores, season stats and (for the user's games) player lines and the play log. */
export function recordResult(lg: League, g: Game, r: SimResult & { log?: PlayLog[]; plans?: Record<number, GamePlan> }) {
  g.played = true;
  g.home_box = r.home; g.away_box = r.away;
  if (r.ot) g.ot = r.ot;
  const userGame = g.home === lg.userTeamId || g.away === lg.userTeamId;
  if (userGame) { g.lines = []; if (r.log) g.log = r.log; if (r.plans?.[lg.userTeamId]) g.plan = r.plans[lg.userTeamId]; }
  for (const [pid, line] of r.lines) {
    const p = lg.players[pid];
    if (!p) continue;
    const tot = lg.seasonStats[pid] ?? (lg.seasonStats[pid] = emptyLine());
    for (let i = 0; i < line.length; i++) tot[i] = i === SI.fglng ? Math.max(tot[i], line[i]) : tot[i] + line[i];
    if (userGame) g.lines!.push({ id: pid, teamId: p.teamId, stats: line });
    if (line[SI.gp]) gameXp(lg, p, line);
  }
  recordGame(lg, g, r.lines);
}

/** The user's game this week, if it hasn't been played yet. */
export function pendingUserGame(lg: League): Game | undefined {
  if (lg.phase === 'offseason') return undefined;
  return lg.games.find(g => g.week === lg.week && !g.played && (g.home === lg.userTeamId || g.away === lg.userTeamId));
}

export interface WeekReport { week: number; userGame?: Game; headlines: string[]; title?: string; sections?: { title: string; lines: string[] }[] }

/** Play every game of the current week (or advance into the next season when the season is over). */
export function advanceWeek(lg: League): WeekReport {
  if (!lg.proCareer) return advanceCollegeWeek(lg);
  lg.proCareer.log = [];
  const r = advanceCollegeWeek(lg);
  const pc = lg.proCareer as League['proCareer'];
  // back in college (fired and took a school): the normal report says so
  if (!pc) return r;
  return proReport(lg, r);
}

/** While your coach is in the pros, the report is about his team (the college world goes on behind it). */
export function proReport(lg: League, r: WeekReport): WeekReport {
  const pc = lg.proCareer!;
  const headlines = pc.log.filter(x => !x.section).map(x => x.text);
  const groups = new Map<string, string[]>();
  for (const x of pc.log) if (x.section) { const g = groups.get(x.section) ?? []; g.push(x.text); groups.set(x.section, g); }
  pc.log = [];
  if (!headlines.length) {
    headlines.push(proSeasonOver(lg) ? 'The pro season is over. The draft comes after the college season (the Departures step).' : lg.phase === 'offseason' ? 'Offseason: check your roster, contracts and free agents.' : 'No pro game this week.');
  }
  const college = lg.news.filter(n => n.season === lg.season).slice(-3).map(n => n.text);
  return { week: r.week, title: r.title, headlines, sections: [...[...groups].map(([title, lines]) => ({ title, lines })), ...(college.length ? [{ title: 'Around college football', lines: college }] : [])] };
}

function advanceCollegeWeek(lg: League): WeekReport {
  if (lg.phase === 'offseason') return offseasonStep(lg);
  const rng = makeRng(lg.rngState);
  const week = lg.week;
  // the user's game may already have been played on the live game screen
  const games = lg.games.filter(g => g.week === week);
  const before = lg.polls[lg.polls.length - 1];
  const answered = resolvePending(lg, rng);
  clearEffectCache();
  for (const g of games) if (!g.played) applyResult(lg, g, rng);
  const healed = healWeek(lg);
  const hurt = injuryWeek(lg, rng, games);
  const stories = storyWeek(lg, rng, games);
  const proNews = proWeek(lg, proRng(lg, week), week);
  practiceWeek(lg, rng);
  academyPractice(lg, DEVELOP.practiceXp * (0.75 + lg.teams[lg.userTeamId - 1].facilities.practice / 20));
  const me = lg.userTeamId;
  const commitsBefore = Object.values(lg.recruiting.prospects).filter(p => p.committed === me).length;
  const spent = recruitWeek(lg, rng, week);
  const commits = Object.values(lg.recruiting.prospects).filter(p => p.committed === me).length - commitsBefore;

  const recs = records(lg);
  const myGame = games.find(g => g.home === me || g.away === me);
  const won = myGame ? (myGame.home === me) === (myGame.home_box!.pts > myGame.away_box!.pts) : null;
  staffWeek(lg, won, Math.max(0, commits));
  if (won !== null) coachXp(lg, won ? COACH.xpWin : COACH.xpLoss);
  const buildBefore = lg.build?.fac;
  weeklyFinance(lg, week, recs, spent, rng);
  lg.polls.push(lg.divisions.map(d => computePoll(lg, d.id, week, recs)));
  const headlines: string[] = [...proNews];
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
  for (const x of [...answered, ...stories]) headlines.push(x);
  for (const x of hurt) headlines.push(`Injury: ${x}`);
  for (const p of healed) headlines.push(`Back in the lineup: ${p.pos} ${p.first} ${p.last}.`);
  for (const x of lg.recruiting.log.filter(x => x.week === week).slice(-4)) headlines.push(`Recruiting: ${x.text}`);
  if (buildBefore && !lg.build) headlines.push(`Construction finished: your ${FACILITY_INFO[buildBefore].name.toLowerCase()} is ready.`);
  const userGame = games.find(g => g.home === lg.userTeamId || g.away === lg.userTeamId);
  if (userGame) {
    const me = lg.userTeamId, home = userGame.home === me;
    const my = home ? userGame.home_box!.pts : userGame.away_box!.pts, their = home ? userGame.away_box!.pts : userGame.home_box!.pts;
    const opp = home ? userGame.away : userGame.home;
    const text = `${my > their ? 'Win' : 'Loss'}: ${name(me)} ${my}, ${name(opp)} ${their}${userGame.ot ? ` (${userGame.ot}OT)` : ''}.`;
    lg.news.push({ season: lg.season, week, text, teamIds: [me, opp] });
    const review = planReview(userGame, me);
    if (review) headlines.unshift(review);
    const trophy = trophyGame(lg, userGame);
    if (trophy) headlines.unshift(my > their ? `${trophy.name} is yours! ${trophy.streak > 1 ? `That's ${trophy.streak} in a row over` : 'You won it from'} ${name(opp)}.` : `${name(opp)} takes home ${trophy.name}.`);
  }

  if (week < SEASON.regularWeeks) {
    lg.week = week + 1;
    lg.phase = 'regular';
  } else if (week === SEASON.regularWeeks) {
    scheduleChampionships(lg, recs);
    lg.week = SEASON.champWeek;
    lg.phase = 'postseason';
    headlines.push('The regular season is over. Conference championship games are set.');
  } else if (week === SEASON.champWeek) {
    const poll = lg.polls[lg.polls.length - 1];
    headlines.push(...startPostseason(lg, recs, d => {
      // the committee: this week's poll, then everyone else in order
      const full = computePoll(lg, d, week, recs, 400);
      const top = poll[d - 1];
      return [...top, ...full.filter(id => !top.includes(id))];
    }));
    headlines.push('Bowl season is here: the playoff brackets and bowl matchups are set.');
    lg.week = week + 1;
    lg.phase = 'postseason';
  } else {
    const r = advancePlayoffs(lg, week);
    headlines.push(...r.headlines);
    if (r.more) lg.week = week + 1;
    else {
      // champions go to the top of the final poll
      const last = lg.polls[lg.polls.length - 1];
      for (const b of lg.post?.brackets ?? []) {
        if (!b.champion) continue;
        const list = last[b.divisionId - 1].filter(id => id !== b.champion);
        last[b.divisionId - 1] = [b.champion, ...list].slice(0, SEASON.pollSize);
      }
      endSeason(lg, records(lg));
      headlines.push(...seasonAwards(lg));
      headlines.push(...checkAchievements(lg));
      earlySigning(lg);
      lg.week = week + 1;
      lg.phase = 'offseason';
      lg.offStep = 0;
      headlines.push(`The ${lg.season} season is complete. The early signing period has closed.`);
    }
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
  const post = postText(lg, lg.userTeamId);
  lg.history.push({
    season: lg.season,
    divisionNo1: lg.divisions.map(d => ({ divisionId: d.id, teamId: finalPoll[d.id - 1][0], record: recText(recs.get(finalPoll[d.id - 1][0])!) })),
    confChamps,
    user: {
      teamId: lg.userTeamId, record: recText(me), confRecord: `${me.cw}-${me.cl}`,
      finalRank: rankOf(lg, lg.userTeamId), confChamp: confChamps.some(c => c.teamId === lg.userTeamId),
      ...(post ? { post } : {}),
    },
  });
  archiveSeason(lg, recs, id => rankOf(lg, id), new Set(confChamps.map(c => c.teamId)), id => postText(lg, id));
  // prestige moves with results and drifts slowly toward the division's middle
  for (const t of lg.teams) {
    const r = recs.get(t.id)!;
    const d = DIVISIONS[t.divisionId - 1];
    const mid = (d.prestige[0] + d.prestige[1]) / 2;
    let delta = (r.w - r.l) / 2 * PRESTIGE.perWinAbove500 + (mid - t.prestige) * PRESTIGE.drift;
    if (confChamps.some(c => c.teamId === t.id)) delta += PRESTIGE.confTitle;
    if (finalPoll[t.divisionId - 1][0] === t.id) delta += PRESTIGE.no1;
    // the postseason
    for (const g of lg.games) {
      if ((g.kind !== 'bowl' && g.kind !== 'playoff') || !g.played || (g.home !== t.id && g.away !== t.id)) continue;
      const won = (g.home === t.id) === (g.home_box!.pts > g.away_box!.pts);
      if (g.kind === 'bowl' && won) delta += POSTSEASON.bowlWinPrestige;
      if (g.kind === 'playoff' && won) delta += POSTSEASON.playoffPrestige / 4;
    }
    if (lg.post?.brackets.some(b => b.seeds.includes(t.id))) delta += POSTSEASON.playoffPrestige / 2;
    if (lg.post?.brackets.some(b => b.champion === t.id)) delta += POSTSEASON.titlePrestige;
    // graduation rate: the academic center and (for schools that have one) the academic advisor
    delta += (t.facilities.academic - 5) * 0.1 + academicPrestige(lg, t);
    t.prestige = Math.round(clamp(t.prestige + delta, d.prestige[0], d.prestige[1]));
  }
}


/** "Won the Sunburst Bowl", "Lost in the playoff semifinal", "National champions" */
export function postText(lg: League, teamId: number): string | undefined {
  if (lg.post?.brackets.some(b => b.champion === teamId)) return 'National champions';
  const gs = lg.games.filter(g => (g.kind === 'bowl' || g.kind === 'playoff') && g.played && (g.home === teamId || g.away === teamId)).sort((a, b) => a.week - b.week);
  const g = gs[gs.length - 1];
  if (!g) return undefined;
  const won = (g.home === teamId) === (g.home_box!.pts > g.away_box!.pts);
  if (g.kind === 'bowl') return `${won ? 'Won' : 'Lost'} the ${g.name}`;
  return `Lost in the ${(g.name ?? 'playoff').replace(/^.* · /, '').replace('Playoff ', 'playoff ').toLowerCase()}`;
}

/* ---------------- the offseason, one step per click ---------------- */

export const OFFSEASON_STEPS = ['Coaching carousel', 'Departures and draft', 'Transfer portal', 'Signing Day', 'Training camp', 'New season'] as const;

/** Run the next offseason step and report what happened. */
export function offseasonStep(lg: League): WeekReport {
  const rng = makeRng(lg.rngState);
  let report: WeekReport;
  if (lg.offStep === 0) report = carousel(lg, rng);
  else if (lg.offStep === 1) report = departures(lg, rng);
  else if (lg.offStep === 2) report = portalStep(lg, rng);
  else if (lg.offStep === 3) report = nationalSigningDay(lg, rng);
  else if (lg.offStep === 4) report = camp(lg, rng);
  else report = beginSeason(lg, rng);
  if (lg.phase === 'offseason') {
    lg.offStep++;
    const done = progressBuild(lg, 2);
    if (done) report.headlines.push(done);
  }
  lg.rngState = rng.state() ^ lg.rngState;
  return report;
}

/** Play out the whole offseason (used by Sim and tests). */
export function newSeason(lg: League): void {
  while (lg.phase === 'offseason') offseasonStep(lg);
}

const NEXT_YEAR: Record<ClassYear, ClassYear | null> = { FR: 'SO', SO: 'JR', JR: 'SR', SR: null };
const nm = (p: Player) => `${p.pos} ${p.first} ${p.last}`;

function carousel(lg: League, rng: Rng): WeekReport {
  const recs = records(lg);
  const me = lg.userTeamId;
  const rec = recs.get(me)!;
  const last = lg.history[lg.history.length - 1];
  const scores = classScores(lg);
  const review = seasonReview(lg, rng, rec, !!last?.user.confChamp, last?.user.finalRank ?? null, classRank(lg, me, scores));
  ownerReview(lg, proRng(lg, 49));
  const proMoves = proCoachMoves(lg, proRng(lg, 50), recs);
  const c = coachingCarousel(lg, rng, recs);
  const retiring = checkRetirement(lg);
  const built = autoBuildIfOn(lg);
  const job = lg.job;
  const offers = job.offers.map(o => `${lg.teams[o.teamId - 1].school} (${'★'.repeat(Math.max(1, Math.round(lg.teams[o.teamId - 1].prestige / 20)))} prestige)`);
  const sections = [
    { title: lg.settings.careerMode === 'program' ? 'Season review' : 'Season review: the athletic director', lines: review.lines },
    { title: 'Money', lines: [...review.money, ...(built ? [built] : [])] },
    ...(offers.length ? [{ title: review.fired ? 'Job offers (you must pick one on the Job screen)' : 'Other schools want you (see the Job screen)', lines: offers }] : []),
    ...(retiring.length ? [{ title: 'Retirement', lines: retiring }] : []),
    { title: 'Your staff', lines: c.staff.length ? c.staff : ['No changes.'] },
    ...(c.league.length ? [{ title: 'Around your division', lines: c.league }] : []),
    ...(proMoves.length ? [{ title: 'Pro league coaching changes', lines: proMoves.slice(0, 12) }] : []),
  ];
  return {
    week: 0, title: 'Coaching carousel',
    headlines: [...(lg.job.proOffer ? [proMoves.find(x => x.includes('want your coach'))!] : []), ...(lg.job.successors ? [retiring[0]] : []), review.fired ? 'You were fired. Choose a new job on the Job screen.' : `${lg.settings.careerMode === 'program' ? 'Fan confidence' : 'Job security'}: ${job.security}/100. Departures are next.`],
    sections,
  };
}

function autoBuildIfOn(lg: League): string | null {
  return lg.finance.auto === false ? null : autoBuild(lg);
}

function departures(lg: League, rng: Rng): WeekReport {
  const season = lg.season;
  const left = resolveStaffOffers(lg);
  if (lg.staffAuto) left.push(...autoFillStaff(lg));
  // the pro season must be finished before its draft
  if (lg.pro && !proSeasonOver(lg)) {
    // anything left of the pro season is simulated now (a live pro game still open is played out by the coordinators)
    const pc = lg.proCareer;
    if (pc) { delete pc.live; delete pc.pending; delete pc.forced; pc.callGames = false; }
    for (let w = 1; w <= PRO.weeks; w++) proWeek(lg, proRng(lg, w), w);
    proPlayoffs(lg, proRng(lg, 48));
  }
  // one last week of recruiting before the dead period
  recruitWeek(lg, rng, 16);
  seasonRecords(lg);
  // archive this season's stats into each player's career
  for (const p of Object.values(lg.players)) {
    const s = lg.seasonStats[p.id];
    if (s && s[SI.gp] > 0) p.career.push({ season, teamId: p.teamId, year: p.year, ovr: p.ovr, stats: s });
  }
  const grads: string[] = [], pros: string[] = [], shirts: string[] = [];
  const leaving: Player[] = [];
  for (const t of lg.teams) {
    const keep: number[] = [];
    const mine = t.id === lg.userTeamId;
    for (const id of t.roster) {
      const p = lg.players[id];
      const gp = lg.seasonStats[id]?.[SI.gp] ?? 0;
      // a player who barely played keeps the year (once in his career)
      if (!p.redshirt && gp <= DEVELOP.redshirtGames) {
        p.redshirt = true;
        if (mine) shirts.push(`${nm(p)} (${p.year})`);
        keep.push(id);
        continue;
      }
      const early = p.year === 'JR' && t.divisionId === 1 && p.ovr >= DEVELOP.draftOvr && rng.chance(DEVELOP.draftChance);
      const next = NEXT_YEAR[p.year];
      if (!next || early) {
        leaving.push(p);
        if (mine) {
          lg.alumni.push({ id: p.id, first: p.first, last: p.last, pos: p.pos, teamId: t.id, lastSeason: season, ovr: p.ovr, career: p.career, ...(p.awards ? { awards: p.awards } : {}) });
          (early ? pros : grads).push(`${nm(p)}, ${p.ovr} OVR`);
        }
        delete lg.players[id];
        continue;
      }
      p.year = next;
      keep.push(id);
    }
    t.roster = keep;
    if (t.depth) for (const pos of Object.keys(t.depth) as Position[]) t.depth[pos] = t.depth[pos]!.filter(id => lg.players[id]);
  }
  rosterOffseason(lg, proRng(lg, 60));
  const draft = runDraft(lg, rng, leaving);
  const hof = endCareers(lg, leaving);
  const finds = academySeasonEnd(lg, rng);
  const ach = lg.proCareer ? [] : checkAchievements(lg);
  const portal = openPortal(lg, rng);
  const sections = [
    ...(left.length ? [{ title: 'Your staff', lines: left }] : []),
    { title: `Pro draft: ${draft.mine.length} of your players picked`, lines: draft.mine.length ? draft.mine : ['None of your players were drafted this year.'] },
    ...(portal.mine.length ? [{ title: `Entered the transfer portal (${portal.mine.length})`, lines: portal.mine }] : []),
    { title: `Graduated (${grads.length})`, lines: grads },
    ...(pros.length ? [{ title: 'Left early for the pros', lines: pros }] : []),
    { title: `Redshirted (${shirts.length}): played ${DEVELOP.redshirtGames} games or fewer, keep a year`, lines: shirts },
  ];
  return {
    week: 0, title: 'Departures and the draft',
    headlines: [
      `${grads.length + pros.length} players left your program. The transfer portal is open: ${portal.total} players are looking for a new school (see the Transfer Portal screen).`,
      ...hof.map(n => `Hall of Fame: your former player ${n} has been inducted.`),
      ...finds,
      ...ach,
    ],
    sections,
  };
}

function portalStep(lg: League, rng: Rng): WeekReport {
  const r = closePortal(lg, rng);
  return {
    week: 0, title: 'Transfer portal',
    headlines: [`The portal closed: ${r.signed} players found new schools. You added ${r.mine.length}. National Signing Day is next.`],
    sections: [
      { title: `Transfers you signed (${r.mine.length})`, lines: r.mine.length ? r.mine : ['Nobody this time.'] },
      ...(r.lost.length ? [{ title: 'Ones that got away', lines: r.lost }] : []),
    ],
  };
}

function nationalSigningDay(lg: League, rng: Rng): WeekReport {
  const scores = classScores(lg);
  const rank = classRank(lg, lg.userTeamId, scores);
  const { mine } = signingDay(lg);
  // walk-ons fill any position still short; rosters over the limit cut their lowest players
  let walkOns = 0, cut = 0;
  const academyLines: string[] = [];
  for (const t of lg.teams) {
    const d = DIVISIONS[t.divisionId - 1];
    const mean = d.ratingMean + (t.prestige - 50) * PRESTIGE_RATING_EFFECT - 8;
    const have = new Map<string, number>();
    for (const id of t.roster) have.set(lg.players[id].pos, (have.get(lg.players[id].pos) ?? 0) + 1);
    // biggest holes first, and never past the roster limit
    const holes = POSITIONS.map(pos => ({ pos, short: Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale)) - (have.get(pos) ?? 0) }))
      .filter(h => h.short > 0).sort((a, b) => b.short - a.short || (have.get(a.pos) ?? 0) - (have.get(b.pos) ?? 0));
    for (const h of holes) {
      for (let n = 0; n < h.short; n++) {
        // every position keeps at least one body; extra depth only while there is room
        if (n + (have.get(h.pos) ?? 0) >= 1 && t.roster.length >= RECRUIT.rosterMax) break;
        const p = genPlayer(rng, { id: lg.nextIds.player++, teamId: t.id, pos: h.pos, mean, year: 'FR' });
        p.level = 1; p.stars = Math.min(p.stars, 2);
        if (rng.chance(0.03)) p.potential = Math.min(99, p.potential + 12); // the occasional hidden gem
        lg.players[p.id] = p;
        t.roster.push(p.id);
        if (t.id === lg.userTeamId) walkOns++;
      }
    }
    const limit = RECRUIT.rosterMax;
    if (t.id === lg.userTeamId && t.roster.length > limit) academyLines.push(...academyOverflow(lg));
    if (t.roster.length > limit) {
      const sorted = t.roster.map(id => lg.players[id]).sort((a, b) => a.ovr - b.ovr);
      const counts = new Map<string, number>();
      for (const p of sorted) counts.set(p.pos, (counts.get(p.pos) ?? 0) + 1);
      for (const p of sorted) {
        if (t.roster.length <= limit) break;
        const min = Math.max(1, Math.round(ROSTER_TEMPLATE[p.pos] * d.rosterScale) - 1);
        if ((counts.get(p.pos) ?? 0) <= min) continue;
        counts.set(p.pos, counts.get(p.pos)! - 1);
        t.roster = t.roster.filter(id => id !== p.id);
        delete lg.players[p.id];
        if (t.id === lg.userTeamId) cut++;
      }
    }
    const newcomers = t.roster.map(id => lg.players[id]).filter(p => p.num === 0);
    const taken = new Set(t.roster.map(id => lg.players[id]).filter(p => p.num !== 0).map(p => p.num));
    assignNumbers(rng, newcomers, taken);
  }
  // unsigned prospects are gone
  lg.recruiting.prospects = {};
  lg.recruiting.board = [];
  const lines = mine.sort((a, b) => a.rank - b.rank).map(pr => `${'★'.repeat(pr.p.stars)} ${nm(pr.p)} (No. ${pr.rank} overall), ${pr.p.ovr} OVR`);
  const last = lg.history[lg.history.length - 1];
  if (last && rank) last.user.classRank = rank;
  const ach = checkAchievements(lg);
  return {
    week: 0, title: 'National Signing Day',
    headlines: [`You signed ${mine.length} recruits${rank ? `, the No. ${rank} class in your division` : ''}. ${walkOns} walk-ons joined.${cut ? ` ${cut} players were cut to stay at ${RECRUIT.rosterMax}.` : ''}`, ...ach],
    sections: [
      { title: 'Your signing class', lines: lines.length ? lines : ['Nobody signed with you this year.'] },
      ...(academyLines.length ? [{ title: 'Player academy', lines: academyLines }] : []),
    ],
  };
}

function camp(lg: League, rng: Rng): WeekReport {
  const gains: { p: Player; g: number }[] = [];
  const unlocked: string[] = [];
  for (const t of lg.teams) {
    const mult = campMult(lg, t) * (0.95 + t.facilities.nutrition / 100);
    for (const id of t.roster) {
      const p = lg.players[id];
      const g = trainingCamp(rng, p, t.facilities.weightRoom, mult);
      const got = checkAbilities(p, rng);
      if (got.length && t.id === lg.userTeamId) unlocked.push(`${nm(p)}: ${got.join(', ')}`);
      if (t.id === lg.userTeamId) gains.push({ p, g });
    }
  }
  const ut = lg.teams[lg.userTeamId - 1];
  const acadGains = academyCamp(lg, rng, ut.facilities.weightRoom, campMult(lg, ut));
  const acadMoves = academyAuto(lg);
  gains.sort((a, b) => b.g - a.g);
  const avg = gains.length ? gains.reduce((s, x) => s + x.g, 0) / gains.length : 0;
  return {
    week: 0, title: 'Training camp',
    headlines: [`Your players gained ${avg.toFixed(1)} OVR on average.`],
    sections: [
      { title: 'Biggest jumps', lines: gains.slice(0, 10).map(x => `${nm(x.p)} (${x.p.year}): +${x.g} to ${x.p.ovr} OVR`) },
      ...(unlocked.length ? [{ title: 'New special abilities', lines: unlocked }] : []),
      ...(acadGains.length || acadMoves.length ? [{ title: 'Player academy', lines: [...acadMoves, ...acadGains] }] : []),
    ],
  };
}

function beginSeason(lg: League, _rng: Rng): WeekReport {
  const lines: string[] = [];
  // a fired coach who didn't pick a job takes the best offer
  // unanswered contract talks: sign the school's offer
  if (lg.job.talks) lines.push(acceptTalks(lg));
  if (lg.job.fired && lg.job.offers.length) lines.push(acceptJob(lg, lg.job.offers[0].teamId));
  // a retiring coach who didn't pick a successor: the top candidate takes over
  if (lg.job.successors?.length) lines.push(chooseSuccessor(lg, 0));
  // pro career: a fired coach takes his best college offer; a retiring one hands over
  if (lg.proCareer?.fired && lg.proCareer.offers?.length) lines.push(returnToCollege(lg, lg.proCareer.offers[0].teamId));
  if (lg.proCareer?.successors?.length) lines.push(chooseProSuccessor(lg, 0));
  lg.job.offers = [];
  for (const c of lg.coaches) c.age += 1;
  lg.season += 1;
  startSeason(lg);
  rosterSeasonStart(lg, proRng(lg, 70));
  return { week: 0, title: `The ${lg.season} season`, headlines: [...lines, `Welcome to the ${lg.season} season. A new recruiting class is out: check the Recruiting board.`, `Season goal: ${lg.job.goal?.text ?? 'none'} (change it on the Job screen before week 1).`] };
}

/** Sum of a team's roster OVR, handy for tests and quick checks. */
export const rosterSize = (lg: League, teamId: number) => rosterOf(lg, lg.teams[teamId - 1]).length;
