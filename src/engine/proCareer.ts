// Coach mode pro career: your coach runs a pro team. The pro team has a real roster (your draft picks,
// free agents and the players it started with); its strength comes from that roster. Your old school
// runs itself (a caretaker coach with every auto helper on) so the college world keeps going.

import { COACH, PRO, PRO_CAREER as PC, PRO_TEAMS, RETIRE } from '../data/balance';
import { FIRST_NAMES, LAST_NAMES, PLACES } from '../data/names';
import { makeRng, type Rng } from './rng';
import { acceptJob, coachXpNext, hcSalary, userCoach } from './program';
import { chooseSuccessor, successorCandidates } from './retirement';
import { newProCoach, proCoach, proDivOf } from './pro';
import type { Coach, League, Player, Position, ProCareer, ProPlan, ProPlayer, ProSlot } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const SLOTS = Object.keys(PC.slots) as ProSlot[];
export const SLOT_OF: Record<Position, ProSlot> = {
  QB: 'QB', RB: 'RB', FB: 'RB', WR: 'WR', TE: 'TE', LT: 'OL', LG: 'OL', C: 'OL', RG: 'OL', RT: 'OL',
  DE: 'DL', DT: 'DL', OLB: 'LB', MLB: 'LB', CB: 'CB', FS: 'S', SS: 'S', K: 'K', P: 'P',
};
export const proSalary = (ovr: number, age = 27) => {
  const raw = PC.minSalary + Math.max(0, ovr - 68) ** 1.8 * PC.salaryPerPoint;
  return Math.round(raw * (age >= 31 ? 0.85 : 1) / 50_000) * 50_000;
};
export const payroll = (pc: ProCareer) => pc.roster.reduce((a, p) => a + p.salary, 0);
export const capRoom = (pc: ProCareer) => PC.cap - payroll(pc);
export const proCareerCoach = (lg: League) => lg.coaches.find(c => c.id === lg.proCareer?.coachId);
const say = (pc: ProCareer, text: string, section?: string) => { pc.log.push({ text, ...(section ? { section } : {}) }); if (pc.log.length > 300) pc.log.shift(); };

/** the best players at each spot, starters first */
export function depth(pc: ProCareer): Record<ProSlot, ProPlayer[]> {
  const out = {} as Record<ProSlot, ProPlayer[]>;
  for (const s of SLOTS) out[s] = pc.roster.filter(p => p.pos === s).sort((a, b) => b.ovr - a.ovr);
  return out;
}
export const isStarter = (pc: ProCareer, p: ProPlayer) => depth(pc)[p.pos].indexOf(p) < PC.slots[p.pos];

/** Team strength: weighted average of the starters (a missing starter counts as a 55). */
export function rosterRating(pc: ProCareer): number {
  const d = depth(pc);
  let sum = 0, w = 0;
  for (const s of SLOTS) for (let k = 0; k < PC.slots[s]; k++) { const wt = PC.weight[s] ?? 1; sum += (d[s][k]?.ovr ?? 55) * wt; w += wt; }
  return Math.round(sum / w * 10) / 10;
}
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
export function styleStrength(pc: ProCareer) {
  const d = depth(pc);
  const top = (s: ProSlot, n: number) => Array.from({ length: n }, (_, k) => d[s][k]?.ovr ?? 55);
  return { run: avg([...top('RB', 1), ...top('RB', 1), ...top('OL', 5)]), pass: avg([...top('QB', 1), ...top('QB', 1), ...top('WR', 3), ...top('TE', 1)]) };
}
/** each opponent has a weak side this season (scouting shows it) */
export const weakSide = (lg: League, team: number): 'run' | 'pass' | 'none' => (['run', 'pass', 'none'] as const)[((team * 7 + lg.season * 13) >>> 0) % 3];
function planValue(lg: League, pc: ProCareer, opp: number, plan: Exclude<ProPlan, 'auto'>) {
  const st = styleStrength(pc), weak = weakSide(lg, opp);
  let v = plan === 'run' ? (st.run - st.pass) * PC.styleEdge : plan === 'pass' ? (st.pass - st.run) * PC.styleEdge : 0;
  if (plan === weak) v += PC.weakEdge;
  else if (plan !== 'balanced' && weak !== 'none') v -= 0.5;
  return v;
}
export function bestPlan(lg: League, pc: ProCareer, opp: number): Exclude<ProPlan, 'auto'> {
  return (['balanced', 'run', 'pass'] as const).reduce((b, p) => (planValue(lg, pc, opp, p) > planValue(lg, pc, opp, b) ? p : b), 'balanced');
}
/** rating points your game plan adds this game */
export function planEdge(lg: League, team: number, opp: number): number {
  const pc = lg.proCareer;
  if (!pc || pc.team !== team) return 0;
  const plan = pc.plan === 'auto' ? bestPlan(lg, pc, opp) : pc.plan;
  return planValue(lg, pc, opp, plan);
}

