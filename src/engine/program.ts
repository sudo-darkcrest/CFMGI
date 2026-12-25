// Running the program: money, facilities, the athletic director's
// expectations, the yearly goal, job security, the head coach's own levels
// and perks, and the coaching carousel every offseason.

import { rivalrySecurity } from './rivalry';
import { judgeBonusGoals, makeBonusGoals } from './bonusGoals';
import { openTalks } from './contract';
import { acceptStaffTalk, autoStaffTalks, closeStaffTalk, openPoachTalk, openStaffTalk, resolveStaffTalks, staffPayCap, staffTalk } from './staffTalks';
import { BONUS_GOALS, TALKS,
  COACH, CPU_ROLES, PARITY, DIVISIONS, FACILITY, FACILITY_INFO, FINANCE, HC_BACKGROUND_PERK, HC_PERKS, JOB, STAFF, STAFF_ORDER, STAFF_ROLES,
  DONATIONS, DONATION_EVENTS,
} from '../data/balance';
import { FIRST_NAMES, LAST_NAMES, PLACES } from '../data/names';
import { lifeBonus, payday } from './lifestyle';
import { clamp, makeRng, type Rng } from './rng';
import { askingSalary, canHire, genStaff, invalidateStaff, refreshMarket, staffIn, staffOfTeam, staffPayroll, staffPool, staffXp } from './staff';
import { fmtMoney, teamRatings } from './team';
import { postseasonPayout } from './postseason';
import type { Coach, Facilities, Goal, Job, League, Team, TeamRecord } from './types';

const userTeam = (lg: League) => lg.teams[lg.userTeamId - 1];
export const userCoach = (lg: League) => lg.coaches.find(c => c.id === lg.userCoachId)!;
const hcOf = (lg: League, teamId: number) => lg.coaches.find(c => c.teamId === teamId && c.role === 'HC');

/* ---------------- new league / new save setup ---------------- */

export function emptyJob(lg: League): Job {
  return { security: JOB.start, expectedWins: 6, goal: null, goalOptions: [], contractYears: JOB.contractYears, salary: hcSalary(userTeam(lg)), offers: [], tree: [] };
}
export const hcSalary = (t: Team) => Math.round(t.budget * FINANCE.hcSalaryShare / 10_000) * 10_000;

export function emptyFinance(t: Team) {
  return { cash: Math.round(t.budget * FINANCE.startingCashShare / 10_000) * 10_000, rev: {}, exp: {}, history: [] };
}

/** Give the user's coach his background perk and the perk fields. */
export function setupUserCoach(lg: League) {
  const c = userCoach(lg);
  c.perks ??= {};
  c.perkPts ??= 0;
  c.record ??= { w: 0, l: 0, titles: 0 };
  const bg = c.background ? HC_BACKGROUND_PERK[c.background] : undefined;
  if (bg && !c.perks[bg]) c.perks[bg] = 1;
}

/* ---------------- the season's expectations ---------------- */

/** Wins the athletic director expects, from how your roster compares with your conference. */
export function expectedWins(lg: League, t = userTeam(lg)): number {
  const conf = lg.conferences[t.conferenceId - 1];
  const ovrs = conf.teamIds.map(id => teamRatings(lg, lg.teams[id - 1]).ovr);
  const avg = ovrs.reduce((a, b) => a + b, 0) / ovrs.length;
  const mine = teamRatings(lg, t).ovr;
  return Math.round(clamp(6 + (mine - avg) / 2.5 + (t.prestige - 50) / 40, 2, 11));
}

export function goalOptions(lg: League, exp: number): Goal[] {
  const t = userTeam(lg);
  const div = DIVISIONS[t.divisionId - 1];
  const strong = exp >= 9;
  const opts: Goal[] = [
    { id: 'wins', kind: 'wins', target: Math.min(12, exp + 1), text: `Win at least ${Math.min(12, exp + 1)} games` },
    strong
      ? { id: 'conf', kind: 'conf', target: 1, text: 'Win the conference championship' }
      : { id: 'rank', kind: 'rank', target: 25, text: `Finish ranked in the ${div.name} Top 25` },
    { id: 'class', kind: 'class', target: strong ? 10 : 30, text: `Sign a top-${strong ? 10 : 30} recruiting class` },
  ];
  if (strong && exp >= 10) opts.push({ id: 'champ', kind: 'champ', target: 1, text: `Finish No. 1 in ${div.name}` });
  return opts;
}

/** Start-of-season setup: expectations, goal choices, a booster request and a fresh ledger. */
export function seasonStartProgram(lg: League, rng: Rng) {
  const t = userTeam(lg);
  const job = lg.job;
  job.expectedWins = expectedWins(lg, t);
  job.goalOptions = goalOptions(lg, job.expectedWins);
  job.goal = job.goalOptions[0];
  job.bonusGoals = makeBonusGoals(lg, job.expectedWins, job.goalOptions);
  job.offers = [];
  job.fired = false;
  lg.finance.rev = {};
  lg.finance.exp = {};
  lg.finance.gifts = [];
  const amount = Math.round(t.budget * rng.int(4, 9) / 100 / 10_000) * 10_000;
  const rival = t.rivals.find(id => lg.games.some(g => g.kind === 'regular' && (g.home === id || g.away === id) && (g.home === t.id || g.away === t.id)));
  const pick = rng.int(0, 2);
  lg.finance.booster = rival && pick === 0
    ? { kind: 'rival', target: rival, amount, text: `Beat ${lg.teams[rival - 1].school}` }
    : pick === 1
      ? { kind: 'conf', target: 1, amount, text: 'Win the conference' }
      : { kind: 'wins', target: Math.min(12, job.expectedWins + 2), amount, text: `Win ${Math.min(12, job.expectedWins + 2)} games` };
}

