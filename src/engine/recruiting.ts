// High school recruiting: a new class every season, weekly effort by every
// school, commitments and decommitments, early signing at the end of the
// season and National Signing Day in the offseason. Scouting reveals a
// prospect's true ratings to the user a few hours at a time.

import { DIVISIONS, MOTIVES, PARITY, POSITIONS, RECRUIT, REGIONS, ROSTER_TEMPLATE } from '../data/balance';
import { storyRecruit } from './story';
import { autoNilRecruits } from './portal';
import { calcOvr, genPlayer, potentialGrade } from './player';
import { clamp, type Rng } from './rng';
import { extraHours, pointsMult, recruitMult } from './staff';
import { rosterOf, teamRatings } from './team';
import type { League, Player, Position, Prospect, RecruitingState, Team } from './types';

export const regionOf = (state: string) => Object.keys(REGIONS).find(r => REGIONS[r].includes(state)) ?? 'Midwest';

export function emptyRecruiting(classOf: number): RecruitingState {
  return { classOf, prospects: {}, board: [], points: 0, budget: 0, hours: 0, hoursBudget: 0, auto: true, done: {}, log: [] };
}

/* ---------------- budgets ---------------- */

export function weeklyBudget(lg: League) {
  const t = lg.teams[lg.userTeamId - 1];
  const coach = lg.coaches.find(c => c.id === lg.userCoachId);
  const recruiter = coach?.background === 'Recruiter' ? 1 + RECRUIT.points.recruiterBonus : 1;
  return {
    points: Math.round((RECRUIT.points.base + t.prestige * RECRUIT.points.perPrestige) * recruiter * pointsMult(lg, t) * (1 + storyRecruit(lg))),
    hours: RECRUIT.hours.base + t.facilities.film * RECRUIT.hours.perFilm + extraHours(lg, t),
  };
}

export function refreshBudget(lg: League) {
  const b = weeklyBudget(lg);
  const r = lg.recruiting;
  r.budget = b.points; r.points = b.points; r.hoursBudget = b.hours; r.hours = b.hours; r.done = {};
}

/* ---------------- class generation ---------------- */

/** Make the next high school class and give each prospect his first suitors. */
export function generateClass(lg: League, rng: Rng) {
  const r = lg.recruiting = { ...emptyRecruiting(lg.season + 1), board: [], auto: lg.recruiting?.auto ?? true };
  const total = RECRUIT.stars.reduce((a, [, n]) => a + n, 0);
  // positions in the same mix as a roster
  const posW = POSITIONS.map(p => ROSTER_TEMPLATE[p]);
  const posSum = posW.reduce((a, b) => a + b, 0);
  const pickPos = (): Position => {
    let x = rng.next() * posSum;
    for (let i = 0; i < POSITIONS.length; i++) { x -= posW[i]; if (x <= 0) return POSITIONS[i]; }
    return 'WR';
  };
  const players: Player[] = [];
  for (let i = 0; i < total; i++) {
    const p = genPlayer(rng, { id: lg.nextIds.player++, teamId: 0, pos: pickPos(), mean: rng.normal(RECRUIT.classMean, RECRUIT.classSd), year: 'FR' });
    p.level = 1;
    players.push(p);
  }
  // stars by rank: the best 32 are five-stars, and so on (judged on OVR plus a little upside)
  const score = (p: Player) => p.ovr + (p.potential - p.ovr) * 0.35;
  players.sort((a, b) => score(b) - score(a));
  let k = 0;
  const posCount: Record<string, number> = {};
  for (const [stars, n] of RECRUIT.stars) for (let j = 0; j < n && k < players.length; j++, k++) players[k].stars = stars;
  players.forEach((p, i) => {
    posCount[p.pos] = (posCount[p.pos] ?? 0) + 1;
    const w = MOTIVES.map(() => rng.next() ** 2 + 0.05);
    const sum = w.reduce((a, b) => a + b, 0);
    r.prospects[p.id] = {
      p, rank: i + 1, posRank: posCount[p.pos], motives: w.map(x => x / sum), interest: {}, offers: [], committed: 0, signed: false,
      scout: 0, bias: rng.next() * 2 - 1,
    };
  });
  // early suitors: schools whose level suits the prospect, nearby ones more often
  const teams = lg.teams;
  for (const pr of Object.values(r.prospects)) {
    const want = targetPrestige(pr.p.stars);
    const region = regionOf(pr.p.state);
    // the best prospects draw a crowd of big programs
    const n = rng.int(RECRUIT.suitors[0], RECRUIT.suitors[1]) + (pr.p.stars >= 4 ? RECRUIT.eliteSuitors * (pr.p.stars - 3) : 0);
    const weights = teams.map(t => {
      const gap = Math.abs(t.prestige - want - rng.normal(0, 6));
      return Math.exp(-gap / 9) * (regionOf(t.state) === region ? 2.2 : 1) * (t.id === lg.userTeamId ? 0 : 1);
    });
    for (let j = 0; j < n; j++) {
      const t = pickIndex(rng, weights);
      weights[t] = 0;
      pr.interest[teams[t].id] = Math.round(rng.next() * 20 + 5);
    }
  }
  refreshBudget(lg);
}

