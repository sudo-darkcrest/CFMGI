import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { checkRetirement, chooseSuccessor, successorCandidates } from '../src/engine/retirement';
import { userCoach } from '../src/engine/program';
import { advanceWeek } from '../src/engine/season';
import { RETIRE } from '../src/data/balance';
const opts = (seed: number) => ({ seed, coach: { first: 'Old', last: 'Timer', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('coach retirement', () => {
  it('candidates include a coordinator and a young coach; handing over keeps the school and career going', () => {
    const lg = newLeague(opts(61));
    const c = userCoach(lg);
    const team = lg.userTeamId;
    const list = successorCandidates(lg);
    expect(list.some(s => s.kind === 'young')).toBe(true);
    expect(list.some(s => s.kind === 'coordinator')).toBe(true);
    // not old enough and not asked: nothing happens
    expect(checkRetirement(lg)).toEqual([]);
    c.age = RETIRE.forcedAge;
    expect(checkRetirement(lg)[0]).toContain('retiring');
    const pick = lg.job.successors!.findIndex(s => s.kind === 'coordinator');
    const s = lg.job.successors![pick];
    const staffBefore = lg.staff.length;
    chooseSuccessor(lg, pick);
    const n = userCoach(lg);
    expect(n.id).not.toBe(c.id);
    expect(`${n.first} ${n.last}`).toBe(`${s.first} ${s.last}`);
    expect(n.teamId).toBe(team);
    expect(lg.userTeamId).toBe(team);
    expect(lg.staff.length).toBe(staffBefore - 1);
    expect(lg.job.lineage![0].name).toBe('Old Timer');
    expect(lg.job.successors).toBeUndefined();
    expect(lg.coaches.filter(x => x.isUser).length).toBe(1);
  });
  it('a full offseason with the retire box ticked hands over automatically', () => {
    const lg = newLeague(opts(62));
    userCoach(lg).age = 60;
    lg.job.retire = true;
    const first = userCoach(lg).id;
    const start = lg.season;
    for (let guard = 0; lg.season === start && guard < 60; guard++) advanceWeek(lg);
    expect(userCoach(lg).id).not.toBe(first);
    expect(lg.job.lineage?.length).toBe(1);
    // the new coach plays on
    for (let w = 0; w < 2; w++) advanceWeek(lg);
  }, 120_000);
});