/** After your team's game: the result and a few star lines for the report. */
export function userGamePlayed(lg: League, rng: Rng, week: number, home: number, away: number, hs: number, as: number, round?: string, liveLines?: string[]) {
  const pc = lg.proCareer;
  if (!pc || (home !== pc.team && away !== pc.team)) return;
  const isHome = home === pc.team, opp = isHome ? away : home, us = isHome ? hs : as, them = isHome ? as : hs;
  const d = depth(pc);
  const lines: string[] = liveLines ? [...liveLines] : [];
  const qb = liveLines ? undefined : d.QB[0], rb = liveLines ? undefined : d.RB[0], wr = liveLines ? undefined : d.WR[0], dl = d.DL[0], lb = d.LB[0];
  if (qb) lines.push(`QB ${qb.first} ${qb.last}: ${Math.max(60, Math.round(rng.normal(215 + (qb.ovr - 75) * 6 + (us - them) * 2, 45)))} passing yards, ${clamp(Math.round(us / 10 + rng.normal(0, 0.8)), 0, 6)} TD`);
  if (rb) lines.push(`RB ${rb.first} ${rb.last}: ${Math.max(10, Math.round(rng.normal(75 + (rb.ovr - 75) * 3, 30)))} rushing yards`);
  if (wr && rng.chance(0.6)) lines.push(`WR ${wr.first} ${wr.last}: ${rng.int(3, 10)} catches, ${Math.max(20, Math.round(rng.normal(70 + (wr.ovr - 75) * 3, 28)))} yards`);
  const def = liveLines ? undefined : rng.chance(0.5) ? dl : lb;
  const sacks = rng.chance(0.45) ? rng.int(1, 2) : 0;
  if (def) lines.push(`${def.pos} ${def.first} ${def.last}: ${rng.int(3, 11)} tackles${sacks ? `, ${sacks} sack${sacks > 1 ? 's' : ''}` : ''}`);
  pc.last = { week, opp, home: isHome, us, them, lines, round };
  const won = us > them;
  const c = proCareerCoach(lg);
  if (c) proCoachXp(c, won ? COACH.xpWin : COACH.xpLoss);
  say(pc, `${round ? `${round}: ` : `Week ${week}: `}${won ? 'Won' : 'Lost'} ${isHome ? 'vs' : 'at'} the ${PRO_TEAMS[opp]}, ${us}-${them}.`);
  for (const l of lines) say(pc, l, 'Your stars');
}
function proCoachXp(c: Coach, xp: number) {
  c.xp += Math.round(xp);
  while (c.xp >= coachXpNext(c.level)) { c.xp -= coachXpNext(c.level); c.level++; }
}

/* ---------------- players ---------------- */

