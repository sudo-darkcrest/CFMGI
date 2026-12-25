// Contract talks with your assistants. They happen when a contract runs out (offseason), when another school
// makes an offer, or early, in the last year of a deal, if you want to lock someone up. You can meet the ask,
// counter a few times, or let him go. The auto helper settles everything on its own.

import { STAFF_ROLES, STAFF_TALKS as T } from '../data/balance';
import { answerStaffOffer } from './program';
import { clamp } from './rng';
import { askingSalary, invalidateStaff, staffPayroll, staffPool } from './staff';
import type { League, Staff, StaffTalk } from './types';

/** Round to $5,000, or $1,000 for small salaries. */
const round = (v: number) => { const step = v < 100_000 ? 1000 : 5000; return Math.round(v / step) * step; };
/** Two decimals for millions, so small differences between offers show. */
export const fmtPay = (n: number) => n >= 1e6 ? `$${(n / 1e6).toFixed(2)}M` : `$${Math.round(n / 1e3)}K`;
const name = (s: Staff) => `${s.first} ${s.last}`;
const plural = (y: number) => `${y} year${y === 1 ? '' : 's'}`;
const staffById = (lg: League, id: number) => lg.staff.find(s => s.id === id);

export const staffTalk = (lg: League, staffId: number) => lg.staffTalks.find(t => t.staffId === staffId);
export function closeStaffTalk(lg: League, staffId: number) { lg.staffTalks = lg.staffTalks.filter(t => t.staffId !== staffId); }

/** The most anyone pays for this person: a little over the going rate, so raises can't snowball over the decades. */
export const staffPayCap = (s: Staff, divisionId: number) => round(askingSalary(s, divisionId) * T.marketCap);

/** Is there room in the salary pool to pay him this much? */
export function staffRoom(lg: League, s: Staff, salary: number): boolean {
  return staffPayroll(lg, lg.userTeamId) - s.salary + salary <= staffPool(lg, lg.teams[lg.userTeamId - 1]);
}

/* ---------------- opening talks ---------------- */

/** How much less he'd take to stay: loyal people and safe programs get a discount, the opposite costs more. */
const discount = (lg: League, s: Staff) => (s.r.loy - 50) / 50 * T.loyalty + (lg.job.security - 50) / 50 * T.security;

/** Talks because his contract ran out, or an early extension. */
export function openStaffTalk(lg: League, s: Staff, kind: 'expiring' | 'extension'): StaffTalk {
  const div = lg.teams[lg.userTeamId - 1].divisionId;
  const cap = staffPayCap(s, div);
  // a raise toward the going rate, but not all the way in one go
  const fair = Math.max(s.salary, Math.min(askingSalary(s, div), Math.max(s.salary * (1 + T.maxRaise), s.salary + 5000)));
  // nobody signs early for less than he makes now
  const base = kind === 'extension' ? Math.max(s.salary, Math.min(cap, fair)) : Math.min(cap, fair);
  const top = Math.max(cap, base);
  const salary = round(Math.min(top, base * (1 + T.markup + s.r.amb / 100 * T.ambition)));
  const cut = discount(lg, s) + (kind === 'extension' ? T.early : 0);
  const floor = round(clamp(base * (1 - cut), Math.min(s.salary, base), salary));
  const years = s.r.amb >= 65 ? 2 : s.r.loy >= 65 ? 4 : 3;
  const talk: StaffTalk = {
    staffId: s.id, kind, salary, years, want: years, floor, patience: T.patience,
    log: [`${name(s)} asks for ${fmtPay(salary)} a year for ${plural(years)}.`],
  };
  closeStaffTalk(lg, s.id);
  lg.staffTalks.push(talk);
  return talk;
}

/** Talks because another school made him an offer. Loyal assistants stay for less than they were offered. */
export function openPoachTalk(lg: League, s: Staff, teamId: number, offer: number): StaffTalk {
  const cut = clamp(T.poachDiscount * s.r.loy / 100 + (lg.job.security - 50) / 50 * T.security, 0, T.poachDiscount);
  const floor = round(clamp(offer * (1 - cut), Math.min(s.salary, offer), offer));
  const talk: StaffTalk = {
    staffId: s.id, kind: 'poach', salary: offer, years: 3, want: 3, floor, patience: T.patience,
    log: [`${lg.teams[teamId - 1].school} offered ${name(s)} ${fmtPay(offer)} a year. Match it, or see if he'll stay for less.`],
  };
  closeStaffTalk(lg, s.id);
  lg.staffTalks.push(talk);
  return talk;
}

/** Why you can't open early talks with him now ('' = you can). */
export function extendBlocked(lg: League, s: Staff): string {
  if (s.teamId !== lg.userTeamId) return 'He does not work for you.';
  if (staffTalk(lg, s.id) || lg.staffOffers.some(o => o.staffId === s.id)) return 'You are already talking.';
  if (s.years !== 1) return 'You can talk about a new deal in the last year of his contract.';
  if (s.talked === lg.season) return 'He wants to wait until the season is over.';
  return '';
}

export function startExtension(lg: League, staffId: number): string {
  const s = staffById(lg, staffId);
  if (!s) return '';
  const why = extendBlocked(lg, s);
  if (why) return why;
  s.talked = lg.season;
  return openStaffTalk(lg, s, 'extension').log[0];
}

/* ---------------- settling ---------------- */

