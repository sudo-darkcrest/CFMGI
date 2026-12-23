import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { acceptTalks, counterOffer, openTalks, walkAway } from '../src/engine/contract';
import { advanceWeek } from '../src/engine/season';
const opts = (seed: number) => ({ seed, coach: { first: 'Deal', last: 'Maker', age: 45, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('contract talks', () => {
  it('counters move the offer up to a ceiling, then it is final; signing sets salary and years', () => {
    const lg = newLeague(opts(81));
    lg.job.security = 80;
    lg.job.contractYears = 0;
    const before = lg.job.salary;
    openTalks(lg, true);
    const t = lg.job.talks!;
    expect(t.salary).toBeGreaterThan(before);
    const first = t.salary;
    counterOffer(lg, before * 3, 4); // way too much
    expect(lg.job.talks!.salary).toBeGreaterThan(first);
    expect(lg.job.talks!.salary).toBeLessThanOrEqual(t.max);
    counterOffer(lg, before * 3, 4); counterOffer(lg, before * 3, 4);
    expect(lg.job.talks!.patience).toBe(0);
    const final = lg.job.talks!.salary;
    expect(counterOffer(lg, before * 3, 4)).toContain('final');
    expect(lg.job.talks!.salary).toBe(final);
    acceptTalks(lg);
    expect(lg.job.salary).toBe(final);
    expect(lg.job.contractYears).toBe(4);
    expect(lg.job.talks).toBeUndefined();
  });
  it('a reasonable ask is accepted at once; walking away from an expiring deal means picking a new school', () => {
    const lg = newLeague(opts(82));
    lg.job.security = 70; lg.job.contractYears = 0;
    openTalks(lg, true);
    const ok = lg.job.talks!.salary;
    expect(counterOffer(lg, ok, 3)).toContain('Signed');
    expect(lg.job.contractYears).toBe(3);
    openTalks(lg, true);
    walkAway(lg);
    expect(lg.job.fired).toBe(true);
    expect(lg.job.offers.length).toBeGreaterThan(0);
  });
  it('a full offseason opens talks when the contract runs out, and signs the offer if you do nothing', () => {
    const lg = newLeague(opts(83));
    lg.job.contractYears = 1;
    for (let g = 0; g < 40 && lg.phase !== 'offseason'; g++) advanceWeek(lg);
    lg.job.security = Math.max(lg.job.security, 60);
    advanceWeek(lg); // season review
    if (lg.job.security >= 45 && !lg.job.fired) {
      expect(lg.job.talks).toBeTruthy();
      const offer = lg.job.talks!.salary;
      const start = lg.season;
      for (let g = 0; g < 10 && lg.season === start; g++) advanceWeek(lg);
      expect(lg.job.talks).toBeUndefined();
      expect(lg.job.salary).toBe(offer);
      expect(lg.job.contractYears).toBeGreaterThan(0);
    }
  }, 240_000);
});
