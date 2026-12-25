import { describe, expect, it } from 'vitest';
import { STAFF_TALKS } from '../src/data/balance';
import { migrate } from '../src/engine/migrate';
import { coachingCarousel, resolveStaffOffers } from '../src/engine/program';
import { makeRng } from '../src/engine/rng';
import { askingSalary, canHire, fire, staffOfTeam, staffPayroll, staffPool } from '../src/engine/staff';
import { acceptStaffTalk, autoStaffTalks, counterStaffTalk, endStaffTalk, openPoachTalk, openStaffTalk, staffPayCap, staffTalk, startExtension } from '../src/engine/staffTalks';
import type { League } from '../src/engine/types';
import { newLeague } from '../src/gen/league';

const league = (seed: number) => newLeague({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' }, careerMode: 'program', start: 'pick' });
/** a league with plenty of room in the pool, talks by hand, and one coordinator to talk to */
function setup(seed: number) {
  const lg = league(seed);
  lg.staffAuto = false;
  lg.teams[lg.userTeamId - 1].budget *= 3;
  return { lg, s: staffOfTeam(lg, lg.userTeamId).find(x => x.role === 'OC')! };
}
const offer = (lg: League, id: number, salary: number) => { lg.staffOffers.push({ staffId: id, teamId: lg.userTeamId === 9 ? 8 : 9, salary, hc: false }); };

describe('assistant contract talks', () => {
  it('signs at the ask, or for less if the counter covers what he needs', () => {
    const { lg, s } = setup(201);
    s.years = 0;
    const t = openStaffTalk(lg, s, 'expiring');
    expect(t.floor).toBeLessThan(t.salary);
    expect(t.floor).toBeGreaterThanOrEqual(s.salary);
    expect(counterStaffTalk(lg, s.id, t.floor, t.want)).toContain('Re-signed');
    expect([s.salary, s.years]).toEqual([t.floor, t.want]);
    expect(lg.staffTalks).toHaveLength(0);
    const again = openStaffTalk(lg, s, 'expiring'), ask = again.salary;
    acceptStaffTalk(lg, s.id);
    expect(s.salary).toBe(ask);
  });

  it('a lowball costs two counters, then his ask is final', () => {
    const { lg, s } = setup(202);
    s.years = 0;
    const t = openStaffTalk(lg, s, 'expiring');
    expect(counterStaffTalk(lg, s.id, t.floor * 0.5, t.want)).toContain('insulted');
    expect(t.patience).toBe(STAFF_TALKS.patience - 2);
    counterStaffTalk(lg, s.id, t.floor * 0.95, t.want);
    expect(t.patience).toBe(0);
    if (t.salary > t.floor) expect(counterStaffTalk(lg, s.id, t.floor, t.want)).toContain('final');
    expect(acceptStaffTalk(lg, s.id)).toContain('Re-signed');
  });

  it('letting him go sends him away for the year', () => {
    const { lg, s } = setup(203);
    s.years = 0;
    openStaffTalk(lg, s, 'expiring');
    endStaffTalk(lg, s.id);
    expect(s.teamId).toBeNull();
    expect(canHire(lg, s)).toContain('left you');
    lg.season++;
    expect(canHire(lg, s)).toBe('');
  });

  it('early talks add years to the current deal, once a season, only in the last year', () => {
    const { lg, s } = setup(204);
    s.years = 2;
    expect(startExtension(lg, s.id)).toContain('last year');
    s.years = 1;
    startExtension(lg, s.id);
    endStaffTalk(lg, s.id);
    expect([s.teamId, s.years]).toEqual([lg.userTeamId, 1]);
    expect(startExtension(lg, s.id)).toContain('wait');
    s.talked = undefined;
    startExtension(lg, s.id);
    const want = staffTalk(lg, s.id)!.want;
    acceptStaffTalk(lg, s.id);
    expect(s.years).toBe(1 + want);
  });

  it('an offer from another school can be matched, beaten for less, or ignored', () => {
    const { lg, s } = setup(205);
    s.r.loy = 90;
    const bid = Math.round(s.salary * 1.3 / 5000) * 5000;
    offer(lg, s.id, bid);
    const t = openPoachTalk(lg, s, lg.staffOffers[0].teamId, bid);
    expect(t.floor).toBeLessThan(bid);
    counterStaffTalk(lg, s.id, t.floor, 3);
    expect(s.salary).toBe(t.floor);
    expect(lg.staffOffers).toHaveLength(0);
    offer(lg, s.id, bid);
    openPoachTalk(lg, s, lg.staffOffers[0].teamId, bid);
    const to = lg.staffOffers[0].teamId;
    resolveStaffOffers(lg);
    expect(s.teamId).toBe(to);
    expect(lg.staffTalks).toHaveLength(0);
  });

  it('firing someone in talks clears the talks and the offer', () => {
    const { lg, s } = setup(206);
    offer(lg, s.id, s.salary * 1.2);
    openPoachTalk(lg, s, lg.staffOffers[0].teamId, s.salary * 1.2);
    fire(lg, s.id);
    expect([lg.staffTalks.length, lg.staffOffers.length]).toEqual([0, 0]);
  });

  it('nobody is signed past the salary pool, by hand or by the helper', () => {
    const { lg, s } = setup(207);
    const t = lg.teams[lg.userTeamId - 1];
    s.years = 0;
    const talk = openStaffTalk(lg, s, 'expiring');
    talk.floor = talk.salary = s.salary + 100_000;
    t.budget = staffPayroll(lg, t.id) / 0.2;
    expect(acceptStaffTalk(lg, s.id)).toContain('Not enough room');
    expect(counterStaffTalk(lg, s.id, talk.salary, 3)).toContain('Not enough room');
    expect(s.teamId).toBe(t.id);
    autoStaffTalks(lg);
    expect(s.teamId).toBeNull();
  });

  it('left alone, an expired contract is signed at the ask at the next step', () => {
    const { lg, s } = setup(208);
    s.years = 0;
    const ask = openStaffTalk(lg, s, 'expiring').salary;
    resolveStaffOffers(lg);
    expect([s.teamId, s.salary]).toEqual([lg.userTeamId, ask]);
  });

  it('100 offseasons: pay stays inside the pool and near the going rate, by hand or on auto', () => {
    for (const auto of [true, false]) {
      const lg = league(209);
      lg.staffAuto = auto;
      const t = lg.teams[lg.userTeamId - 1];
      const recs = new Map(lg.teams.map(x => [x.id, { w: 6, l: 6 }])) as unknown as Parameters<typeof coachingCarousel>[2];
      const rng = makeRng(5);
      let signed = 0;
      for (let y = 0; y < 100; y++) {
        for (const s of staffOfTeam(lg, t.id)) s.xp += 150;
        coachingCarousel(lg, rng, recs);
        if (auto) expect(lg.staffTalks).toHaveLength(0);
        // by hand: always pay the full ask, the worst case for the budget
        for (const talk of [...lg.staffTalks]) acceptStaffTalk(lg, talk.staffId);
        resolveStaffOffers(lg);
        for (const s of staffOfTeam(lg, t.id)) if (s.signed === lg.season) {
          signed++;
          expect(s.years).toBeGreaterThan(0);
          expect(s.salary).toBeLessThanOrEqual(staffPayCap(s, t.divisionId) + 5000);
        }
        expect(staffPayroll(lg, t.id)).toBeLessThanOrEqual(staffPool(lg, t));
        lg.season++;
      }
      expect(signed).toBeGreaterThan(auto ? 100 : 5);
    }
  }, 120_000);

  it('upgrades an older save, turning open offers into talks', () => {
    const { lg, s } = setup(210);
    offer(lg, s.id, s.salary + 50_000);
    delete (lg as Partial<League>).staffTalks;
    lg.version = 11;
    migrate(lg);
    expect(staffTalk(lg, s.id)?.salary).toBe(s.salary + 50_000);
    expect(askingSalary(s, 1)).toBeGreaterThan(0);
  });
});