/* ---------------- money ---------------- */

function add(rec: Record<string, number>, k: string, v: number) { rec[k] = Math.round((rec[k] ?? 0) + v); }
function earn(lg: League, k: string, v: number) { add(lg.finance.rev, k, v); lg.finance.cash += Math.round(v); }
export function spend(lg: League, k: string, v: number) { add(lg.finance.exp, k, v); lg.finance.cash -= Math.round(v); }

/** How full the stadium gets (0.3-1). */
export function attendance(lg: League, rec: TeamRecord | undefined, t = userTeam(lg)): number {
  const wp = rec && rec.w + rec.l ? rec.w / (rec.w + rec.l) : 0.5;
  return clamp(0.55 + t.prestige / 300 + t.fanBase / 500 + (wp - 0.5) * 0.4 + (t.facilities.stadium - 5) / 40, 0.3, 1);
}

/** Yearly costs, shown on the Finances screen and charged a little each week. */
export function yearlyCosts(lg: League, t = userTeam(lg)): Record<string, number> {
  const levels = Object.values(t.facilities).reduce((a, b) => a + b, 0);
  return {
    'Staff salaries': staffPayroll(lg, t.id),
    'Head coach salary': lg.job.salary,
    Scholarships: Math.round(t.budget * FINANCE.scholarships),
    'Facility upkeep': Math.round(t.budget * FINANCE.upkeepPerLevel * levels),
    Operations: Math.round(t.budget * FINANCE.operations),
  };
}

const conferenceTvScale = (lg: League, t: Team) => {
  const confs = lg.conferences.filter(c => c.divisionId === t.divisionId);
  const top = Math.max(...confs.map(c => c.tvDeal));
  return top ? 0.7 + 0.3 * lg.conferences[t.conferenceId - 1].tvDeal / top : 1;
};

/** One week of money for the user's school (called after the week's games). */
/** What the booster club pays if this goal is met. */
export const goalReward = (lg: League, goal: Goal) => Math.round(userTeam(lg).budget * (DONATIONS.goalReward[goal.kind] ?? 0.03) / 10_000) * 10_000;

/** Maybe a random gift this week (more likely after a win, much more after beating a rival). */
function giftWeek(lg: League, rng: Rng, week: number, won: boolean | null, rivalWin: boolean) {
  const t = userTeam(lg);
  const chance = DONATIONS.eventChance + (won ? DONATIONS.winBonus : 0) + (rivalWin ? DONATIONS.rivalBonus : 0);
  if (!rng.chance(chance)) return;
  const pool = DONATION_EVENTS.filter(e => (!e.when || (e.when === 'win' ? won : rivalWin)) && t.prestige >= (e.minPrestige ?? 0));
  if (rivalWin && pool.some(e => e.when === 'rival')) pool.splice(0, pool.length, ...pool.filter(e => e.when === 'rival'));
  let r = rng.next() * pool.reduce((a, e) => a + e.weight, 0);
  const e = pool.find(x => (r -= x.weight) < 0) ?? pool[0];
  if (!e) return;
  const amount = Math.max(10_000, Math.round(t.budget * (e.lo + rng.next() * (e.hi - e.lo)) / 10_000) * 10_000);
  earn(lg, e.cat, amount);
  const text = e.text.replace('{a}', fmtMoney(amount));
  (lg.finance.gifts ??= []).push({ week, text, amount });
  lg.news.push({ season: lg.season, week, text: `💰 ${text}`, teamIds: [t.id] });
}

export function weeklyFinance(lg: League, week: number, recs: Map<number, TeamRecord>, pointsSpent: number, rng?: Rng) {
  const t = userTeam(lg);
  const g = lg.games.find(x => x.week === week && x.played && x.home === t.id && !x.neutral);
  if (g && week <= 14) earn(lg, 'Tickets', t.budget * FINANCE.tickets / 6 * attendance(lg, recs.get(t.id), t));
  const post = lg.games.find(x => x.week === week && x.played && (x.kind === 'bowl' || x.kind === 'playoff') && (x.home === t.id || x.away === t.id));
  if (post) earn(lg, 'Bowls and playoffs', postseasonPayout(lg, post));
  if (week <= 14) {
    earn(lg, 'TV deal', t.budget * FINANCE.tv / 14 * conferenceTvScale(lg, t));
    earn(lg, 'Merchandise', t.budget * FINANCE.merch / 14 * (0.5 + t.prestige / 100));
    payday(lg);
    earn(lg, 'University support', t.budget * FINANCE.universitySupport / 14 * (1 - t.prestige / 100));
    for (const [k, v] of Object.entries(yearlyCosts(lg, t))) spend(lg, k, v / 14);
  }
  if (pointsSpent > 0) spend(lg, 'Recruiting travel', pointsSpent * FINANCE.recruitingPerPoint * t.budget);
  // random gifts during the regular season
  if (rng && week <= 13) {
    const mine = lg.games.find(x => x.week === week && x.played && (x.home === t.id || x.away === t.id));
    const won = mine ? (mine.home === t.id) === (mine.home_box!.pts > mine.away_box!.pts) : null;
    const opp = mine ? (mine.home === t.id ? mine.away : mine.home) : 0;
    giftWeek(lg, rng, week, won, !!won && t.rivals.includes(opp));
  }
  // the booster's challenge
  const b = lg.finance.booster, rec = recs.get(t.id);
  if (b && !b.done && rec) {
    const won = (id: number) => lg.games.some(x => x.played && (x.home === id || x.away === id) && (x.home === t.id || x.away === t.id)
      && ((x.home === t.id) === (x.home_box!.pts > x.away_box!.pts)));
    const confWon = lg.games.some(x => x.kind === 'confChamp' && x.played && (x.home === t.id ? x.home_box!.pts > x.away_box!.pts : x.away === t.id && x.away_box!.pts > x.home_box!.pts));
    if ((b.kind === 'rival' && won(b.target)) || (b.kind === 'wins' && rec.w >= b.target) || (b.kind === 'conf' && confWon)) {
      b.done = true;
      earn(lg, 'Boosters', b.amount);
      lg.news.push({ season: lg.season, week, text: `A booster kept his promise: ${fmtMoney(b.amount)} for your program (${b.text.toLowerCase()}).`, teamIds: [t.id] });
    }
  }
  progressBuild(lg, 1);
}

