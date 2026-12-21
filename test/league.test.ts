import { describe, expect, it } from 'vitest';
import { generateLeague, setUserTeam } from '../src/gen/league';
import { calcOvr } from '../src/engine/player';
import { makeRng } from '../src/engine/rng';
import type { NewGameOptions } from '../src/engine/types';

const opts: NewGameOptions = {
  seed: 12345, careerMode: 'coach', start: 'pick',
  coach: { first: 'Test', last: 'Coach', age: 40, hometown: 'Ashford', background: 'Recruiter' },
};

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = makeRng(7), b = makeRng(7);
    expect([a.next(), a.next(), a.int(1, 99)]).toEqual([b.next(), b.next(), b.int(1, 99)]);
  });
});

describe('league generator', () => {
  const lg = generateLeague(opts);

  it('builds three divisions of the right size', () => {
    expect(lg.divisions.map(d => lg.teams.filter(t => t.divisionId === d.id).length)).toEqual([130, 120, 150]);
    expect(lg.conferences.length).toBe(32);
  });

  it('gives every team a full, numbered roster', () => {
    const d1 = lg.teams.find(t => t.divisionId === 1)!;
    expect(d1.roster.length).toBe(85);
    for (const t of lg.teams.slice(0, 50)) {
      const nums = t.roster.map(id => lg.players[id].num);
      expect(new Set(nums).size).toBe(nums.length);
    }
  });

  it('has unique school names and abbreviations', () => {
    expect(new Set(lg.teams.map(t => t.school)).size).toBe(lg.teams.length);
    expect(new Set(lg.teams.map(t => t.abbr)).size).toBe(lg.teams.length);
  });

  it('keeps ratings in 1-99 and OVR consistent', () => {
    for (const p of Object.values(lg.players).slice(0, 2000)) {
      expect(Math.min(...p.ratings)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...p.ratings)).toBeLessThanOrEqual(99);
      expect(p.ovr).toBe(calcOvr(p.pos, p.ratings));
      expect(p.potential).toBeGreaterThanOrEqual(p.ovr);
    }
  });

  it('makes Division I better than Division III on average', () => {
    const avg = (div: number) => {
      const ps = Object.values(lg.players).filter(p => lg.teams[p.teamId - 1].divisionId === div);
      return ps.reduce((s, p) => s + p.ovr, 0) / ps.length;
    };
    expect(avg(1)).toBeGreaterThan(avg(2));
    expect(avg(2)).toBeGreaterThan(avg(3));
  });

  it('is the same league for the same seed', () => {
    const again = generateLeague(opts);
    expect(again.teams.map(t => t.school)).toEqual(lg.teams.map(t => t.school));
    expect(again.players[500].ratings).toEqual(lg.players[500].ratings);
  });

  it('starts climb careers at a weak Division III school', () => {
    const c = generateLeague({ ...opts, start: 'climb' });
    const t = c.teams[c.userTeamId - 1];
    expect(t.divisionId).toBe(3);
    expect(t.prestige).toBeLessThan(25);
  });

  it('moves the user coach when picking a school', () => {
    const l = generateLeague(opts);
    setUserTeam(l, 42);
    const hcs = l.coaches.filter(c => c.teamId === 42 && c.role === 'HC');
    expect(hcs.length).toBe(1);
    expect(hcs[0].isUser).toBe(true);
    expect(l.coaches.filter(c => c.teamId === 1 && c.role === 'HC').length).toBe(1);
  });
});
