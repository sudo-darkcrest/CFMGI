import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { GAME_PLAN, PLAN_DEFAULT } from '../src/data/balance';
import { CONCEPTS } from '../src/data/playbook';
import { currentPlan, isRunType, planConcepts, scoutReport, staffPlan } from '../src/engine/gamePlan';
import { simLive, startLive } from '../src/engine/pbp';
import { gamesOf } from '../src/engine/schedule';
import { advanceWeek } from '../src/engine/season';
import type { GamePlan } from '../src/engine/types';

const mk = (seed: number) => newLeague({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Play caller' }, careerMode: 'coach', start: 'pick' });

describe('weekly game plan', () => {
  const lg = mk(31);
  const me = lg.userTeamId;
  const g = gamesOf(lg, me)[0];
  const opp = g.home === me ? g.away : g.home;
  const play = (plan: Partial<GamePlan>, n = 12) => {
    lg.gamePlan = { auto: false, plan: { ...PLAN_DEFAULT, ...plan } };
    let runs = 0, snaps = 0, plays = 0, feat = 0;
    for (let i = 0; i < n; i++) {
      const live = startLive(lg, g, 100 + i);
      simLive(lg, live);
      for (const p of live.log) {
        const c = p.call && CONCEPTS[p.call.split('|')[1]];
        if (!c || !p.defCall || p.kind === 'kneel') continue;
        plays++;
        if (p.off !== me) continue;
        snaps++; if (isRunType(c.type)) runs++; if (plan.featured?.includes(p.call!.split('|')[1])) feat++;
      }
    }
    delete lg.gamePlan;
    return { run: runs / snaps, plays: plays / n, feat: feat / snaps };
  };

  it('staff picks a plan for both teams by default', () => {
    const live = startLive(lg, g, 1);
    expect(Object.keys(live.plans!).map(Number).sort()).toEqual([g.home, g.away].sort());
    expect(live.plans![me]).toEqual(staffPlan(lg, me, opp));
    expect(live.plans![me].featured.length).toBeGreaterThan(0);
  });

  it('uses your own plan when you set one, and drops plays you no longer have', () => {
    lg.gamePlan = { auto: false, plan: { ...PLAN_DEFAULT, attack: 'run', featured: ['Not A Play', planConcepts(lg, me)[0]] } };
    expect(currentPlan(lg, opp)).toMatchObject({ attack: 'run', featured: [planConcepts(lg, me)[0]] });
    expect(startLive(lg, g, 1).plans![me].attack).toBe('run');
    delete lg.gamePlan;
  });

  it('changes what the coordinator calls', () => {
    expect(play({ attack: 'run' }).run).toBeGreaterThan(play({ attack: 'pass' }).run + 0.1);
    expect(play({ tempo: 'fast' }).plays).toBeGreaterThan(play({ tempo: 'slow' }).plays);
    const c = planConcepts(lg, me)[0];
    expect(play({ featured: [c] }).feat).toBeGreaterThan(0.05);
  });

  it('writes a scouting report', () => {
    const r = scoutReport(lg, opp);
    for (const k of ['passOff', 'runOff', 'passDef', 'runDef'] as const) { expect(r.opp.rank[k]).toBeGreaterThan(0); expect(r.opp.rank[k]).toBeLessThanOrEqual(r.opp.of); }
    expect(r.pass.long).toBeGreaterThan(r.pass.short);
    expect(r.tips.length).toBeGreaterThan(1);
    expect(r.stars.length).toBe(4);
    expect(r.calls.length).toBe(3);
  });

  it('reports how the plan worked after the game', () => {
    const l = mk(32);
    for (let w = 0; w < 3; w++) {
      const r = advanceWeek(l);
      if (!r.userGame) continue;
      expect(r.userGame.plan?.featured.length).toBeLessThanOrEqual(GAME_PLAN.featuredMax);
      expect(r.headlines[0]).toMatch(/^Game plan:/);
      return;
    }
    throw new Error('no user game');
  });
});