function genPlayer(pc: ProCareer, rng: Rng, pos: ProSlot, ovr: number, age: number): ProPlayer {
  ovr = Math.round(clamp(ovr, 50, 97));
  const pot = Math.round(clamp(age <= 25 ? ovr + rng.int(0, 8) : ovr, ovr, 99));
  return { id: pc.nextId++, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), pos, ovr, pot, age, salary: proSalary(ovr, age), years: rng.int(1, 4) };
}
/** the roster your coach inherits: starters around the team's strength, then backups */
export function startingRoster(pc: ProCareer, rng: Rng, rating: number) {
  pc.roster = [];
  for (const s of SLOTS) {
    const n = PC.slots[s];
    for (let k = 0; k < n; k++) pc.roster.push(genPlayer(pc, rng, s, rng.normal(rating, 4), rng.int(PC.startAgeMin, PC.startAgeMax)));
    const backups = s === 'K' || s === 'P' ? 0 : Math.max(1, Math.round(n * 0.8));
    for (let k = 0; k < backups; k++) pc.roster.push(genPlayer(pc, rng, s, rng.normal(rating - 9, 4), rng.int(22, 30)));
  }
  // fit under the cap
  const over = payroll(pc) / (PC.cap * 0.92);
  if (over > 1) for (const p of pc.roster) p.salary = Math.max(PC.minSalary, Math.round(p.salary / over / 50_000) * 50_000);
}
function freeAgents(pc: ProCareer, rng: Rng) {
  const mix: ProSlot[] = ['QB', 'RB', 'WR', 'WR', 'TE', 'OL', 'OL', 'OL', 'DL', 'DL', 'DL', 'LB', 'LB', 'CB', 'CB', 'S', 'S', 'K', 'P'];
  pc.fa = Array.from({ length: PC.freeAgents }, () => {
    const p = genPlayer(pc, rng, rng.pick(mix), rng.normal(67, 5), rng.int(25, 33));
    p.salary = Math.round(proSalary(p.ovr, p.age) * 1.3 / 50_000) * 50_000;
    return p;
  }).sort((a, b) => b.ovr - a.ovr);
}
export function signFreeAgent(lg: League, id: number): string {
  const pc = lg.proCareer!;
  const p = pc.fa.find(x => x.id === id);
  if (!p) return 'He already signed somewhere else.';
  if (pc.roster.length >= PC.rosterMax) return `Your roster is full (${PC.rosterMax}). Release someone first.`;
  if (p.salary > capRoom(pc)) return 'Not enough cap room.';
  pc.fa = pc.fa.filter(x => x !== p);
  pc.roster.push(p);
  refreshRating(lg);
  return `Signed ${p.pos} ${p.first} ${p.last} (${p.ovr} OVR).`;
}
export function releasePlayer(lg: League, id: number): string {
  const pc = lg.proCareer!;
  const p = pc.roster.find(x => x.id === id);
  if (!p) return '';
  pc.roster = pc.roster.filter(x => x !== p);
  refreshRating(lg);
  return `Released ${p.pos} ${p.first} ${p.last}.`;
}
export const resignAsk = (p: ProPlayer) => proSalary(p.ovr, p.age);
export function resignPlayer(lg: League, id: number): string {
  const pc = lg.proCareer!;
  const p = pc.roster.find(x => x.id === id);
  if (!p || p.years > 0) return '';
  const ask = resignAsk(p);
  if (ask - p.salary > capRoom(pc)) return 'Not enough cap room to re-sign him.';
  p.salary = ask; p.years = p.age >= 31 ? 1 : p.age >= 28 ? 2 : 3;
  return `Re-signed ${p.pos} ${p.first} ${p.last} for ${p.years} year${p.years > 1 ? 's' : ''}.`;
}
export function refreshRating(lg: League) {
  const pc = lg.proCareer;
  if (pc && lg.pro) lg.pro.teams[pc.team].rating = rosterRating(pc);
}

/* ---------------- the draft ---------------- */

