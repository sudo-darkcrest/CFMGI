import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { playByPlayGame, startLive, step, simLive, needsUserCall } from '../src/engine/pbp';
import { STAT_KEYS } from '../src/data/balance';

const opts = { seed: 7, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Play caller' as const }, careerMode: 'coach' as const, start: 'pick' as const };

describe('play-by-play engine', () => {
  const lg = newLeague(opts);
  const games = lg.games.filter(g => g.week <= 3 && g.divisionId === 1);

  it('plays complete games with sensible totals', () => {
    let pts = 0, yds = 0, plays = 0, pyd = 0, ryd = 0, to = 0, ot = 0, n = 0, logLen = 0, top = 0;
    for (const [i, g] of games.entries()) {
      const r = playByPlayGame(lg, g, 1000 + i);
      expect(r.home.pts).not.toBe(r.away.pts);
      for (const b of [r.home, r.away]) { pts += b.pts; yds += b.yds; plays += b.plays; pyd += b.pyd; ryd += b.ryd; to += b.to; top += b.top; n++; }
      if (r.ot) ot++;
      logLen += r.log.length;
      expect(r.home.q.reduce((a, b) => a + b, 0)).toBe(r.home.pts);
    }
    const avg = (x: number) => Math.round((x / n) * 10) / 10;
    const stats = { pts: avg(pts), yds: avg(yds), plays: avg(plays), pyd: avg(pyd), ryd: avg(ryd), to: avg(to), top: avg(top), ot, games: games.length, log: Math.round(logLen / games.length) };
    console.log(stats);
    expect(stats.pts).toBeGreaterThan(18); expect(stats.pts).toBeLessThan(40);
    expect(stats.yds).toBeGreaterThan(280); expect(stats.yds).toBeLessThan(500);
    expect(stats.plays).toBeGreaterThan(55); expect(stats.plays).toBeLessThan(90);
  });

  it('records player stats that match the box score', () => {
    const g = games[0];
    const r = playByPlayGame(lg, g, 5);
    const pydIdx = STAT_KEYS.indexOf('pyd');
    let homePyd = 0;
    for (const [pid, line] of r.lines) if (lg.players[pid].teamId === g.home) homePyd += line[pydIdx];
    expect(homePyd).toBe(r.home.pyd);
  });

  it('is deterministic for a seed and accepts user calls', () => {
    const g = games[1];
    const a = playByPlayGame(lg, g, 99), b = playByPlayGame(lg, g, 99);
    expect(a.home.pts).toBe(b.home.pts); expect(a.log.length).toBe(b.log.length);
    const live = startLive(lg, g, 3);
    let asked = 0;
    while (live.phase !== 'over') {
      const who = needsUserCall({ ...lg, userTeamId: g.home }, live, 'full');
      if (who === 'offense' && live.phase === 'play') { asked++; step(lg, live, { off: 'Shotgun Spread|Slants' }); }
      else if (who === 'defense') { asked++; step(lg, live, { def: 'cover0' }); }
      else step(lg, live);
    }
    expect(asked).toBeGreaterThan(40);
    simLive(lg, live);
    expect(live.phase).toBe('over');
  });
});

describe('random user calls never break a game', () => {
  it('finishes every game with any mix of calls', async () => {
    const { makeRng } = await import('../src/engine/rng');
    const { DEF_CALLS, playbookFor } = await import('../src/data/playbook');
    const lg = newLeague({ ...opts, seed: 11 });
    const rng = makeRng(5);
    for (const g of lg.games.filter(x => x.week <= 2).slice(0, 80)) {
      const L = { ...lg, userTeamId: g.home };
      const live = startLive(L, g, rng.int(1, 1e9));
      let guard = 0;
      while (live.phase !== 'over' && guard++ < 2000) {
        const who = needsUserCall(L, live, rng.chance(0.5) ? 'full' : 'key');
        const book = playbookFor(L.teams[live.poss - 1].offScheme);
        if (who === 'offense') step(L, live, { off: live.phase === 'pat' ? rng.pick(['XP', 'TWO']) : rng.chance(0.1) ? rng.pick(['PUNT', 'FG', 'KNEEL']) : rng.pick(book).id });
        else if (who === 'defense') step(L, live, { def: rng.pick(DEF_CALLS).id });
        else if (rng.chance(0.3)) simLive(L, live, 'key'); else step(L, live);
      }
      expect(live.phase).toBe('over');
      expect(live.home_box.pts).not.toBe(live.away_box.pts);
    }
  });

  it('keeps a play log for the user game after a week is played', async () => {
    const { advanceWeek } = await import('../src/engine/season');
    const lg = newLeague({ ...opts, seed: 21 });
    for (let w = 0; w < 3; w++) {
      const r = advanceWeek(lg);
      if (r.userGame) { expect(r.userGame.log?.length).toBeGreaterThan(100); return; }
    }
    throw new Error('no user game in three weeks');
  });
});
