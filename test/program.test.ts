import { describe, expect, it } from 'vitest';
import { RECRUIT } from '../src/data/balance';
import { newLeague } from '../src/gen/league';
import { actionBlocked, doAction, fogOvr } from '../src/engine/recruiting';
import { addXp, autoSpend, xpForNext } from '../src/engine/develop';
import { advanceWeek, newSeason } from '../src/engine/season';
import { depthChart, rosterOf } from '../src/engine/team';

const opts = { seed: 5, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const };

describe('recruiting', () => {
  const lg = newLeague(opts);
  it('generates a full class with star tiers', () => {
    const pros = Object.values(lg.recruiting.prospects);
    expect(pros.length).toBe(RECRUIT.stars.reduce((a, [, n]) => a + n, 0));
    expect(pros.filter(p => p.p.stars === 5).length).toBe(32);
    const avg = (s: number) => { const x = pros.filter(p => p.p.stars === s); return x.reduce((a, p) => a + p.p.ovr, 0) / x.length; };
    expect(avg(5)).toBeGreaterThan(avg(3));
    expect(lg.recruiting.points).toBeGreaterThan(0);
  });
  it('spends points on actions and blocks repeats', () => {
    const pr = Object.values(lg.recruiting.prospects).find(p => p.p.stars === 3)!;
    const before = lg.recruiting.points;
    doAction(lg, pr.p.id, 'call');
    expect(lg.recruiting.points).toBe(before - RECRUIT.actions.call.cost);
    expect(pr.interest[lg.userTeamId]).toBeGreaterThan(0);
    expect(actionBlocked(lg, pr, 'call')).not.toBe('');
    expect(lg.recruiting.board).toContain(pr.p.id);
  });
  it('narrows the scouting range with hours', () => {
    const pr = Object.values(lg.recruiting.prospects)[100];
    const [a, b] = fogOvr(pr);
    for (let i = 0; i < 6; i++) { pr.scout += 5; }
    const [c, d] = fogOvr(pr);
    expect(d - c).toBeLessThan(b - a);
    expect(c).toBeLessThanOrEqual(pr.p.ovr); expect(d).toBeGreaterThanOrEqual(pr.p.ovr);
  });
  it('signs a class and refills rosters through the offseason', () => {
    let n = 0;
    while (lg.phase !== 'offseason' && n++ < 20) advanceWeek(lg);
    const before = lg.season;
    newSeason(lg);
    expect(lg.season).toBe(before + 1);
    const mine = rosterOf(lg, lg.teams[lg.userTeamId - 1]);
    expect(mine.length).toBeLessThanOrEqual(85);
    expect(mine.filter(p => p.year === 'FR' && !p.redshirt).length).toBeGreaterThan(8);
    expect(Object.keys(lg.recruiting.prospects).length).toBeGreaterThan(1000); // next class is out
    expect(mine.some(p => p.redshirt)).toBe(true);
  }, 120000);
});

describe('development and depth chart', () => {
  const lg = newLeague({ ...opts, seed: 8 });
  it('levels up with XP and spends skill points under the potential cap', () => {
    const p = rosterOf(lg, lg.teams[lg.userTeamId - 1])[0];
    p.potential = Math.min(99, p.ovr + 10);
    const lvl = p.level;
    addXp(p, xpForNext(p.level) + 1, false);
    expect(p.level).toBe(lvl + 1);
    expect(p.sp).toBeGreaterThan(0);
    autoSpend(p);
    expect(p.ovr).toBeLessThanOrEqual(p.potential);
  });
  it('uses the manual depth chart order', () => {
    const t = lg.teams[lg.userTeamId - 1];
    const qbs = depthChart(lg, t).get('QB')!;
    const backup = qbs[qbs.length - 1];
    t.depth = { QB: [backup.id] };
    expect(depthChart(lg, t).get('QB')![0].id).toBe(backup.id);
  });
});
