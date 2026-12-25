import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { recordGame } from '../src/engine/history';
import { migrate } from '../src/engine/migrate';
import { ensureRivalries, rivalryOf, rivalrySecurity, rivalrySeries } from '../src/engine/rivalry';
import type { Game, TeamBox } from '../src/engine/types';

const mk = (seed: number) => newLeague({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' }, careerMode: 'coach', start: 'pick' });
const box = (pts: number): TeamBox => ({ q: [pts, 0, 0, 0], pts, yds: 0, pyd: 0, ryd: 0, fd: 0, to: 0, third: [0, 0], pen: 0, penYds: 0, top: 0, plays: 0 });

describe('rivalry trophies', () => {
  const lg = mk(5);
  const me = lg.userTeamId, rival = lg.teams[me - 1].rivals[0];
  const game = (us: number, them: number, season: number): Game => ({ id: 1, season, week: 13, divisionId: 1, kind: 'regular', home: me, away: rival, neutral: false, conf: true, rivalry: true, played: true, home_box: box(us), away_box: box(them) });

  it('gives every pair of rivals its own trophy', () => {
    const all = Object.values(lg.rivalries!);
    expect(all.length).toBeGreaterThan(150);
    expect(new Set(all.map(r => r.name)).size).toBe(all.length);
    for (const t of lg.teams) for (const r of t.rivals) expect(rivalryOf(lg, t.id, r)).toBeTruthy();
    const before = JSON.stringify(lg.rivalries);
    ensureRivalries(lg);
    expect(JSON.stringify(lg.rivalries)).toBe(before);
  });

  it('hands the trophy to the winner and keeps the series', () => {
    recordGame(lg, game(20, 10, lg.season), []);
    expect(rivalrySeries(lg, me, rival)).toMatchObject({ w: 1, l: 0, has: true });
    expect(rivalrySecurity(lg)!.delta).toBeGreaterThan(0);
    recordGame(lg, game(24, 10, lg.season + 1), []);
    expect(rivalryOf(lg, me, rival)!.streak).toBe(2);
    recordGame(lg, game(7, 10, lg.season + 2), []);
    expect(rivalrySeries(lg, me, rival)).toMatchObject({ w: 2, l: 1, has: false });
    expect(rivalrySeries(lg, rival, me)).toMatchObject({ w: 1, l: 2, has: true });
    expect(lg.rivalryLog!.map(x => x.won)).toEqual([true, true, false]);
  });

  it('leaves the trophy alone when the rivals meet in another game', () => {
    const before = JSON.stringify(rivalryOf(lg, me, rival));
    recordGame(lg, { ...game(30, 0, lg.season + 3), rivalry: false, kind: 'confChamp' }, []);
    expect(JSON.stringify(rivalryOf(lg, me, rival))).toBe(before);
  });

  it('adds trophies to older saves, counting games already played', () => {
    const old = mk(6);
    const a = old.userTeamId, b = old.teams[a - 1].rivals[0];
    delete old.rivalries; old.version = 12;
    old.h2h = { [`${Math.min(a, b)}-${Math.max(a, b)}`]: [3, 1, 2030, 21, 14] };
    migrate(old);
    const r = rivalryOf(old, a, b)!;
    expect(r).toMatchObject({ w: [3, 1], holder: Math.min(a, b), since: 2030 });
  });
});
