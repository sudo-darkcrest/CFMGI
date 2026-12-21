import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { migrate } from '../src/engine/migrate';
import { allTime, coachCareers, headToHead, hofScore, opponents } from '../src/engine/history';
import { SAVE_VERSION } from '../src/data/balance';
import type { League } from '../src/engine/types';

const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('history and records', () => {
  const lg = newLeague(opts(77));
  it('keeps team seasons, head-to-head and record books through a season', () => {
    let n = 0;
    while (lg.phase !== 'offseason' && n++ < 30) advanceWeek(lg);
    const played = lg.games.filter(g => g.played).length;
    const h2hGames = Object.values(lg.h2h).reduce((a, h) => a + h[0] + h[1], 0);
    expect(h2hGames).toBe(played - lg.games.filter(g => g.played && g.home_box!.pts === g.away_box!.pts).length);
    for (const t of lg.teams) expect(lg.teamSeasons[t.id]).toHaveLength(1);
    const champ = lg.post!.brackets[0].champion!;
    expect(lg.teamSeasons[champ][0][10]).toBe('National champions');
    expect(allTime(lg, champ).natl).toBe(1);
    const me = lg.userTeamId;
    const opp = opponents(lg, me);
    expect(opp.length).toBeGreaterThanOrEqual(10);
    const h = headToHead(lg, me, opp[0].teamId)!;
    expect(h.w + h.l).toBeGreaterThan(0);
    // single-game records exist league-wide and per team, sorted best first
    const ryd = lg.records.league.g.ryd;
    expect(ryd.length).toBe(10);
    for (let i = 1; i < ryd.length; i++) expect(ryd[i - 1][0]).toBeGreaterThanOrEqual(ryd[i][0]);
    expect(ryd[0][0]).toBeGreaterThan(150);
    expect(lg.records.teams[me].g.pyd.length).toBeGreaterThan(0);
    expect(lg.achievements.some(a => a.id === 'first')).toBe(true);
    const careers = coachCareers(lg);
    expect(careers.get(lg.userCoachId)?.seasons).toBe(1);
    expect(careers.size).toBeGreaterThan(300);
  }, 120000);

  it('fills season and career records and the Hall of Fame in the offseason', () => {
    advanceWeek(lg); // carousel
    advanceWeek(lg); // departures
    expect(lg.records.league.s.pyd[0][0]).toBeGreaterThan(2500);
    expect(lg.records.league.c.ryd.length).toBe(10);
    // a made-up superstar career gets in, a nobody doesn't
    const star = { pos: 'QB', career: [], awards: ['2027 Gridiron Trophy (Player of the Year)', '2027 All-American (1st team)', '2028 draft: Round 1, pick 1 by X'] } as never;
    const nobody = { pos: 'QB', career: [], awards: [] } as never;
    expect(hofScore(star)).toBeGreaterThanOrEqual(46);
    expect(hofScore(nobody)).toBe(0);
  }, 60000);

  it('upgrades a v6 save', () => {
    const old = JSON.parse(JSON.stringify(newLeague(opts(5)))) as League & Record<string, unknown>;
    for (const k of ['teamSeasons', 'h2h', 'records', 'legends', 'coachNames', 'achievements', 'tutorial']) delete old[k];
    old.version = 6;
    old.history = [{ season: 2026, divisionNo1: [], confChamps: [], user: { teamId: old.userTeamId, record: '9-3', confRecord: '6-2', finalRank: 18, confChamp: false, post: 'Won the Test Bowl' } }];
    const lg2 = migrate(old);
    expect(lg2.version).toBe(SAVE_VERSION);
    expect(lg2.teamSeasons[old.userTeamId][0].slice(0, 3)).toEqual([2026, 9, 3]);
    expect(lg2.records.league.g).toEqual({});
    expect(lg2.tutorial).toBeUndefined();
  });
});