/** College players likely in the next draft, best first (what your draft board picks from). */
export function draftProspects(lg: League, n = 80): Player[] {
  return Object.values(lg.players)
    .filter(p => lg.teams[p.teamId - 1]?.divisionId === 1 && (p.year === 'SR' || (p.year === 'JR' && p.ovr >= 78)))
    .sort((a, b) => b.ovr + (b.potential - b.ovr) * 0.3 - a.ovr - (a.potential - a.ovr) * 0.3)
    .slice(0, n);
}
/** Which of the players still on the board your team takes. */
export function userPickIndex(lg: League, avail: Player[]): number {
  const pc = lg.proCareer!;
  const board = avail.findIndex(p => pc.board.includes(p.id));
  if (board >= 0 && board < 60) return board;
  const d = depth(pc);
  let best = 0, bestV = -1e9;
  avail.slice(0, 12).forEach((p, k) => {
    const s = SLOT_OF[p.pos];
    const weakest = d[s][PC.slots[s] - 1]?.ovr ?? 50;
    const need = (d[s].length < PC.slots[s] + 1 ? 2 : 0) + (p.ovr > weakest ? 2 : 0) + (s === 'K' || s === 'P' ? -3 : 0);
    const v = -k + need * 1.5;
    if (v > bestV) { bestV = v; best = k; }
  });
  return best;
}
export function addRookie(lg: League, p: Player, round: number, pick: number) {
  const pc = lg.proCareer!;
  const school = lg.teams[p.teamId - 1]?.school;
  pc.roster.push({ id: pc.nextId++, first: p.first, last: p.last, pos: SLOT_OF[p.pos], ovr: p.ovr - PC.rookieStep, pot: Math.min(Math.max(p.ovr, p.potential), p.ovr + 6) - PC.rookieStep, age: p.year === 'SR' ? 22 : 21,
    salary: Math.round((round === 1 ? 5_000_000 - pick * 80_000 : Math.max(PC.minSalary, 1_600_000 - round * 120_000)) / 50_000) * 50_000, years: 4, college: school, drafted: `${lg.season + 1} round ${round}, pick ${pick}` });
  pc.board = pc.board.filter(id => id !== p.id);
  say(pc, `Round ${round}, pick ${pick}: ${p.pos} ${p.first} ${p.last} (${p.ovr - PC.rookieStep} pro OVR) from ${school}.`, 'Your draft picks');
}

/* ---------------- the offseason ---------------- */

