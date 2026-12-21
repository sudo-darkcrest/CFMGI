import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek, newSeason } from '../src/engine/season';
import { migrate } from '../src/engine/migrate';
import { academyCandidates, academyOf, academyPlayers, academySlots, promote, sendToAcademy, upgradeAcademy } from '../src/engine/academy';
import { createSchool, type SchoolSpec } from '../src/engine/createSchool';
import { SAVE_VERSION } from '../src/data/balance';
import type { League } from '../src/engine/types';

const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });
const spec = (over: Partial<SchoolSpec>): SchoolSpec => ({
  school: 'Iron Mountain State', short: 'Iron Mountain', mascot: 'Miners', abbr: 'IMS', city: 'Iron Mountain', state: 'CO',
  colors: ['#123456', '#abcdef'], logo: { shape: 2, mark: 0, icon: 3 }, prestige: 70, conferenceId: 1, ...over,
});

describe('player academy', () => {
  const lg = newLeague(opts(41));
  it('runs a season with the academy: finds, develops, promotes', () => {
    let n = 0;
    while (!(lg.phase === 'offseason' && lg.offStep === 2) && n++ < 40) advanceWeek(lg); // through departures
    const a = academyOf(lg);
    expect(a.players.length).toBeGreaterThan(0); // home-grown find
    const found = academyPlayers(lg)[0];
    expect(lg.teams[lg.userTeamId - 1].roster).not.toContain(found.id);
    advanceWeek(lg); // portal
    advanceWeek(lg); // signing day
    const t = lg.teams[lg.userTeamId - 1];
    expect(t.roster.length).toBeLessThanOrEqual(85);
    // send a freshman by hand
    a.auto = false;
    const fr = academyCandidates(lg)[0];
    if (fr && a.players.length < academySlots(a)) {
      expect(sendToAcademy(lg, fr.id)).toContain('joined the academy');
      expect(t.roster).not.toContain(fr.id);
    }
    const before = found.ovr;
    advanceWeek(lg); // camp
    expect(found.ovr).toBeGreaterThanOrEqual(before);
    lg.finance.cash = 1e9;
    expect(upgradeAcademy(lg)).toContain('level 2');
    expect(academySlots(a)).toBe(6);
    // promote needs room
    if (t.roster.length < 85) { expect(promote(lg, found.id)).toContain('joined the team'); expect(t.roster).toContain(found.id); expect(found.academy).toBeUndefined(); }
    newSeason(lg);
    expect(lg.phase).toBe('preseason');
  }, 120000);
});

describe('create a school', () => {
  it('adds a new school that gets a roster, coach and a full schedule next season', () => {
    const lg = newLeague(opts(9));
    lg.phase = 'offseason'; lg.offStep = 5;
    const n = lg.teams.length;
    const msg = createSchool(lg, spec({ conferenceId: 2 }));
    expect(msg).toContain('joined');
    const t = lg.teams[n];
    expect(t.id).toBe(n + 1);
    expect(t.roster.length).toBeGreaterThan(40);
    expect(lg.conferences[1].teamIds).toContain(t.id);
    expect(lg.coaches.some(c => c.teamId === t.id && c.role === 'HC')).toBe(true);
    expect(createSchool(lg, spec({ conferenceId: 2 }))).toContain('already');
    newSeason(lg);
    const games = lg.games.filter(g => g.home === t.id || g.away === t.id);
    expect(games.length).toBeGreaterThanOrEqual(11);
    let k = 0;
    while (lg.phase !== 'offseason' && k++ < 30) advanceWeek(lg);
    expect(lg.teamSeasons[t.id]).toHaveLength(1);
  }, 120000);

  it('replaces a school (including your own) and keeps prestige inside the division range', () => {
    const lg = newLeague(opts(10));
    const victim = lg.teams.find(t => t.divisionId === 3 && t.id !== lg.userTeamId)!;
    expect(createSchool(lg, spec({ replaceId: victim.id, prestige: 99, newRoster: true }))).toContain('takes the place');
    expect(victim.school).toBe('Iron Mountain State');
    expect(victim.prestige).toBeLessThanOrEqual(45);
    const mine = lg.teams[lg.userTeamId - 1];
    expect(createSchool(lg, spec({ school: 'My U', abbr: 'MYU', replaceId: mine.id, prestige: 60 }))).toContain('takes the place');
    expect(mine.school).toBe('My U');
    lg.phase = 'regular';
    expect(createSchool(lg, spec({ school: 'Nope', abbr: 'NOP', conferenceId: 1 }))).toContain('offseason');
  });

  it('upgrades a v7 save', () => {
    const old = JSON.parse(JSON.stringify(newLeague(opts(5)))) as League & Record<string, unknown>;
    delete (old as Record<string, unknown>).academy; old.version = 7;
    const lg2 = migrate(old);
    expect(lg2.version).toBe(SAVE_VERSION);
    expect(lg2.academy.level).toBe(1);
  });
});
