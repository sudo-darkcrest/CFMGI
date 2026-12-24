// Contract talks: when your contract runs out (or you've earned an extension) and the school wants to keep you,
// it makes an offer. You can take it, counter (salary and years) a few times, or walk away.

import { TALKS } from '../data/balance';
import { fmtMoney } from './team';
import { hcSalary, jobOffers, userCoach } from './program';
import { makeRng } from './rng';
import type { League } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number) => Math.round(v / 10_000) * 10_000;

/** The school opens talks (called from the season review). */
export function openTalks(lg: League, expiring: boolean) {
  const job = lg.job, c = userCoach(lg);
  const s = job.security;
  // raises are a share of what you make, but never past what the job is worth on the market
  const market = round(hcSalary(lg.teams[lg.userTeamId - 1]) * TALKS.marketCap);
  const top = Math.max(job.salary, market);
  const salary = Math.min(top, round(job.salary * (1 + TALKS.raiseBase + (s - 50) * TALKS.raisePerSecurity)));
  const max = Math.min(top, round(job.salary * (1 + TALKS.maxBase + s * TALKS.maxPerSecurity + job.offers.length * TALKS.maxPerOffer + Math.min(10, c.record?.titles ?? 0) * TALKS.maxPerTitle)));
  const years = clamp(Math.round(2 + s / 30), 2, 5);
  job.talks = { salary: Math.max(salary, job.salary), years, max: Math.max(max, salary), patience: TALKS.patience, expiring, log: [`The athletic director opens with ${fmtMoney(salary)} a year for ${years} years.`] };
}

/** What the school would pay a year for a deal this long (longer deals are riskier for it). */
const ceiling = (t: { max: number }, years: number) => round(t.max * (1 - Math.max(0, years - 4) * TALKS.longDealCut));

/** Your counteroffer. Returns what the athletic director says. */
export function counterOffer(lg: League, salary: number, years: number): string {
  const t = lg.job.talks;
  if (!t) return 'There are no talks going on.';
  years = clamp(Math.round(years), TALKS.minYears, TALKS.maxYears);
  salary = round(salary);
  const cap = ceiling(t, years);
  if (salary <= cap) {
    t.salary = salary; t.years = years;
    t.log.push(`You asked for ${fmtMoney(salary)} for ${years} years. The AD agreed.`);
    return acceptTalks(lg);
  }
  if (t.patience <= 0) { const m = `The AD won't move: ${fmtMoney(t.salary)} for ${t.years} years is final.`; t.log.push(m); return m; }
  t.patience--;
  // the school meets you partway, never past what it can pay for that length
  const next = round(Math.min(cap, t.salary + (Math.min(salary, cap) - t.salary) * 0.5 + (cap - t.salary) * 0.15));
  t.salary = Math.max(t.salary, next); t.years = years;
  const m = t.patience > 0
    ? `You asked for ${fmtMoney(salary)} for ${years} years. The AD comes back with ${fmtMoney(t.salary)} a year for ${years} years.`
    : `You asked for ${fmtMoney(salary)}. The AD's final offer: ${fmtMoney(t.salary)} a year for ${years} years. Take it or leave it.`;
  t.log.push(m);
  return m;
}

/** Sign the school's current offer. */
export function acceptTalks(lg: League): string {
  const t = lg.job.talks;
  if (!t) return '';
  const school = lg.teams[lg.userTeamId - 1].school;
  lg.job.salary = t.salary;
  lg.job.contractYears = t.years;
  lg.job.talks = undefined;
  const text = `Signed a new deal with ${school}: ${fmtMoney(t.salary)} a year for ${t.years} years.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [lg.userTeamId] });
  return text;
}

/** Walk away: an extension is dropped (you keep the old deal); an expiring contract means you leave and pick another job. */
export function walkAway(lg: League): string {
  const t = lg.job.talks;
  if (!t) return '';
  lg.job.talks = undefined;
  if (!t.expiring) return `No extension. You stay on your current deal (${lg.job.contractYears} year${lg.job.contractYears === 1 ? '' : 's'} left).`;
  const rng = makeRng((lg.rngState ^ Math.imul(lg.season, 0x27d4eb2f)) >>> 0);
  lg.job.offers = jobOffers(lg, rng, false);
  if (!lg.job.offers.length) lg.job.offers = jobOffers(lg, rng, true);
  lg.job.fired = true; // must pick a new school before the season, like being let go
  return `You turned down ${lg.teams[lg.userTeamId - 1].school}. Pick your next school from the job offers before the season starts.`;
}