/** End of the pro season (offseason step 1): the owner's review, coach XP, and retirement. */
export function ownerReview(lg: League, rng: Rng) {
  const pc = lg.proCareer, P = lg.pro;
  const c = proCareerCoach(lg);
  if (!pc || !P || !c) return;
  const t = P.teams[pc.team];
  const byRating = PRO_TEAMS.map((_, i) => i).sort((a, b) => P.teams[b].rating - P.teams[a].rating).indexOf(pc.team);
  const expected = Math.round((10.5 - byRating * 6.5 / 39) * 2) / 2;
  const games = P.playoffs.filter(g => g.w === pc.team || g.l === pc.team);
  const champ = P.champions[P.champions.length - 1]?.season === lg.season && P.champions[P.champions.length - 1].team === pc.team;
  const last = games[games.length - 1];
  const result = champ ? 'Pro champions' : last ? `Lost in the ${last.round.replace(/^.* (semifinal|final)$/, (_, r) => `conference ${r}`)}` : 'Missed the playoffs';
  const delta = (t.w - expected) * PC.perWin + (games.length ? PC.playoffs : PC.missPlayoffs) + (champ ? PC.title : 0);
  pc.security = Math.round(clamp(pc.security + delta, 0, 100));
  if (pc.since === lg.season) pc.security = Math.max(pc.security, PC.firstSeasonFloor);
  (c.proSeasons ??= []).push({ season: lg.season, team: pc.team, w: t.w, l: t.l, result });
  proCoachXp(c, COACH.xpSeason + (champ ? COACH.xpTitle * 2 : games.length ? COACH.xpTitle / 2 : 0));
  const sec = 'The owner';
  say(pc, `${t.w}-${t.l} (the owner expected about ${expected} wins). ${result}.`, sec);
  say(pc, `Owner confidence: ${pc.security}/100. Coach level ${c.level}.`, sec);
  if (pc.security < PC.fireBelow) {
    pc.fired = true;
    pc.offers = collegeOffers(lg, rng, c);
    say(pc, `The ${PRO_TEAMS[pc.team]} fired ${c.first} ${c.last}. College schools want him: pick one on the Pro Office screen (otherwise he takes the first offer when the season starts).`);
    for (const o of pc.offers) say(pc, `${lg.teams[o.teamId - 1].school} offers ${Math.round(o.salary / 100_000) / 10}M a year.`, 'Job offers');
  }
  if (!pc.fired && (c.age >= RETIRE.forcedAge || pc.retire)) {
    pc.successors = proSuccessors(lg, rng);
    say(pc, `Coach ${c.first} ${c.last} is retiring. Pick his successor on the Pro Office screen, or go back to college with a new coach (otherwise ${pc.successors[0].first} ${pc.successors[0].last} takes over).`);
  }
}
function collegeOffers(lg: League, rng: Rng, c: Coach) {
  const pool = lg.teams.filter(t => t.id !== lg.userTeamId && t.divisionId <= 2 && t.prestige <= c.prestige + 15).sort(() => rng.next() - 0.5).slice(0, 3);
  return pool.sort((a, b) => b.prestige - a.prestige).map(t => ({ teamId: t.id, salary: hcSalary(t) }));
}
function proSuccessors(lg: League, rng: Rng) {
  const c = proCareerCoach(lg)!;
  return [
    { first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(40, 52), level: Math.max(3, Math.round(c.level * 0.6)), note: 'Your offensive coordinator. Knows the players and keeps the system.' },
    { first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(42, 55), level: Math.max(3, Math.round(c.level * 0.55)), note: 'Your defensive coordinator. Tough and well liked in the locker room.' },
    { first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(33, 39), level: 2, note: 'A young up-and-comer with decades ahead of him.' },
  ];
}
export function chooseProSuccessor(lg: League, i: number): string {
  const pc = lg.proCareer!;
  const s = pc.successors?.[i];
  const old = proCareerCoach(lg);
  if (!s || !old) return '';
  const lineage = lg.job.lineage ?? (lg.job.lineage = []);
  const startedAt = lineage.length ? lineage[lineage.length - 1].to + 1 : (lg.history[0]?.season ?? lg.season);
  lineage.push({ name: `${old.first} ${old.last}`, from: startedAt, to: lg.season, w: (old.record?.w ?? 0) + (old.proRecord?.w ?? 0), l: (old.record?.l ?? 0) + (old.proRecord?.l ?? 0), titles: (old.record?.titles ?? 0) + (old.proRecord?.titles ?? 0), pro: pc.team, coachId: old.id });
  lg.coachNames ??= {};
  lg.coachNames[old.id] = `${old.first} ${old.last}`;
  lg.coaches = lg.coaches.filter(c => c !== old);
  const rng = makeRng((lg.rngState ^ Math.imul(lg.nextIds.coach, 0x9e3779b1)) >>> 0);
  const c: Coach = { id: lg.nextIds.coach++, teamId: null, pro: pc.team, first: s.first, last: s.last, age: s.age, hometown: rng.pick(PLACES), role: 'HC', level: s.level, xp: 0, prestige: old.prestige, isUser: false, proRecord: { w: 0, l: 0, titles: 0 } };
  lg.coaches.push(c);
  lg.coachNames[c.id] = `${c.first} ${c.last}`;
  pc.coachId = c.id; pc.successors = undefined; pc.retire = false; pc.security = PC.security; pc.since = lg.season + 1;
  const text = `${old.first} ${old.last} retired. ${c.first} ${c.last} is the new head coach of the ${PRO_TEAMS[pc.team]}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [] });
  return text;
}

/** Retiring from the pros, the other way: the pro team gets a new coach and your career goes back to your old
 *  school, led by the coach who has been running it (a fresh start in college). */
export function retireToCollege(lg: League): string {
  const pc = lg.proCareer;
  const old = proCareerCoach(lg);
  if (!pc || !old) return '';
  const lineage = lg.job.lineage ?? (lg.job.lineage = []);
  const startedAt = lineage.length ? lineage[lineage.length - 1].to + 1 : (lg.history[0]?.season ?? lg.season);
  lineage.push({ name: `${old.first} ${old.last}`, from: startedAt, to: lg.season, w: (old.record?.w ?? 0) + (old.proRecord?.w ?? 0), l: (old.record?.l ?? 0) + (old.proRecord?.l ?? 0), titles: (old.record?.titles ?? 0) + (old.proRecord?.titles ?? 0), pro: pc.team, coachId: old.id });
  lg.coachNames ??= {};
  lg.coachNames[old.id] = `${old.first} ${old.last}`;
  lg.coaches = lg.coaches.filter(c => c !== old);
  lg.coaches.push(newProCoach(lg, makeRng((lg.rngState ^ old.id) >>> 0), pc.team));
  const c = userCoach(lg);
  const t = lg.teams[lg.userTeamId - 1];
  lg.proCareer = undefined;
  lg.job = { ...lg.job, security: RETIRE.successorSecurity, retire: false, successors: undefined, fired: false, offers: [], proOffer: undefined };
  t.newCoach = lg.season;
  const text = `${old.first} ${old.last} retired from the ${PRO_TEAMS[pc.team]}. Your career starts fresh in college: ${c.first} ${c.last} leads ${t.school}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [t.id] });
  return text;
}