/* ---------------- facilities ---------------- */

export function upgradeCost(lg: League, fac: keyof Facilities, t = userTeam(lg)): number {
  const to = t.facilities[fac] + 1;
  const pb = lg.coaches.find(c => c.id === lg.userCoachId)?.perks?.programBuilder ?? 0;
  return Math.round(t.budget * FACILITY.costShare * to ** FACILITY.costExp * (1 - pb * FACILITY.programBuilderDiscount) / 10_000) * 10_000;
}
export const buildWeeks = (toLevel: number) => FACILITY.weeksBase + toLevel;

export function upgradeBlocked(lg: League, fac: keyof Facilities): string {
  const t = userTeam(lg);
  if (lg.build) return `Your ${FACILITY_INFO[lg.build.fac].name.toLowerCase()} is still being built.`;
  if (t.facilities[fac] >= FACILITY.maxLevel) return 'Already top of the line.';
  if (lg.finance.cash < upgradeCost(lg, fac)) return 'Not enough money in the bank.';
  return '';
}

export function startUpgrade(lg: League, fac: keyof Facilities): string {
  const why = upgradeBlocked(lg, fac);
  if (why) return why;
  const t = userTeam(lg);
  const cost = upgradeCost(lg, fac);
  spend(lg, 'Construction', cost);
  lg.build = { fac, toLevel: t.facilities[fac] + 1, weeksLeft: buildWeeks(t.facilities[fac] + 1), cost };
  return `Construction started: ${FACILITY_INFO[fac].name} to level ${lg.build.toLevel}, ${lg.build.weeksLeft} weeks.`;
}