/** the kind of program a recruit of this many stars expects (as a prestige number) */
const targetPrestige = (stars: number) => [0, 8, 28, 55, 76, 94][stars];

function pickIndex(rng: Rng, weights: number[]) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let x = rng.next() * sum;
  for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x <= 0) return i; }
  return weights.length - 1;
}

/* ---------------- how well a school fits a recruit ---------------- */

interface WeekCache { rank: Map<number, number>; teamOvr: Map<number, number>; depth: Map<string, number[]>; need: Map<number, number>; commits: Map<number, number>; stars: Map<number, number>; five: Map<number, number> }

function buildCache(lg: League, only?: Team): WeekCache {
  const rank = new Map<number, number>();
  const poll = lg.polls[lg.polls.length - 1] ?? [];
  poll.forEach(div => div.forEach((id, i) => rank.set(id, i + 1)));
  const teamOvr = new Map<number, number>();
  const depth = new Map<string, number[]>();
  const need = new Map<number, number>();
  const five = new Map<number, number>();
  for (const t of only ? [only] : lg.teams) {
    const roster = rosterOf(lg, t);
    teamOvr.set(t.id, teamRatings(lg, t).ovr);
    five.set(t.id, roster.filter(p => p.stars === 5 && p.year !== 'SR').length);
    for (const p of roster) {
      if (p.year === 'SR') continue; // seniors are leaving
      const key = `${t.id}:${p.pos}`;
      (depth.get(key) ?? depth.set(key, []).get(key)!).push(p.ovr);
    }
    const staying = roster.filter(p => p.year !== 'SR').length;
    need.set(t.id, clamp(RECRUIT.rosterMax - staying, RECRUIT.classMin, RECRUIT.classMax));
  }
  const commits = new Map<number, number>();
  const stars = new Map<number, number>();
  for (const pr of Object.values(lg.recruiting.prospects)) {
    if (!pr.committed) continue;
    commits.set(pr.committed, (commits.get(pr.committed) ?? 0) + 1);
    if (pr.p.stars >= 4) stars.set(pr.committed, (stars.get(pr.committed) ?? 0) + (pr.p.stars - 3));
  }
  return { rank, teamOvr, depth, need, commits, stars, five };
}

