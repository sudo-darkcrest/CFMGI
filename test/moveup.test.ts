import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { applyToMoveUp, dropWarning, moveStatus, runMoves } from '../src/engine/divisionMove';
import { makeRng } from '../src/engine/rng';
import { advanceWeek } from '../src/engine/season';
import type { League, Team } from '../src/engine/types';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'program' as const, start: 'pick' as const });

function makeEligible(lg: League, t: Team) {
  lg.teamSeasons[t.id] = [1, 2, 3, 4].map(s => [lg.season - 4 + s, 11, 1, 8, 0, 400, 150, 3, s % 2, 1, ''] as never);
  t.prestige = Math.max(t.prestige, 45);
  for (const k of Object.keys(t.facilities) as (keyof Team['facilities'])[]) t.facilities[k] = 7;
}

describe('moving up a division', () => {
  it('your school applies, pays both fees and moves at the next season start', () => {
    const lg = newLeague(opts(31));
    const d2 = lg.teams.find(t => t.divisionId === 2)!;
    const me = lg.teams[lg.userTeamId - 1];
    // become that D2 school for the test
    lg.userTeamId = d2.id; lg.coaches.find(c => c.id === lg.userCoachId)!.teamId = d2.id;
    void me;
    expect(moveStatus(lg, d2).ok).toBe(false);
    makeEligible(lg, d2);
    lg.finance.cash = d2.budget * 2;
    lg.phase = 'offseason';
    const st = moveStatus(lg, d2);
    expect(st.checks.filter(c => !c.ok)).toEqual([]);
    const cash = lg.finance.cash, budget = d2.budget, oldConf = d2.conferenceId;
    const conf = st.conferences[0];
    expect(applyToMoveUp(lg, conf.id)).toContain('Accepted');
    expect(lg.finance.cash).toBe(cash - st.divisionFee - st.conferenceFee);
    expect(d2.divisionId).toBe(2);
    runMoves(lg, makeRng(1));
    expect(d2.divisionId).toBe(1);
    expect(d2.conferenceId).toBe(conf.id);
    expect(lg.conferences[oldConf - 1].teamIds).not.toContain(d2.id);
    expect(conf.teamIds).toContain(d2.id);
    expect(d2.budget).toBeGreaterThan(budget);
    // the old seasons no longer count
    expect(moveStatus(lg, d2).target).toBe(null);
  });
  it('computer schools move up when they qualify, at most one per division a season', () => {
    const lg = newLeague(opts(32));
    const d3 = lg.teams.filter(t => t.divisionId === 3 && t.id !== lg.userTeamId).slice(0, 5);
    for (const t of d3) makeEligible(lg, t);
    let moved = 0;
    for (let i = 0; i < 6; i++) { lg.season++; moved += runMoves(lg, makeRng(i + 5)).length; }
    expect(moved).toBeGreaterThan(0);
    expect(d3.filter(t => t.divisionId === 2).length).toBe(moved);
    expect(lg.teams.filter(t => t.divisionId === 2).length).toBe(120 + moved);
  });
  it('a season still plays after schools move', () => {
    const lg = newLeague(opts(33));
    const t = lg.teams.find(x => x.divisionId === 3 && x.id !== lg.userTeamId)!;
    makeEligible(lg, t);
    for (let i = 0; i < 10; i++) runMoves(lg, makeRng(i));
    for (let i = 0; i < 3; i++) advanceWeek(lg);
    expect(lg.games.filter(g => g.played).length).toBeGreaterThan(0);
  });
});

describe('dropping down a division', () => {
  it('the worst schools drop when a division is too big, and your school gets a warning first', () => {
    const lg = newLeague(opts(34));
    // grow Division II past its normal size
    const ups = lg.teams.filter(t => t.divisionId === 3 && t.id !== lg.userTeamId).slice(0, 3);
    const d2conf = lg.conferences.find(c => c.divisionId === 2)!;
    for (const t of ups) { lg.conferences[t.conferenceId - 1].teamIds = lg.conferences[t.conferenceId - 1].teamIds.filter(x => x !== t.id); d2conf.teamIds.push(t.id); t.divisionId = 2; t.conferenceId = d2conf.id; t.movedUp = lg.season; }
    const me = lg.teams.find(t => t.divisionId === 2 && !ups.includes(t))!;
    lg.userTeamId = me.id;
    me.prestige = 12;
    lg.teamSeasons[me.id] = [[lg.season - 2, 2, 10, 1, 7, 100, 300, 0, 0, 1, ''], [lg.season - 1, 3, 9, 1, 7, 100, 300, 0, 0, 1, '']] as never;
    expect(dropWarning(lg, me).level).toBe('watch');
    lg.teamSeasons[me.id] = [1, 2, 3, 4].map(s => [lg.season - 5 + s, 1, 11, 0, 8, 100, 400, 0, 0, 1, ''] as never);
    expect(dropWarning(lg, me).level).toBe('danger');
    runMoves(lg, makeRng(3));
    expect(me.divisionId).toBe(3);
    expect(dropWarning(lg, me).level).toBe('');
    expect(lg.teams.filter(t => t.divisionId === 2).length).toBeLessThanOrEqual(122);
  });
});
