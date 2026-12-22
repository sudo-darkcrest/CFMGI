import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { nilPrice, nilRecruit, portalAction, spendNil } from '../src/engine/portal';
import { refundNil, settleRecruitNil } from '../src/engine/recruiting';
import { buyBoost, buyItem, donateToProgram, itemCost, lifeBonus, payday } from '../src/engine/lifestyle';
import { pointsMult } from '../src/engine/staff';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('NIL refunds', () => {
  it('gives the money back when a recruit commits elsewhere, and charges it again if he flips back', () => {
    const lg = newLeague(opts(7));
    const pr = Object.values(lg.recruiting.prospects).find(p => p.p.stars === 4)!;
    nilRecruit(lg, pr.p.id);
    const cost = nilPrice(lg, 4);
    expect(lg.nil.spent).toBe(cost);
    pr.committed = lg.userTeamId === 1 ? 2 : 1;
    settleRecruitNil(lg, pr);
    expect(lg.nil.spent).toBe(0);
    settleRecruitNil(lg, pr); // only once
    expect(lg.nil.spent).toBe(0);
    pr.committed = lg.userTeamId;
    settleRecruitNil(lg, pr);
    expect(lg.nil.spent).toBe(cost);
  });
  it('puts over-budget money back in the bank', () => {
    const lg = newLeague(opts(8));
    const cash = lg.finance.cash;
    spendNil(lg, lg.nil.budget + 100000);
    expect(lg.finance.cash).toBe(cash - 100000);
    refundNil(lg, 150000);
    expect(lg.finance.cash).toBe(cash);
    expect(lg.nil.spent).toBe(lg.nil.budget - 50000);
    expect(lg.finance.exp['NIL over budget']).toBeUndefined();
  });
  it('a withdrawn portal offer refunds its NIL', () => {
    const lg = newLeague(opts(9));
    lg.phase = 'offseason'; lg.offStep = 2;
    const pid = Object.keys(lg.players).map(Number).find(id => lg.players[id].teamId !== lg.userTeamId)!;
    lg.portal.entries = [{ pid, from: lg.players[pid].teamId }];
    const t = lg.teams[lg.userTeamId - 1]; t.roster = t.roster.slice(0, 60); // make roster room
    expect(portalAction(lg, pid, 'offer')).toContain('Offered');
    expect(portalAction(lg, pid, 'nil')).toContain('NIL deal');
    expect(lg.nil.spent).toBeGreaterThan(0);
    portalAction(lg, pid, 'withdraw');
    expect(lg.nil.spent).toBe(0);
  });
});

describe("coach's money", () => {
  it('saves part of each paycheck and buys items that raise prestige and give boosts', () => {
    const lg = newLeague(opts(10));
    const c = lg.coaches.find(x => x.id === lg.userCoachId)!;
    for (let i = 0; i < 14; i++) payday(lg);
    expect(c.wallet).toBeGreaterThan(lg.job.salary * 0.39);
    const p0 = c.prestige, m0 = pointsMult(lg, lg.teams[lg.userTeamId - 1]);
    expect(buyItem(lg, 'car', 1)).toContain('Bought');
    expect(c.prestige).toBe(p0 + 2);
    expect(pointsMult(lg, lg.teams[lg.userTeamId - 1])).toBeCloseTo(m0 + 0.02);
    // upgrade: pays the difference less trade-in, prestige gains only the difference
    c.wallet = itemCost(lg, 'car', 2);
    expect(buyItem(lg, 'car', 2)).toContain('trade-in');
    expect(c.prestige).toBe(p0 + 3);
    expect(buyItem(lg, 'car', 1)).toContain('better');
    c.wallet = 0;
    expect(buyItem(lg, 'house', 3)).toContain('You need');
    c.wallet = lg.job.salary;
    expect(buyBoost(lg, 'clinic')).toContain('booked');
    expect(lifeBonus(lg, c, 'xp')).toBeCloseTo(0.25);
    lg.season++;
    expect(lifeBonus(lg, c, 'xp')).toBe(0);
    const cash = lg.finance.cash, w = c.wallet!;
    donateToProgram(lg, 100000);
    expect(lg.finance.cash).toBe(cash + 100000);
    expect(c.wallet).toBe(w - 100000);
  });
});

describe('auto recruiter and NIL', () => {
  it('spends NIL on warm recruits but never goes over budget', async () => {
    const { newLeague } = await import('../src/gen/league');
    const { advanceWeek } = await import('../src/engine/season');
    const lg = newLeague({ seed: 91, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' }, careerMode: 'coach', start: 'pick' } as never);
    expect(lg.recruiting.auto).toBe(true);
    for (let w = 0; w < 10; w++) advanceWeek(lg);
    const deals = Object.values(lg.recruiting.prospects).filter(pr => pr.nil).length;
    expect(deals).toBeGreaterThan(0);
    expect(lg.nil.spent).toBeLessThanOrEqual(lg.nil.budget);
  }, 120_000);
});