/** How a school grades on each thing a recruit cares about (0-1, MOTIVES order). */
export function schoolGrades(lg: League, t: Team, pr: Prospect, cache?: WeekCache): number[] {
  const c = cache ?? buildCache(lg, t);
  const better = (c.depth.get(`${t.id}:${pr.p.pos}`) ?? []).filter(o => o >= pr.p.ovr).length;
  const starters = Math.max(1, Math.round(ROSTER_TEMPLATE[pr.p.pos] / 3));
  const playing = clamp(1 - better / (starters + 2), 0, 1);
  const rk = c.rank.get(t.id);
  const contender = rk ? 1 - (rk - 1) / 30 : clamp(((c.teamOvr.get(t.id) ?? 50) - 40) / 50, 0, 0.6);
  const f = t.facilities;
  const fac = (f.stadium + f.practice + f.weightRoom + f.locker + f.recruitingLounge + f.dorms) / 60;
  const coach = lg.coaches.find(x => x.teamId === t.id && x.role === 'HC');
  const home = t.state === pr.p.state ? 1 : regionOf(t.state) === regionOf(pr.p.state) ? 0.6 : 0.15;
  return [t.prestige / 100, home, playing, contender, fac, (coach?.prestige ?? 40) / 100];
}

/** Multiplier on effort (about 0.3 to 1.6): how much the recruit likes what the school offers. */
export function fitOf(lg: League, t: Team, pr: Prospect, cache?: WeekCache): number {
  const g = schoolGrades(lg, t, pr, cache ?? buildCache(lg, t));
  const like = g.reduce((s, v, i) => s + v * pr.motives[i], 0);
  // a five-star doesn't want a small school, however close to home
  const level = clamp(1 - (targetPrestige(pr.p.stars) - t.prestige - 12) / 40, 0.15, 1.15);
  return clamp((0.4 + 1.2 * like) * level, 0.1, 1.7);
}

export const gradeLetter = (v: number) => (v >= 0.85 ? 'A' : v >= 0.7 ? 'B' : v >= 0.5 ? 'C' : v >= 0.3 ? 'D' : 'F');

/* ---------------- user actions ---------------- */

export type RecruitAction = 'call' | 'coach' | 'hc' | 'offer' | 'visit' | 'scout';

/** Why an action isn't allowed right now ('' = allowed). */
export function actionBlocked(lg: League, pr: Prospect, a: RecruitAction): string {
  const r = lg.recruiting, me = lg.userTeamId;
  if (pr.signed) return 'He has signed.';
  if (lg.phase === 'offseason' && lg.offStep >= 4) return 'Signing Day is over.';
  if (a === 'scout') return r.hours < RECRUIT.scoutHours ? 'No scouting hours left this week.' : pr.scout >= 30 ? 'Fully scouted.' : '';
  if ((r.done[pr.p.id] ?? []).includes(a)) return 'Already done this week.';
  const cost = RECRUIT.actions[a].cost;
  if (r.points < cost) return 'Not enough recruiting points this week.';
  if (a === 'hc' && pr.hcVisit) return 'You already visited his home.';
  if (a === 'offer' && pr.offers.includes(me)) return 'Already offered.';
  if (a === 'visit') {
    if (pr.visit) return 'A visit is already set.';
    if (!nextHomeGame(lg)) return 'No home games left this season.';
  }
  return '';
}

export function nextHomeGame(lg: League) {
  return lg.games.filter(g => !g.played && g.home === lg.userTeamId && !g.neutral && g.week >= lg.week).sort((a, b) => a.week - b.week)[0];
}

/** Take a recruiting action for the user's school. Returns a short result line. */
export function doAction(lg: League, pid: number, a: RecruitAction): string {
  const r = lg.recruiting, pr = r.prospects[pid];
  if (!pr) return '';
  const why = actionBlocked(lg, pr, a);
  if (why) return why;
  const me = lg.userTeamId, t = lg.teams[me - 1];
  if (!r.board.includes(pid)) r.board.push(pid);
  if (a === 'scout') { r.hours -= RECRUIT.scoutHours; pr.scout = Math.min(30, pr.scout + RECRUIT.scoutHours); return `Scouted ${pr.p.first} ${pr.p.last}.`; }
  const act = RECRUIT.actions[a];
  r.points -= act.cost;
  (r.done[pid] ??= []).push(a);
  if (a === 'offer') pr.offers.push(me);
  if (a === 'hc') pr.hcVisit = true;
  if (a === 'visit') { pr.visit = nextHomeGame(lg)!.id; return `${pr.p.first} ${pr.p.last} will visit for your ${weekName(nextHomeGame(lg)!.week)} home game.`; }
  const gain = act.gain * fitOf(lg, t, pr) * recruitMult(lg, t, pr.p.pos) * spotlight(lg, me, pr);
  pr.interest[me] = Math.min(100, (pr.interest[me] ?? 0) + gain);
  return `${act.label}: interest +${gain.toFixed(1)}.`;
}

