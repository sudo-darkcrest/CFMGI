import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { BONUS_GOALS } from '../src/data/balance';
const opts = (seed: number) => ({ seed, coach: { first: 'Bo', last: 'Nus', age: 45, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('bonus goals', () => {
  it('three each season, judged at the end: rewards for met ones, no penalty for missed ones', () => {
    const lg = newLeague(opts(91));
    const goals = lg.job.bonusGoals!;
    expect(goals.length).toBe(BONUS_GOALS.perSeason);
    expect(new Set(goals.map(g => g.kind)).size).toBe(goals.length);
    for (let g = 0; g < 40 && lg.phase !== 'offseason'; g++) advanceWeek(lg);
    const r = advanceWeek(lg); // season review
    expect(goals.every(g => g.met !== undefined)).toBe(true);
    const met = goals.filter(g => g.met);
    const money = r.sections!.find(s => s.title === 'Money')!.lines.join(' ');
    const review = r.sections![0].lines.join(' ');
    if (met.length) { expect(money).toContain('Bonus goals met'); expect(review).toContain('Bonus goal'); }
    for (const g of goals.filter(x => !x.met)) expect(review).not.toContain(g.text);
    expect(lg.finance.rev['Bonus goals'] ?? 0).toBe(met.reduce((a, g) => a + g.reward, 0));
  }, 240_000);
});