/** Move construction forward. Returns a line when it finishes. */
export function progressBuild(lg: League, weeks: number): string | null {
  const b = lg.build;
  if (!b) return null;
  b.weeksLeft -= weeks;
  if (b.weeksLeft > 0) return null;
  const t = userTeam(lg);
  t.facilities[b.fac as keyof Facilities] = b.toLevel;
  if (b.fac === 'stadium') t.stadiumCapacity = Math.round(t.stadiumCapacity * 1.06 / 500) * 500;
  delete lg.build;
  const text = `Construction finished: your ${FACILITY_INFO[b.fac].name.toLowerCase()} is now level ${b.toLevel}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [t.id] });
  return text;
}

/** Auto helper: start the best-value upgrade when there's money to spare. */
export function autoBuild(lg: League): string | null {
  if (lg.build) return null;
  const t = userTeam(lg);
  const reserve = t.budget * 0.08;
  const order: (keyof Facilities)[] = ['practice', 'weightRoom', 'recruitingLounge', 'training', 'film', 'locker', 'nutrition', 'dorms', 'stadium', 'academic'];
  const best = order.filter(f => !upgradeBlocked(lg, f) && lg.finance.cash - upgradeCost(lg, f) >= reserve).sort((a, b) => t.facilities[a] - t.facilities[b])[0];
  return best ? startUpgrade(lg, best) : null;
}

/* ---------------- the head coach ---------------- */

export const coachXpNext = (level: number) => COACH.xpBase + level * COACH.xpPerLevel;

export function coachXp(lg: League, xp: number) {
  const c = userCoach(lg);
  c.xp += Math.round(xp * (1 + lifeBonus(lg, c, 'xp')));
  while (c.xp >= coachXpNext(c.level)) {
    c.xp -= coachXpNext(c.level);
    c.level++;
    c.perkPts = (c.perkPts ?? 0) + COACH.pointsPerLevel;
  }
  if (lg.staffAuto) autoCoachPerks(lg);
}

/** Why the coach can't raise this perk now ('' = he can). */
export function coachPerkBlocked(lg: League, id: string): string {
  return perkBlockedFor(userCoach(lg), id);
}

function perkBlockedFor(c: Coach, id: string): string {
  const rank = c.perks?.[id] ?? 0;
  if (!HC_PERKS[id]) return 'No such perk.';
  if (rank >= COACH.maxPerkRank) return 'Maxed out.';
  if (c.level < COACH.rankLevel[rank]) return `Rank ${rank + 1} needs coach level ${COACH.rankLevel[rank]}.`;
  if ((c.perkPts ?? 0) < COACH.rankCost[rank]) return `Rank ${rank + 1} costs ${COACH.rankCost[rank]} points.`;
  return '';
}

export function buyCoachPerk(lg: League, id: string): boolean {
  if (coachPerkBlocked(lg, id)) return false;
  const c = userCoach(lg);
  c.perks ??= {};
  const rank = c.perks[id] ?? 0;
  c.perkPts = (c.perkPts ?? 0) - COACH.rankCost[rank];
  c.perks[id] = rank + 1;
  return true;
}

function autoCoachPerks(lg: League) {
  const c = userCoach(lg);
  const bg = c.background ? HC_BACKGROUND_PERK[c.background] : 'tactician';
  for (let guard = 0; guard < 60 && (c.perkPts ?? 0) > 0; guard++) {
    const ids = Object.keys(HC_PERKS).filter(k => !coachPerkBlocked(lg, k));
    // the background perk first, then the cheapest / lowest-ranked
    const pick = ids.find(k => k === bg) ?? ids.sort((a, b) => (c.perks?.[a] ?? 0) - (c.perks?.[b] ?? 0))[0];
    if (!pick || !buyCoachPerk(lg, pick)) break;
  }
}

/** A computer head coach earns XP, levels up and spends perk points (game-day and recruiting perks first). */
export function cpuCoachGrow(c: Coach, xp: number) {
  c.xp = (c.xp ?? 0) + xp;
  while (c.xp >= coachXpNext(c.level)) {
    c.xp -= coachXpNext(c.level);
    c.level++;
    c.perkPts = (c.perkPts ?? 0) + COACH.pointsPerLevel;
  }
  for (let guard = 0; guard < 60 && (c.perkPts ?? 0) > 0; guard++) {
    const pick = CPU_PERK_ORDER.filter(k => !perkBlockedFor(c, k)).sort((a, b) => (c.perks?.[a] ?? 0) - (c.perks?.[b] ?? 0))[0];
    if (!pick) break;
    c.perks ??= {};
    const rank = c.perks[pick] ?? 0;
    c.perkPts = (c.perkPts ?? 0) - COACH.rankCost[rank];
    c.perks[pick] = rank + 1;
  }
}
const CPU_PERK_ORDER = ['tactician', 'recruiter', 'closer', 'motivator', 'culture', 'portalPro', 'mentor', 'scout', 'programBuilder', 'negotiator', 'media'];

/* ---------------- end of season: the review ---------------- */

export interface ReviewResult { lines: string[]; money: string[]; fired: boolean }

function goalMet(_lg: League, goal: Goal, rec: TeamRecord, confChamp: boolean, rank: number | null, classRank: number | null): boolean {
  switch (goal.kind) {
    case 'wins': return rec.w >= goal.target;
    case 'conf': return confChamp;
    case 'rank': return rank !== null && rank <= goal.target;
    case 'champ': return rank === 1;
    case 'class': return classRank !== null && classRank <= goal.target;
  }
}

/** The athletic director's verdict on the season. Runs once, at the start of the offseason. */
export function seasonReview(lg: League, rng: Rng, rec: TeamRecord, confChamp: boolean, rank: number | null, classRank: number | null): ReviewResult {
  const t = userTeam(lg), job = lg.job, c = userCoach(lg);
  const lines: string[] = [], money: string[] = [];
  // while your coach is in the pros the caretaker can't be fired
  const program = lg.settings.careerMode === 'program' || !!lg.proCareer;
  // donors and postseason bonuses
  const wp = rec.w + rec.l ? rec.w / (rec.w + rec.l) : 0.5;
  const pb = c.perks?.programBuilder ?? 0;
  earn(lg, 'Donors', t.budget * FINANCE.donors * (0.6 + wp * 0.6 + t.fanBase / 250 - 0.2) * (1 + pb * 0.05 + lifeBonus(lg, c, 'donors')));
  if (confChamp) earn(lg, 'Postseason bonus', t.budget * FINANCE.confTitleBonus);
  if (rank && rank <= 10) earn(lg, 'Postseason bonus', t.budget * FINANCE.top10Bonus);
  if (rank === 1) earn(lg, 'Postseason bonus', t.budget * FINANCE.no1Bonus);
  // booster club dues, grants and the season-goal reward
  const dues = Math.round(t.budget * DONATIONS.boosterClub * (0.4 + t.fanBase / 100) * (0.5 + job.security / 100) / 10_000) * 10_000;
  earn(lg, 'Booster club', dues);
  money.push(`Booster club dues: ${fmtMoney(dues)}.`);
  const grant = Math.round(t.budget * DONATIONS.grantPerAcademicLevel * t.facilities.academic / 10_000) * 10_000;
  const med = t.facilities.training >= DONATIONS.medGrantLevel ? Math.round(t.budget * DONATIONS.medGrant / 10_000) * 10_000 : 0;
  if (grant + med > 0) { earn(lg, 'Grants', grant + med); money.push(`Grants: ${fmtMoney(grant)} academic${med ? ` and ${fmtMoney(med)} sports medicine research` : ''}.`); }
  const goalHit = job.goal ? goalMet(lg, job.goal, rec, confChamp, rank, classRank) : false;
  if (job.goal && goalHit) {
    const reward = goalReward(lg, job.goal);
    earn(lg, 'Goal reward', reward);
    money.push(`The booster club paid ${fmtMoney(reward)} for meeting your season goal.`);
  }
  // bonus goals: rewards only, never a penalty
  const bonusMet = judgeBonusGoals(lg, rec, rank, classRank);
  for (const g of bonusMet) earn(lg, 'Bonus goals', g.reward);
  if (bonusMet.length) money.push(`Bonus goals met (${bonusMet.length} of ${job.bonusGoals!.length}): the booster club paid ${fmtMoney(bonusMet.reduce((a, g) => a + g.reward, 0))}.`);
  const rev = Object.values(lg.finance.rev).reduce((a, b) => a + b, 0);
  const exp = Object.values(lg.finance.exp).reduce((a, b) => a + b, 0);
  lg.finance.history.push({ season: lg.season, rev, exp, cash: lg.finance.cash });
  if (lg.finance.history.length > 50) lg.finance.history.shift();
  money.push(`Revenue ${fmtMoney(rev)}, expenses ${fmtMoney(exp)}: ${rev >= exp ? 'a profit' : 'a loss'} of ${fmtMoney(Math.abs(rev - exp))}.`);
  // big surpluses go back to the university (other sports, buildings), so money stays meaningful
  const cap = t.budget * FINANCE.cashCapShare;
  if (lg.finance.cash > cap && t.savingForMove) money.push('You are saving to move up a division, so the university left your surplus alone.');
  else if (lg.finance.cash > cap) {
    const take = Math.round((lg.finance.cash - cap) * FINANCE.sweepShare);
    lg.finance.cash -= take;
    money.push(`The university took ${fmtMoney(take)} of your surplus for other sports. You keep ${fmtMoney(lg.finance.cash)}.`);
  }
  money.push(`Money in the bank: ${lg.finance.cash < 0 ? '-' : ''}${fmtMoney(Math.abs(lg.finance.cash))}.`);

  // job security
  let delta = (rec.w - job.expectedWins) * JOB.perWin;
  lines.push(`You went ${rec.w}-${rec.l}. The athletic director expected ${job.expectedWins} wins (${delta >= 0 ? '+' : ''}${delta}).`);
  const met = goalHit;
  if (job.goal) {
    delta += met ? JOB.goalMet : -JOB.goalMissed;
    lines.push(`Season goal "${job.goal.text}": ${met ? `met (+${JOB.goalMet}).` : `missed (-${JOB.goalMissed}).`}`);
  }
  if (confChamp) { delta += JOB.confTitle; lines.push(`Conference champions (+${JOB.confTitle}).`); }
  const rival = rivalrySecurity(lg);
  if (rival) { delta += rival.delta; lines.push(rival.text); }
  for (const g of bonusMet) { delta += BONUS_GOALS.security; lines.push(`Bonus goal "${g.text}": met (+${BONUS_GOALS.security}).`); }
  if (bonusMet.length) coachXp(lg, BONUS_GOALS.xp * bonusMet.length);
  const media = c.perks?.media ?? 0;
  if (media) { delta += media; lines.push(`Media Darling: the press loves you (+${media}).`); }
  const lifeSec = Math.round(lifeBonus(lg, c, 'security'));
  if (lifeSec) { delta += lifeSec; lines.push(`Your house, wardrobe and media work (+${lifeSec}).`); }
  // money trouble only counts against you if it happened on your watch
  const lost = exp - rev;
  const firstYear = t.newCoach != null && t.newCoach >= lg.season - 1;
  if (lg.finance.cash < 0) {
    if (firstYear) lines.push('The program is in the red, but it\'s your first season here, so nobody blames you.');
    else if (lost > t.budget * FINANCE.deficitLossShare) { delta -= JOB.deficit; lines.push(`The program lost ${fmtMoney(lost)} this season and is in the red (-${JOB.deficit}).`); }
    else lines.push('The program is still in the red, but you kept the losses small (no penalty).');
  }
  job.security = Math.round(clamp(job.security + delta, 0, 100));
  lines.push(`${program ? 'Fan and booster confidence' : 'Job security'} is now ${job.security}/100.`);

  // coach growth
  c.record ??= { w: 0, l: 0, titles: 0 };
  c.record.w += rec.w; c.record.l += rec.l; if (confChamp) { c.record.titles++; c.perkPts = (c.perkPts ?? 0) + COACH.pointsPerTitle; }
  c.prestige = Math.round(clamp(c.prestige + (rec.w - job.expectedWins) * 1.5 + (confChamp ? 4 : 0) + (met ? 2 : -1) + (rank && rank <= 10 ? 3 : 0), 1, 100));
  coachXp(lg, COACH.xpSeason + (met ? COACH.xpGoal : 0) + (confChamp ? COACH.xpTitle : 0));
  lines.push(`Your coaching prestige is ${c.prestige}. Coach level ${c.level}.`);
  for (const s of staffOfTeam(lg, t.id)) staffXp(lg, s, (confChamp ? STAFF.xpTitle : 0) + (met ? STAFF.xpTitle / 2 : 0), lg.staffAuto);

  // contract
  job.contractYears--;
  let fired = false;
  let talksPending: '' | 'extension' | 'expiring' = '';
  job.talks = undefined;
  if (!program && job.security < JOB.fireBelow) {
    fired = true;
    lines.push('You have been FIRED. Pick a new school from your job offers before the new season.');
  } else if (!program && job.security >= JOB.extendAbove && job.contractYears <= 2 && job.contractYears > 0) {
    talksPending = 'extension';
    lines.push(`The school wants to extend your contract (${job.contractYears} year${job.contractYears === 1 ? '' : 's'} left). Negotiate on the Job screen.`);
  } else if (job.contractYears <= 0) {
    if (!program && job.security < TALKS.keepAbove) {
      fired = true;
      lines.push('Your contract ran out and the school chose not to renew it. Pick a new school from your job offers.');
    } else if (!program) {
      talksPending = 'expiring';
      lines.push('Your contract ran out and the school wants to keep you. Negotiate a new deal on the Job screen (if you do nothing, you sign its offer when the season starts).');
    } else {
      job.contractYears = 3;
      lines.push('Your contract was renewed for 3 more years.');
    }
  } else lines.push(`${job.contractYears} year${job.contractYears === 1 ? '' : 's'} left on your contract.`);
  if (program) job.contractYears = Math.max(job.contractYears, 3);
  job.fired = fired;
  job.review = [...lines, ...money];
  job.offers = program ? [] : jobOffers(lg, rng, fired);
  // other schools' interest is leverage in the talks
  if (talksPending) openTalks(lg, talksPending === 'expiring');
  return { lines, money, fired };
}

/** Schools that want you. Fired coaches get offers from weaker schools; winners from better ones. */
export function jobOffers(lg: League, rng: Rng, fired: boolean): Job['offers'] {
  const t = userTeam(lg), c = userCoach(lg), job = lg.job;
  if (!fired && job.security < JOB.offerAbove) return [];
  const pool = lg.teams.filter(x => x.id !== t.id && (fired
    ? x.prestige <= Math.max(15, c.prestige) && x.prestige >= c.prestige - 30
    : x.prestige > t.prestige + 3 && x.prestige <= c.prestige + 20));
  const n = fired ? 3 : rng.int(0, 2) + (job.security >= 85 ? 1 : 0);
  const out: Job['offers'] = [];
  for (let i = 0; i < n && pool.length; i++) {
    const x = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    out.push({ teamId: x.id, salary: hcSalary(x) });
  }
  return out.sort((a, b) => lg.teams[b.teamId - 1].prestige - lg.teams[a.teamId - 1].prestige);
}

/** Take a job offer: your coach moves, the old school hires someone new, and you start fresh there. */
export function acceptJob(lg: League, teamId: number): string {
  const offer = lg.job.offers.find(o => o.teamId === teamId);
  if (!offer) return 'That offer is gone.';
  const old = userTeam(lg);
  const me = userCoach(lg);
  const displaced = hcOf(lg, teamId);
  if (displaced) displaced.teamId = old.id; // the two schools swap head coaches
  else lg.coaches.push(newCoach(lg, old.id, old.prestige));
  me.teamId = teamId;
  lg.userTeamId = teamId;
  const t = userTeam(lg);
  t.newCoach = lg.season; old.newCoach = lg.season;
  lg.job = { ...emptyJob(lg), tree: lg.job.tree, salary: offer.salary };
  lg.job.expectedWins = expectedWins(lg, t);
  lg.finance = emptyFinance(t);
  lg.build = undefined;
  lg.staffOffers = [];
  lg.staffTalks = [];
  // the recruiting board starts over at the new school
  lg.recruiting.board = [];
  if (lg.staffAuto) autoFillStaff(lg);
  invalidateStaff();
  const text = `${me.first} ${me.last} is the new head coach at ${t.school}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [t.id, old.id] });
  return text;
}