const weekName = (w: number) => (w === 14 ? 'championship' : `week ${w}`);

/** Blue-chip recruits want the spotlight: each 4-star (1) or 5-star (2) a school already has makes the next one harder to land. */
export function spotlight(lg: League, teamId: number, pr: Prospect, cache?: WeekCache): number {
  if (pr.p.stars < 4 || pr.committed === teamId) return 1;
  let n = cache ? cache.stars.get(teamId) ?? 0 : undefined;
  if (n === undefined) { n = 0; for (const x of Object.values(lg.recruiting.prospects)) if (x.committed === teamId && x.p.stars >= 4) n += x.p.stars - 3; }
  // a 5-star also looks at the 5-stars already on the roster (long-run checkup: stops one school hoarding them)
  let five = 0;
  if (pr.p.stars === 5) five = cache?.five.get(teamId) ?? rosterOf(lg, lg.teams[teamId - 1]).filter(p => p.stars === 5 && p.year !== 'SR').length;
  return 1 / (1 + RECRUIT.spotlight * n + RECRUIT.spotlightFive * five);
}

/* ---------------- the weekly recruiting cycle ---------------- */

/** One week of recruiting for every school. Call after the week's games. */
export function recruitWeek(lg: League, rng: Rng, week: number): number {
  const r = lg.recruiting;
  const me = lg.userTeamId;
  const cache = buildCache(lg);
  // campus visits this week
  for (const pr of Object.values(r.prospects)) {
    if (!pr.visit) continue;
    const g = lg.games.find(x => x.id === pr.visit);
    if (!g || !g.played) continue;
    const won = g.home === me ? g.home_box!.pts > g.away_box!.pts : g.away_box!.pts > g.home_box!.pts;
    const gain = (won ? RECRUIT.visitWin : RECRUIT.visitLoss) * fitOf(lg, lg.teams[me - 1], pr, cache) * (g.rivalry ? 1.3 : 1)
      * (0.8 + lg.teams[me - 1].facilities.recruitingLounge / 25) * recruitMult(lg, lg.teams[me - 1], pr.p.pos);
    pr.interest[me] = Math.min(100, (pr.interest[me] ?? 0) + gain);
    r.log.push({ week, text: `${pr.p.first} ${pr.p.last} visited for a ${won ? 'win' : 'loss'} (interest +${gain.toFixed(0)}).` });
    pr.visit = undefined;
  }
  if (r.auto) { autoRecruit(lg, cache); for (const x of autoNilRecruits(lg)) r.log.push({ week, text: `Your staff: ${x}` }); }
  // computer staffs have recruiters and perks too, and stand-in position coaches (computer schools don't hire them); cached: the lookup is slow
  const staffMult = new Map<string, number>();
  const cpuMult = (t: Team, pos: string) => {
    const k = `${t.id}:${pos}`;
    let m = staffMult.get(k);
    if (m === undefined) { m = recruitMult(lg, t, pos) * (1 + PARITY.cpuPositionStaff * t.prestige / 100); staffMult.set(k, m); }
    return m;
  };
  for (const pr of Object.values(r.prospects)) {
    if (pr.signed) continue;
    // computer schools keep working their targets
    for (const key of Object.keys(pr.interest)) {
      const id = +key;
      if (id === me) continue;
      const t = lg.teams[id - 1];
      // class is full: still chase blue-chip recruits for a few extra spots (they push out the weakest at Signing Day)
      const have = cache.commits.get(id) ?? 0, need = cache.need.get(id) ?? 20;
      if (have >= need && pr.committed !== id && (pr.p.stars < 4 || have >= need + RECRUIT.cpuOversign)) continue;
      const effort = (RECRUIT.cpuBase + t.prestige * RECRUIT.cpuPerPrestige) * fitOf(lg, t, pr, cache) * spotlight(lg, id, pr, cache) * cpuMult(t, pr.p.pos) * (0.6 + rng.next() * 0.8);
      pr.interest[id] = Math.min(100, pr.interest[id] + effort);
      if (!pr.offers.includes(id) && pr.interest[id] >= 25 && rng.chance(0.4)) pr.offers.push(id);
    }
    decide(lg, rng, pr, week, cache);
  }
  if (r.log.length > 60) r.log.splice(0, r.log.length - 60);
  const spent = Math.max(0, r.budget - r.points);
  refreshBudget(lg);
  return spent;
}