/** Departures step: players age and grow or fade, some retire, contracts count down; then the free agent pool opens. */
export function rosterOffseason(lg: League, rng: Rng) {
  const pc = lg.proCareer;
  if (!pc) return;
  const sec = 'Your roster';
  for (const p of [...pc.roster]) {
    p.age++;
    const before = p.ovr;
    if (p.age <= 24) p.ovr = Math.min(p.pot, p.ovr + rng.int(0, 2));
    else if (p.age <= 27) p.ovr = Math.min(p.pot, p.ovr + (rng.chance(0.5) ? 1 : 0));
    else if (p.age <= 30) p.ovr -= rng.int(0, 1);
    else if (p.age <= 33) p.ovr -= rng.int(1, 3);
    else p.ovr -= rng.int(2, 5);
    p.ovr = clamp(p.ovr, 40, 99);
    if ((p.age >= PC.retireFrom && rng.chance((p.age - PC.retireFrom + 1) * 0.18)) || p.age >= PC.forcedRetire || p.ovr < 55) {
      pc.roster = pc.roster.filter(x => x !== p);
      if (before >= 72) say(pc, `${p.pos} ${p.first} ${p.last} retired at ${p.age}.`, sec);
      continue;
    }
    if (p.ovr - before >= 3) say(pc, `${p.pos} ${p.first} ${p.last} improved to ${p.ovr} OVR.`, sec);
    p.years = Math.max(0, p.years - 1);
  }
  const expiring = pc.roster.filter(p => p.years === 0);
  if (expiring.length) say(pc, `${expiring.length} contracts ran out: re-sign them on the Pro Roster screen before the season${pc.auto ? ' (your helper re-signs the ones worth keeping)' : ', or they leave'}.`, sec);
  freeAgents(pc, rng);
  refreshRating(lg);
}

/** Season start: contracts that ran out are settled, the helper fills the roster, and every spot has a starter. */
export function rosterSeasonStart(lg: League, rng: Rng) {
  const pc = lg.proCareer;
  if (!pc) return;
  for (const p of pc.roster.filter(x => x.years === 0)) {
    const d = depth(pc)[p.pos];
    const worth = d.indexOf(p) <= PC.slots[p.pos] && p.age < 34;
    if (pc.auto && worth && resignAsk(p) - p.salary <= capRoom(pc)) resignPlayer(lg, p.id);
    else { pc.roster = pc.roster.filter(x => x !== p); say(pc, `${p.pos} ${p.first} ${p.last} left as a free agent.`); }
  }
  if (pc.auto) autoSign(lg);
  // nobody may play short: sign a minimum-salary player for any empty starting spot
  for (const s of SLOTS) while (depth(pc)[s].length < PC.slots[s]) pc.roster.push({ ...genPlayer(pc, rng, s, rng.int(58, 64), rng.int(24, 30)), salary: PC.minSalary, years: 1 });
  pc.fa = [];
  pc.offers = undefined; pc.fired = false;
  refreshRating(lg);
}
/** The helper signs the free agents that improve a starting spot most for the money. */
export function autoSign(lg: League): string[] {
  const pc = lg.proCareer!;
  const out: string[] = [];
  for (let guard = 0; guard < 12; guard++) {
    const d = depth(pc);
    let best: ProPlayer | null = null, bestV = 0;
    for (const p of pc.fa) {
      if (p.salary > capRoom(pc) - PC.minSalary * 2 || pc.roster.length >= PC.rosterMax) continue;
      const n = PC.slots[p.pos];
      const weakest = d[p.pos][n - 1]?.ovr ?? 50;
      const gain = (p.ovr - weakest) * (PC.weight[p.pos] ?? 1) + (d[p.pos].length < n + (p.pos === 'K' || p.pos === 'P' ? 0 : 1) ? 4 : 0);
      const v = gain / (1 + p.salary / 10_000_000);
      if (gain > 0 && v > bestV) { bestV = v; best = p; }
    }
    if (!best) break;
    const msg = signFreeAgent(lg, best.id);
    out.push(msg);
    say(pc, msg, 'Free agency');
  }
  return out;
}