function sign(lg: League, s: Staff, t: StaffTalk, salary: number, years: number): string {
  s.salary = salary;
  // an expired or early deal adds years; matching an offer never shortens his contract
  s.years = t.kind === 'poach' ? Math.max(s.years, years) : Math.max(0, s.years) + years;
  s.signed = lg.season;
  closeStaffTalk(lg, s.id);
  lg.staffOffers = lg.staffOffers.filter(o => o.staffId !== s.id);
  invalidateStaff();
  const role = STAFF_ROLES[s.role].name;
  return t.kind === 'poach'
    ? `${role} ${name(s)} turned down the other school and stays for ${fmtPay(salary)} a year.`
    : `Re-signed ${role.toLowerCase()} ${name(s)}: ${fmtPay(salary)} a year, ${plural(years)}.`;
}

/** Give him what he asks for. */
export function acceptStaffTalk(lg: League, staffId: number): string {
  const t = staffTalk(lg, staffId), s = staffById(lg, staffId);
  if (!t || !s) return 'There are no talks going on.';
  if (!staffRoom(lg, s, t.salary)) return `Not enough room in your staff salary pool to pay ${name(s)} ${fmtPay(t.salary)}.`;
  return sign(lg, s, t, t.salary, t.years);
}

/** The least he takes for a deal this long (people don't like deals much longer or shorter than they want). */
const needFor = (t: StaffTalk, years: number) => round(t.floor * (1 + Math.abs(years - t.want) * T.yearCost));

/** Offer him something else. Returns his answer. */
export function counterStaffTalk(lg: League, staffId: number, salary: number, years: number): string {
  const t = staffTalk(lg, staffId), s = staffById(lg, staffId);
  if (!t || !s) return 'There are no talks going on.';
  salary = round(salary);
  years = clamp(Math.round(years), T.minYears, T.maxYears);
  if (!staffRoom(lg, s, salary)) return 'Not enough room in your staff salary pool for that offer.';
  // once his ask is final only the ask itself will do
  const need = t.patience > 0 ? needFor(t, years) : Math.max(t.salary, needFor(t, years));
  if (salary >= need) return sign(lg, s, t, salary, years);
  const say = (m: string) => { t.log.push(m); return m; };
  if (t.patience <= 0) return say(`${name(s)} won't move: ${fmtPay(t.salary)} a year for ${plural(t.years)} is final.`);
  // a lowball offer costs extra patience
  const insult = salary < need * T.lowball;
  t.patience = Math.max(0, t.patience - (insult ? 2 : 1));
  // he comes partway down, never below what he needs, and never asks for more than before unless the length costs him
  t.salary = insult ? Math.max(t.salary, need) : Math.max(need, round(t.salary - (t.salary - need) * 0.5));
  t.years = years;
  return say(`You offered ${fmtPay(salary)} for ${plural(years)}. ${insult ? 'He was insulted. ' : ''}${t.patience > 0 ? 'He wants' : 'His final answer:'} ${fmtPay(t.salary)} a year for ${plural(years)}.`);
}

/** Stop talking. An early talk just ends; otherwise he leaves. */
export function endStaffTalk(lg: League, staffId: number): string {
  const t = staffTalk(lg, staffId), s = staffById(lg, staffId);
  if (!t || !s) return '';
  if (t.kind === 'poach') return answerStaffOffer(lg, staffId, false);
  closeStaffTalk(lg, staffId);
  if (t.kind === 'extension') return `No new deal yet. ${name(s)} stays on his current contract.`;
  s.teamId = null; s.years = 0; s.left = lg.season;
  invalidateStaff();
  return `${STAFF_ROLES[s.role].name} ${name(s)} left when his contract ran out.`;
}

const GROUP_ORDER = { coord: 0, position: 1, support: 2 };

/** The auto helper: settle every open talk for a middle price, the most important jobs first, never past the pool. */
export function autoStaffTalks(lg: League): string[] {
  const out: string[] = [];
  const open = lg.staffTalks.filter(t => t.kind !== 'extension')
    .map(t => ({ t, s: staffById(lg, t.staffId) }))
    .filter((x): x is { t: StaffTalk; s: Staff } => !!x.s)
    .sort((a, b) => GROUP_ORDER[STAFF_ROLES[a.s.role].group] - GROUP_ORDER[STAFF_ROLES[b.s.role].group] || b.s.level - a.s.level);
  for (const { t, s } of open) {
    const price = [round((t.floor + t.salary) / 2), t.floor].find(p => staffRoom(lg, s, p));
    out.push(price !== undefined ? sign(lg, s, t, price, t.want) : `${endStaffTalk(lg, s.id)} (No room in the salary pool.)`);
  }
  return out;
}

/** Talks you didn't finish by the next offseason step: he signs for what he asked if it fits the pool, or leaves. */
export function resolveStaffTalks(lg: League): string[] {
  if (lg.staffAuto) return autoStaffTalks(lg);
  const out: string[] = [];
  for (const t of lg.staffTalks.filter(x => x.kind === 'expiring')) {
    const s = staffById(lg, t.staffId);
    if (!s) closeStaffTalk(lg, t.staffId);
    else out.push(staffRoom(lg, s, t.salary) ? acceptStaffTalk(lg, s.id) : `${endStaffTalk(lg, s.id)} (No room in the salary pool.)`);
  }
  return out;
}