function newCoach(lg: League, teamId: number | null, prestige: number, from?: { first: string; last: string; age: number }): Coach {
  const rng = makeRng((lg.rngState ^ Math.imul(lg.nextIds.coach, 2654435761)) >>> 0);
  return {
    id: lg.nextIds.coach++, teamId, first: from?.first ?? rng.pick(FIRST_NAMES), last: from?.last ?? rng.pick(LAST_NAMES), age: from?.age ?? rng.int(34, 55),
    hometown: rng.pick(PLACES), role: 'HC', level: clamp(Math.round(prestige / 10), 1, 10), xp: 0, prestige: Math.round(clamp(prestige, 1, 100)), isUser: false,
  };
}

/* ---------------- staff upkeep ---------------- */

/** Auto helper: hire the best affordable person for every empty role. */
export function autoFillStaff(lg: League): string[] {
  const out: string[] = [];
  const t = userTeam(lg);
  for (const role of STAFF_ORDER) {
    const def = STAFF_ROLES[role];
    while (staffIn(lg, t.id, role).length < def.count) {
      const room = staffPool(lg, t) - staffPayroll(lg, t.id);
      const keys = def.keys;
      const pick = lg.staff.filter(s => s.teamId === null && s.role === role && askingSalary(s, t.divisionId) <= room && !canHire(lg, s))
        .sort((a, b) => keys.reduce((x, k) => x + b.r[k], 0) - keys.reduce((x, k) => x + a.r[k], 0))[0];
      if (!pick) break;
      pick.teamId = t.id; pick.salary = askingSalary(pick, t.divisionId); pick.years = 3;
      pick.history.push({ season: lg.season, teamId: t.id, role });
      invalidateStaff();
      out.push(`Hired ${def.name.toLowerCase()} ${pick.first} ${pick.last}.`);
    }
  }
  return out;
}