function leader(lg: League, pr: Prospect, cache: WeekCache, exclude = 0) {
  // schools with room for him
  const open: number[] = [];
  let top = -1;
  for (const id of pr.offers) {
    if (id === exclude) continue;
    const have = cache.commits.get(id) ?? 0, need = cache.need.get(id) ?? 20;
    // a full class still has room for a blue-chip recruit (see cpuOversign)
    const full = pr.committed !== id && have >= need && (pr.p.stars < 4 || have >= need + RECRUIT.cpuOversign);
    if (full) continue;
    open.push(id);
    top = Math.max(top, pr.interest[id] ?? 0);
  }
  // interest tops out at 100, so ties are common: among the schools near the top, the best fit wins
  // (fit is only worked out for those few schools, it's the slow part)
  let best = 0, bestV = -1, second = -1;
  for (const id of open) {
    const raw = pr.interest[id] ?? 0;
    const v = raw >= top - RECRUIT.fitTiebreak * 1.5 ? raw + fitOf(lg, lg.teams[id - 1], pr, cache) * RECRUIT.fitTiebreak : raw;
    if (v > bestV) { second = bestV; bestV = v; best = id; } else if (v > second) second = v;
  }
  return { best, bestV, second: Math.max(0, second) };
}

function decide(lg: League, rng: Rng, pr: Prospect, week: number, cache: WeekCache) {
  const r = lg.recruiting, me = lg.userTeamId;
  const name = `${'★'.repeat(pr.p.stars)} ${pr.p.pos} ${pr.p.first} ${pr.p.last}`;
  if (pr.committed) {
    // a rival pushing hard can flip a commitment
    const cur = (pr.interest[pr.committed] ?? 0) + fitOf(lg, lg.teams[pr.committed - 1], pr, cache) * RECRUIT.fitTiebreak;
    const { best, bestV } = leader(lg, pr, cache, pr.committed);
    if (best && bestV > cur + RECRUIT.decommitGap && rng.chance(RECRUIT.decommitChance)) {
      const was = pr.committed;
      cache.commits.set(was, (cache.commits.get(was) ?? 1) - 1);
      pr.committed = best;
      cache.commits.set(best, (cache.commits.get(best) ?? 0) + 1);
      settleRecruitNil(lg, pr);
      if (was === me) r.log.push({ week, text: `${name} decommitted from you and flipped to ${lg.teams[best - 1].school}.${pr.nil ? ' Your NIL money is back.' : ''}` });
      else if (best === me) r.log.push({ week, text: `${name} flipped his commitment to you!` });
    }
    return;
  }
  if (week < RECRUIT.commitFromWeek) return;
  const { best, bestV, second } = leader(lg, pr, cache);
  if (!best || bestV < RECRUIT.commitAt || bestV - second < RECRUIT.commitLead) return;
  if (!rng.chance(0.3 + (bestV - RECRUIT.commitAt) / 100)) return;
  pr.committed = best;
  cache.commits.set(best, (cache.commits.get(best) ?? 0) + 1);
  settleRecruitNil(lg, pr);
  if (best === me) r.log.push({ week, text: `${name} committed to you!` });
  else if (pr.interest[me] !== undefined && lg.recruiting.board.includes(pr.p.id)) r.log.push({ week, text: `${name} committed to ${lg.teams[best - 1].school}.` });
}