/* ---------------- moving between college and the pros ---------------- */

/** Coach mode: your coach takes the pro job and your career follows him. Your old school gets a caretaker coach and runs itself. */
export function startProCareer(lg: League, team: number, salary: number): string {
  const me = userCoach(lg);
  const school = lg.teams[lg.userTeamId - 1];
  const interim = proCoach(lg, team);
  if (interim && interim !== me) lg.coaches = lg.coaches.filter(c => c !== interim);
  me.pro = team;
  me.proRecord = { w: me.proRecord?.w ?? 0, l: me.proRecord?.l ?? 0, titles: me.proRecord?.titles ?? 0, from: school.school };
  lg.job.proOffer = undefined;
  // the caretaker: your best successor candidate takes the school (a hidden "you" so every college system keeps working)
  lg.job.successors = successorCandidates(lg);
  const lineageBefore = lg.job.lineage?.length ?? 0;
  chooseSuccessor(lg, 0);
  if (lg.job.lineage) lg.job.lineage.length = lineageBefore;
  lg.news.pop(); // chooseSuccessor's news line; ours follows
  me.isUser = false;
  lg.staffAuto = true;
  lg.practice.auto = true; lg.practice.autoSkill = true;
  if (lg.finance) lg.finance.auto = true;
  lg.recruiting.auto = true;
  if (lg.story) lg.story.auto = true;
  if (lg.academy) lg.academy.auto = true;
  const rng = makeRng((lg.rngState ^ Math.imul(team + 1, 0x85ebca6b)) >>> 0);
  const pc: ProCareer = { team, coachId: me.id, since: lg.season + 1, roster: [], fa: [], nextId: 1, plan: 'auto', auto: true, board: [], security: PC.security, salary, log: [] };
  lg.proCareer = pc;
  startingRoster(pc, rng, lg.pro!.teams[team].rating);
  if (lg.phase === 'offseason' && lg.offStep >= 2) freeAgents(pc, rng);
  refreshRating(lg);
  const text = `${me.first} ${me.last} left ${school.school} to become head coach of the ${PRO_TEAMS[team]}. Your career follows him to the pros.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [school.id] });
  return text;
}

/** Fired by the pro team: take a college job and your career goes back to college. */
export function returnToCollege(lg: League, teamId: number): string {
  const pc = lg.proCareer;
  const c = proCareerCoach(lg);
  const o = pc?.offers?.find(x => x.teamId === teamId);
  if (!pc || !c || !o) return 'That offer is gone.';
  const caretaker = userCoach(lg);
  lg.coaches = lg.coaches.filter(x => x !== caretaker);
  lg.coaches.push(newProCoach(lg, makeRng((lg.rngState ^ c.id) >>> 0), pc.team));
  c.pro = undefined; c.isUser = true;
  lg.userCoachId = c.id;
  lg.job.offers = [o];
  lg.job.fired = false; lg.job.successors = undefined; lg.job.retire = false;
  lg.proCareer = undefined;
  return acceptJob(lg, teamId);
}

/** a pro team (other than yours) is your division rival? */
export const sameDivision = (a: number, b: number) => proDivOf(a) === proDivOf(b);
export const proWeeks = PRO.weeks;