/** Match an offer for one of your staff (pay him more) or let him go. */
export function answerStaffOffer(lg: League, staffId: number, match: boolean): string {
  const i = lg.staffOffers.findIndex(o => o.staffId === staffId);
  if (i < 0) return '';
  const o = lg.staffOffers[i];
  const s = lg.staff.find(x => x.id === staffId);
  // nobody turns down a head coaching job; any other offer can be matched
  if (s && match && !o.hc) return acceptStaffTalk(lg, staffId);
  lg.staffOffers.splice(i, 1);
  closeStaffTalk(lg, staffId);
  if (!s) return '';
  return leave(lg, s, o);
}

function leave(lg: League, s: import('./types').Staff, o: League['staffOffers'][number], prefix = ''): string {
  const to = lg.teams[o.teamId - 1];
  const from = s.teamId;
  closeStaffTalk(lg, s.id);
  if (o.hc) {
    // a former assistant becomes a head coach: he joins your coaching tree
    const prev = hcOf(lg, to.id);
    if (prev) prev.teamId = null;
    lg.coaches.push(newCoach(lg, to.id, Math.max(30, to.prestige - 5), { first: s.first, last: s.last, age: s.age }));
    lg.staff = lg.staff.filter(x => x.id !== s.id);
    if (from === lg.userTeamId) lg.job.tree.push({ name: `${s.first} ${s.last}`, teamId: to.id, season: lg.season, from: STAFF_ROLES[s.role].name });
  } else {
    // he takes the job; whoever had it there goes to the market
    for (const x of staffIn(lg, to.id, s.role)) x.teamId = null;
    s.teamId = to.id; s.salary = o.salary; s.years = 3;
    s.history.push({ season: lg.season, teamId: to.id, role: s.role });
  }
  invalidateStaff();
  return `${prefix ? `${prefix} ` : ''}${s.first} ${s.last} leaves for ${to.school}${o.hc ? ' as head coach and joins your coaching tree' : ''}.`;
}