/* ---------------- auto recruiting (the staff does it for you) ---------------- */

/** Keep the board full of realistic targets and spend whatever points are left. */
export function autoRecruit(lg: League, cache = buildCache(lg)) {
  const r = lg.recruiting, me = lg.userTeamId, t = lg.teams[me - 1];
  const need = cache.need.get(me) ?? 20;
  // drop prospects who signed or committed elsewhere
  r.board = r.board.filter(id => { const pr = r.prospects[id]; return pr && !pr.signed && (!pr.committed || pr.committed === me); });
  // how many recruits each position needs this year
  const slots = positionSlots(lg, t);
  const count = (pred: (pr: Prospect) => boolean) => {
    const m = new Map<string, number>();
    for (const pr of Object.values(r.prospects)) if (pred(pr)) m.set(pr.p.pos, (m.get(pr.p.pos) ?? 0) + 1);
    return m;
  };
  const onBoard = new Map<string, number>();
  for (const id of r.board) { const pos = r.prospects[id].p.pos; onBoard.set(pos, (onBoard.get(pos) ?? 0) + 1); }
  if (r.board.length < 30) {
    const candidates = Object.values(r.prospects)
      .filter(pr => !pr.committed && !r.board.includes(pr.p.id))
      .map(pr => ({ pr, s: fitOf(lg, t, pr, cache) * (1 + pr.p.stars / 3) * (0.6 + Math.min(1, (pr.interest[me] ?? 0) / 40)) * Math.min(1, (t.prestige + 20) / (pr.p.stars * 20)) }))
      .sort((a, b) => b.s - a.s);
    for (const { pr } of candidates) {
      if (r.board.length >= 30) break;
      const pos = pr.p.pos;
      if ((onBoard.get(pos) ?? 0) >= (slots[pos] ?? 0) * 2) continue;
      r.board.push(pr.p.id); pr.interest[me] ??= 0;
      onBoard.set(pos, (onBoard.get(pos) ?? 0) + 1);
    }
  }
  const commits = cache.commits.get(me) ?? 0;
  const committedAt = count(pr => pr.committed === me);
  const offeredAt = count(pr => pr.offers.includes(me) && !pr.signed && (!pr.committed || pr.committed === me));
  // work the most promising targets hardest: the ones who like you most
  const board = r.board.map(id => r.prospects[id]).filter(pr => pr && pr.committed !== me && (committedAt.get(pr.p.pos) ?? 0) < (slots[pr.p.pos] ?? 0))
    .sort((a, b) => (b.interest[me] ?? 0) * fitOf(lg, t, b, cache) - (a.interest[me] ?? 0) * fitOf(lg, t, a, cache));
  for (const pr of board) {
    if (commits >= need) break;
    const pos = pr.p.pos;
    if (!pr.offers.includes(me) && (offeredAt.get(pos) ?? 0) < Math.ceil((slots[pos] ?? 0) * 1.6)) {
      doAction(lg, pr.p.id, 'offer');
      offeredAt.set(pos, (offeredAt.get(pos) ?? 0) + 1);
    }
  }
  const focus = board.slice(0, Math.max(4, Math.round((need - commits) * 1.3)));
  const floor = Math.round(r.budget * RECRUIT.autoReserve);
  for (const pr of focus) {
    if (r.points - floor < RECRUIT.actions.call.cost) break;
    const id = pr.p.id;
    if (!pr.hcVisit && (pr.interest[me] ?? 0) >= 35 && r.points - floor >= 25) doAction(lg, id, 'hc');
    // one contact a week per target: a position coach visit early, phone calls once he's warm
    if ((pr.interest[me] ?? 0) < 50 && r.points - floor >= 12) doAction(lg, id, 'coach');
    else doAction(lg, id, 'call');
  }
  for (const pr of board) { if (r.points - floor < RECRUIT.actions.call.cost) break; doAction(lg, pr.p.id, 'call'); }
  // scouting hours go to the top of the board
  for (const id of r.board) { if (r.hours < RECRUIT.scoutHours) break; doAction(lg, id, 'scout'); }
}

