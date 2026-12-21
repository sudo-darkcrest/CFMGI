import { describe, expect, it } from 'vitest';
import { newLeague, setUserTeam } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { canHire, fire, hire, staffEdge, staffOfTeam, staffPayroll, staffPool } from '../src/engine/staff';
import { acceptJob, startUpgrade, upgradeCost, yearlyCosts } from '../src/engine/program';
import { STAFF_ORDER, STAFF_ROLES } from '../src/data/balance';
import { fmtMoney } from '../src/engine/team';
import { migrate } from '../src/engine/migrate';
import type { League } from '../src/engine/types';

const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Program builder' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('staff and the program', () => {
  it('gives the user a full staff and everyone else coordinators', () => {
    const lg = newLeague(opts(3));
    const mine = staffOfTeam(lg, lg.userTeamId);
    const want = STAFF_ORDER.reduce((a, r) => a + STAFF_ROLES[r].count, 0);
    expect(mine.length).toBe(want);
    expect(staffOfTeam(lg, lg.userTeamId === 1 ? 2 : 1).length).toBe(4);
    expect(lg.staff.some(s => s.teamId === null)).toBe(true);
    expect(lg.job.goal).toBeTruthy();
    expect(lg.job.goalOptions.length).toBeGreaterThanOrEqual(3);
  });

  it('moves the full staff when you pick another school', () => {
    const lg = newLeague(opts(4));
    const d3 = lg.teams.find(t => t.divisionId === 3)!;
    setUserTeam(lg, d3.id);
    expect(staffOfTeam(lg, d3.id).length).toBeGreaterThan(15);
    expect(staffOfTeam(lg, 1).length).toBe(4);
    expect(lg.finance.cash).toBeGreaterThan(0);
  });

  it('hires and fires', () => {
    const lg = newLeague(opts(5));
    const s = staffOfTeam(lg, lg.userTeamId).find(x => x.role === 'NUT')!;
    const cash = lg.finance.cash;
    fire(lg, s.id);
    expect(lg.finance.cash).toBeLessThanOrEqual(cash);
    const pick = lg.staff.find(x => x.teamId === null && x.role === 'NUT' && !canHire(lg, x));
    if (pick) { hire(lg, pick.id); expect(pick.teamId).toBe(lg.userTeamId); }
    expect(staffPayroll(lg, lg.userTeamId)).toBeGreaterThan(0);
  });

  it('builds facilities over several weeks', () => {
    const lg = newLeague(opts(6));
    lg.finance.cash = 1e9;
    const lvl = lg.teams[lg.userTeamId - 1].facilities.practice;
    expect(upgradeCost(lg, 'practice')).toBeGreaterThan(0);
    startUpgrade(lg, 'practice');
    expect(lg.build).toBeTruthy();
    for (let i = 0; i < 14 && lg.build; i++) advanceWeek(lg);
    expect(lg.teams[lg.userTeamId - 1].facilities.practice).toBe(lvl + 1);
  }, 60000);

  it('gives coordinators a real edge', () => {
    const lg = newLeague(opts(7));
    const t = lg.teams[lg.userTeamId - 1];
    const oc = staffOfTeam(lg, t.id).find(s => s.role === 'OC')!;
    oc.r.call = 95;
    const hi = staffEdge(lg, t).off;
    oc.r.call = 20;
    expect(hi).toBeGreaterThan(staffEdge(lg, t).off + 2);
  });

  it('runs seasons with money, reviews and a coaching carousel', () => {
    for (const div of [1, 2, 3]) {
      const lg = newLeague(opts(10 + div));
      const t = lg.teams.find(x => x.divisionId === div)!;
      setUserTeam(lg, t.id);
      const log: string[] = [];
      for (let season = 0; season < 3; season++) {
        let n = 0;
        while (lg.phase !== 'offseason' && n++ < 20) advanceWeek(lg);
        const r = advanceWeek(lg); // coaching carousel
        expect(r.title).toBe('Coaching carousel');
        const me = lg.teams[lg.userTeamId - 1];
        log.push(`D${div} ${lg.season}: ${lg.history.at(-1)!.user.record} exp ${lg.job.expectedWins} sec ${lg.job.security} cash ${fmtMoney(lg.finance.cash)} payroll ${fmtMoney(staffPayroll(lg, me.id))}/${fmtMoney(staffPool(lg, me))} staff ${staffOfTeam(lg, me.id).length} offers ${lg.job.offers.length} fired ${lg.job.fired}`);
        if (lg.job.fired) acceptJob(lg, lg.job.offers[0].teamId);
        while (lg.phase === 'offseason') advanceWeek(lg);
      }
      if (process.env.CALIBRATE) console.log(log.join('\n'), '\n', JSON.stringify(yearlyCosts(lg)), JSON.stringify(lg.finance.history));
      expect(lg.finance.history.length).toBeGreaterThan(0);
      expect(lg.job.security).toBeGreaterThanOrEqual(0);
    }
  }, 240000);

  it('upgrades a milestone 4 save', () => {
    const lg = newLeague(opts(8)) as Partial<League> & League;
    delete (lg as Partial<League>).staff; delete (lg as Partial<League>).finance; delete (lg as Partial<League>).job;
    (lg.nextIds as { staff?: number }).staff = undefined;
    lg.version = 4;
    migrate(lg);
    expect(lg.staff.length).toBeGreaterThan(400 * 4);
    expect(lg.job.goal).toBeTruthy();
    expect(lg.finance.cash).toBeGreaterThan(0);
  });
});