/* ---------------- the coaching carousel (offseason step 1) ---------------- */

/** Offers you didn't answer by the next offseason step: the staffer takes the job. */
export function resolveStaffOffers(lg: League): string[] {
  const out = resolveStaffTalks(lg);
  for (const o of [...lg.staffOffers]) { const s = lg.staff.find(x => x.id === o.staffId); if (s) out.push(leave(lg, s, o)); }
  lg.staffOffers = [];
  return out;
}

export interface CarouselResult { staff: string[]; league: string[] }

export function coachingCarousel(lg: League, rng: Rng, recs: Map<number, TeamRecord>): CarouselResult {
  const me = lg.userTeamId;
  const staffLines: string[] = [], leagueLines: string[] = [];
  staffLines.push(...resolveStaffOffers(lg));
  lg.staffTalks = []; // early talks end with the season

  // computer staffs learn on the job too (yours earns XP week by week)
  for (const s of lg.staff) {
    if (s.teamId === null || s.teamId === me) continue;
    const r = recs.get(s.teamId);
    if (!r) continue;
    staffXp(lg, s, Math.round((STAFF.xpWeek * 13 + r.w * STAFF.xpWin + r.l * STAFF.xpLoss) * PARITY.cpuStaffXp), true);
  }
  // computer head coaches grow too: XP from the season, then perks (yours level up game by game)
  for (const c of lg.coaches) {
    if (c.isUser || c.role !== 'HC' || c.teamId === null || c.pro !== undefined) continue;
    const r = recs.get(c.teamId);
    if (!r) continue;
    cpuCoachGrow(c, Math.round((COACH.xpSeason + r.w * COACH.xpWin + r.l * COACH.xpLoss) * PARITY.cpuCoachXp));
  }
  // age, retirements and contracts
  for (const s of [...lg.staff]) {
    s.age++;
    if (s.age >= STAFF.retireAge && rng.chance(0.5)) {
      if (s.teamId === me) staffLines.push(`${STAFF_ROLES[s.role].name} ${s.first} ${s.last} retired.`);
      lg.staff = lg.staff.filter(x => x !== s);
      continue;
    }
    if (s.teamId === null) continue;
    s.years--;
    if (s.years > 0) continue;
    if (s.teamId === me) {
      s.years = 0;
      openStaffTalk(lg, s, 'expiring');
    } else if (rng.chance(0.6)) s.years = rng.int(2, 4);
    else s.teamId = null;
  }
  invalidateStaff();
  // the auto helper re-signs your people before other schools start calling
  if (lg.staffAuto) staffLines.push(...autoStaffTalks(lg));

  // computer-run schools fire and hire head coaches
  let hcOfferMade = false;
  for (const t of lg.teams) {
    if (t.id === me) continue;
    const hc = hcOf(lg, t.id);
    const r = recs.get(t.id);
    if (!hc) {
      // the coach left (to the pros): fill the job
      if (t.divisionId === lg.teams[me - 1].divisionId) leagueLines.push(`${t.school} must replace its head coach, who left for the pro league.`);
    } else if (hc.age >= JOB.cpuRetireAge) {
      hc.teamId = null;
      lg.coaches = lg.coaches.filter(c => c !== hc);
      if (t.divisionId === lg.teams[me - 1].divisionId) leagueLines.push(`${t.school}'s ${hc.first} ${hc.last} retired.`);
    } else if (r && r.w <= JOB.cpuFireWins && rng.chance(JOB.cpuFireChance)) {
      hc.teamId = null;
      if (t.divisionId === lg.teams[me - 1].divisionId) leagueLines.push(`${t.school} fired ${hc.first} ${hc.last} after a ${r.w}-${r.l} season.`);
    } else continue;
    t.newCoach = lg.season;
    // fill the job: one of your star assistants, a coordinator from elsewhere, or a coach from the pool
    // at most one of your coordinators gets a head coaching offer each year
    const mine = hcOfferMade ? [] : staffOfTeam(lg, me).filter(s => (s.role === 'OC' || s.role === 'DC') && s.level >= STAFF.poachLevel);
    if (mine.length && t.prestige <= lg.teams[me - 1].prestige + 10 && rng.chance(0.25)) {
      hcOfferMade = true;
      const s = rng.pick(mine);
      closeStaffTalk(lg, s.id);
      lg.staffOffers.push({ staffId: s.id, teamId: t.id, salary: hcSalary(t), hc: true });
      // until he answers, an interim coach runs the program
      lg.coaches.push(newCoach(lg, t.id, t.prestige * 0.8));
      continue;
    }
    const coord = lg.staff.find(s => s.teamId !== null && s.teamId !== me && s.teamId !== t.id && (s.role === 'OC' || s.role === 'DC') && s.level >= STAFF.poachLevel && rng.chance(0.3));
    if (coord) {
      const from = lg.teams[coord.teamId! - 1];
      lg.coaches.push(newCoach(lg, t.id, Math.max(30, t.prestige - 5), { first: coord.first, last: coord.last, age: coord.age }));
      lg.staff = lg.staff.filter(x => x !== coord);
      if (t.divisionId === lg.teams[me - 1].divisionId) leagueLines.push(`${t.school} hired ${from.school} coordinator ${coord.first} ${coord.last} as head coach.`);
    } else {
      const free = lg.coaches.find(c => c.teamId === null && c.pro === undefined && c.role === 'HC' && !c.isUser && Math.abs(c.prestige - t.prestige) < 25);
      if (free) free.teamId = t.id; else lg.coaches.push(newCoach(lg, t.id, t.prestige));
    }
  }
  invalidateStaff();
  // keep the free coach pool from growing forever
  const free = lg.coaches.filter(c => c.teamId === null && c.pro === undefined && !c.isUser);
  if (free.length > 60) { const drop = new Set(free.slice(0, free.length - 60)); lg.coaches = lg.coaches.filter(c => !drop.has(c)); }

  // other schools try to hire your assistants away
  for (const s of staffOfTeam(lg, me)) {
    if (lg.staffOffers.some(o => o.staffId === s.id) || s.level < 4 || STAFF_ROLES[s.role].group === 'support') continue;
    if (!rng.chance(0.08 + (s.level - 4) * 0.04 + s.r.amb / 1000 - s.r.loy / 1000)) continue;
    const better = lg.teams.filter(x => x.id !== me && x.prestige > lg.teams[me - 1].prestige);
    if (!better.length) continue;
    const to = rng.pick(better);
    // no school pays far over the going rate, and someone who just signed with you (or is still talking) stays put
    const offer = Math.round(Math.min(s.salary * (1.2 + rng.next() * 0.3), staffPayCap(s, lg.teams[me - 1].divisionId)) / 5000) * 5000;
    if (offer <= s.salary || s.signed === lg.season || staffTalk(lg, s.id)) continue;
    lg.staffOffers.push({ staffId: s.id, teamId: to.id, salary: offer, hc: false });
    openPoachTalk(lg, s, to.id, offer);
  }
  // the auto helper answers offers: keep people when it can afford to, wish new head coaches luck
  if (lg.staffAuto) staffLines.push(...resolveStaffOffers(lg));
  else {
    const expiring = lg.staffTalks.filter(t => t.kind === 'expiring').length;
    if (expiring) staffLines.push(`${expiring} of your assistants' contracts ran out. Talk to them on the Staff screen before the next step, or they sign for what they ask (if it fits your salary pool).`);
    if (lg.staffOffers.length) staffLines.push(`${lg.staffOffers.length} of your assistants have offers from other schools. Answer them on the Staff screen before the next step, or they leave.`);
  }

  // computer-run schools keep their coordinators filled
  for (const t of lg.teams) {
    if (t.id === me) continue;
    for (const role of CPU_ROLES) if (!staffIn(lg, t.id, role).length) {
      const d = DIVISIONS[t.divisionId - 1];
      lg.staff.push(genStaff(lg, rng, role, t.id, 30 + (t.prestige - d.prestige[0]) / Math.max(1, d.prestige[1] - d.prestige[0]) * 40 + rng.normal(0, 6)));
    }
    // facilities drift toward what the program can afford
    for (let i = 0; i < FACILITY.cpuDriftPicks; i++) if (rng.chance(FACILITY.cpuDriftChance)) {
      const keys = Object.keys(t.facilities) as (keyof Facilities)[];
      const k = rng.pick(keys);
      const target = Math.round(1 + t.prestige / 10);
      t.facilities[k] = clamp(t.facilities[k] + Math.sign(target - t.facilities[k]), 1, FACILITY.maxLevel);
    }
  }
  refreshMarket(lg, rng);
  if (lg.staffAuto) staffLines.push(...autoFillStaff(lg));
  return { staff: staffLines.filter(Boolean), league: leagueLines.slice(0, 12) };
}