/** Recruits wanted at each position this year (players leaving, plus one for depth where thin). */
export function positionSlots(lg: League, t: Team): Partial<Record<Position, number>> {
  const out: Partial<Record<Position, number>> = {};
  const roster = rosterOf(lg, t);
  const d = DIVISIONS[t.divisionId - 1];
  for (const pos of POSITIONS) {
    const want = Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale));
    const staying = roster.filter(p => p.pos === pos && p.year !== 'SR').length;
    out[pos] = clamp(want - staying + 1, 1, Math.ceil(want / 2));
  }
  return out;
}

/** How badly a team needs each position next year (0.3 = set, 1.5 = desperate). */
export function positionNeeds(lg: League, t: Team): Partial<Record<Position, number>> {
  const out: Partial<Record<Position, number>> = {};
  const roster = rosterOf(lg, t);
  const d = DIVISIONS[t.divisionId - 1];
  for (const pos of POSITIONS) {
    const want = Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale));
    const staying = roster.filter(p => p.pos === pos && p.year !== 'SR').length;
    out[pos] = clamp(0.3 + (want - staying) / Math.max(1, want) * 1.5, 0.3, 1.5);
  }
  return out;
}

/** Spend NIL money. Anything past the budget comes out of the bank. */
export function spendNil(lg: League, amount: number) {
  const before = Math.max(0, lg.nil.budget - lg.nil.spent);
  lg.nil.spent += amount;
  const over = Math.max(0, amount - before);
  if (over > 0) {
    lg.finance.cash -= over;
    lg.finance.exp['NIL over budget'] = (lg.finance.exp['NIL over budget'] ?? 0) + over;
  }
}

/** Give back NIL money that was never paid out (the player went somewhere else).
 *  Anything that had come out of the bank for going over budget goes back to the bank first. */
export function refundNil(lg: League, amount: number) {
  if (!lg.nil || !(amount > 0)) return;
  const fromBank = Math.min(amount, Math.max(0, lg.nil.spent - lg.nil.budget));
  lg.nil.spent = Math.max(0, lg.nil.spent - amount);
  if (fromBank > 0 && lg.finance) {
    lg.finance.cash += fromBank;
    const ex = lg.finance.exp['NIL over budget'] ?? 0;
    if (ex > fromBank) lg.finance.exp['NIL over budget'] = ex - fromBank; else delete lg.finance.exp['NIL over budget'];
  }
}

/** Keep a recruit's NIL promise in line with where he is committed: refund it when he picks another
 *  school, and charge it again if he flips back to you. */
export function settleRecruitNil(lg: League, pr: Prospect) {
  if (!pr.nil) return;
  const elsewhere = !!pr.committed && pr.committed !== lg.userTeamId;
  if (elsewhere && !pr.nilBack) { refundNil(lg, pr.nil); pr.nilBack = true; }
  else if (!elsewhere && pr.nilBack && pr.committed === lg.userTeamId) { spendNil(lg, pr.nil); pr.nilBack = false; }
}

/* ---------------- signing ---------------- */

/** Early signing period (end of the season): every commitment becomes final. */
export function earlySigning(lg: League) {
  let mine = 0;
  for (const pr of Object.values(lg.recruiting.prospects)) {
    settleRecruitNil(lg, pr);
    if (pr.committed && !pr.signed) { pr.signed = true; if (pr.committed === lg.userTeamId) mine++; }
  }
  if (mine) lg.recruiting.log.push({ week: 15, text: `Early signing period: ${mine} of your commits signed.` });
}

/** National Signing Day: everyone left picks a school with room. Signed prospects join their new teams. */
export function signingDay(lg: League): { mine: Prospect[] } {
  const cache = buildCache(lg);
  const prospects = Object.values(lg.recruiting.prospects).sort((a, b) => a.rank - b.rank);
  for (const pr of prospects) {
    if (pr.committed) continue;
    const { best } = leader(lg, pr, cache);
    let pick = best;
    if (!pick) {
      // no offer he likes: the most interested school with room takes him
      const ids = Object.keys(pr.interest).map(Number).filter(id => (cache.commits.get(id) ?? 0) < (cache.need.get(id) ?? 20) && id !== lg.userTeamId)
        .sort((a, b) => pr.interest[b] - pr.interest[a]);
      pick = ids[0] ?? 0;
    }
    if (pick) { pr.committed = pick; cache.commits.set(pick, (cache.commits.get(pick) ?? 0) + 1); }
    settleRecruitNil(lg, pr);
  }
  const mine: Prospect[] = [];
  for (const pr of prospects) {
    if (!pr.committed) {
      if (pr.nil && !pr.nilBack) { refundNil(lg, pr.nil); pr.nilBack = true; } // he went nowhere: nothing was paid
      continue;
    }
    pr.signed = true;
    const p = pr.p;
    p.teamId = pr.committed;
    p.year = 'FR'; p.redshirt = false;
    lg.players[p.id] = p;
    lg.teams[p.teamId - 1].roster.push(p.id);
    if (p.teamId === lg.userTeamId) mine.push(pr);
  }
  return { mine };
}

/** A school's class score: star points of its commits, best first, each one counting a little less (so quality beats quantity). */
export function classScores(lg: League): Map<number, { pts: number; n: number; stars: number[] }> {
  const out = new Map<number, { pts: number; n: number; stars: number[] }>();
  const raw = new Map<number, number[]>();
  for (const pr of Object.values(lg.recruiting.prospects)) {
    if (!pr.committed) continue;
    const c = out.get(pr.committed) ?? out.set(pr.committed, { pts: 0, n: 0, stars: [0, 0, 0, 0, 0, 0] }).get(pr.committed)!;
    c.n++; c.stars[pr.p.stars]++;
    (raw.get(pr.committed) ?? raw.set(pr.committed, []).get(pr.committed)!).push(RECRUIT.classPoints[pr.p.stars]);
  }
  for (const [id, pts] of raw) {
    pts.sort((a, b) => b - a);
    out.get(id)!.pts = Math.round(pts.reduce((a, v, i) => a + v * RECRUIT.classDecay ** i, 0));
  }
  return out;
}

export function classRank(lg: League, teamId: number, scores = classScores(lg)): number | null {
  const div = lg.teams[teamId - 1].divisionId;
  const list = lg.teams.filter(t => t.divisionId === div).map(t => ({ id: t.id, pts: scores.get(t.id)?.pts ?? 0 })).sort((a, b) => b.pts - a.pts);
  const i = list.findIndex(x => x.id === teamId);
  return (scores.get(teamId)?.pts ?? 0) > 0 ? i + 1 : null;
}

/* ---------------- scouting fog ---------------- */

/** What your scouts think a rating is: a range that narrows with scouting hours. */
export function fogRange(pr: Prospect, value: number): [number, number] {
  const width = Math.max(0, 24 - pr.scout * 0.8);
  if (width <= 0) return [value, value];
  const mid = value + pr.bias * width * 0.35;
  return [Math.round(clamp(mid - width / 2, 1, 99)), Math.round(clamp(mid + width / 2, 1, 99))];
}

export function fogOvr(pr: Prospect) { return fogRange(pr, pr.p.ovr); }
/** Star rating as your scouts see it (can be one off until he's scouted). */
export const seenStars = (pr: Prospect) => (pr.scout >= 15 ? pr.p.stars : clamp(pr.p.stars + (pr.bias > 0.7 ? 1 : pr.bias < -0.7 ? -1 : 0), 1, 5));
export const seenPotential = (pr: Prospect) => (pr.scout >= 20 ? potentialGrade(pr.p.potential) : '?');
export const seenDev = (pr: Prospect) => (pr.scout >= 10 ? pr.p.dev : '?');

/** Recompute cached OVRs after ratings change (used by tests). */
export const refreshOvr = (p: Player) => { p.ovr = calcOvr(p.pos, p.ratings); };
