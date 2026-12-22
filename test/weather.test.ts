import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { weatherFor } from '../src/engine/weather';
import { simGame } from '../src/engine/sim';
import { makeRng } from '../src/engine/rng';
import { WEATHER } from '../src/data/balance';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('weather', () => {
  it('is steady per game, mixes kinds, snows only late up north, and cuts scoring', () => {
    const lg = newLeague(opts(81));
    const counts: Record<string, number> = {};
    for (const g of lg.games) {
      const w = weatherFor(lg, g);
      expect(weatherFor(lg, g)).toEqual(w);
      counts[w.kind] = (counts[w.kind] ?? 0) + 1;
      if (w.kind === 'snow') { expect(g.week).toBeGreaterThanOrEqual(10); expect(WEATHER.cold).toContain(lg.teams[g.home - 1].state); }
    }
    expect(counts.clear).toBeGreaterThan(lg.games.length * 0.5);
    expect(counts.rain).toBeGreaterThan(0);
    expect(counts.wind).toBeGreaterThan(0);
    // same matchup, clear vs forced snow
    const g = lg.games.find(x => x.week === 1 && weatherFor(lg, x).kind === 'clear')!;
    const pts = (snow: boolean) => {
      const saved = WEATHER.effects.clear;
      if (snow) (WEATHER.effects as Record<string, unknown>).clear = WEATHER.effects.snow;
      let t = 0;
      for (let i = 0; i < 300; i++) { const r = simGame(lg, g, makeRng(i + 1)); t += r.home.pts + r.away.pts; }
      (WEATHER.effects as Record<string, unknown>).clear = saved;
      return t / 300;
    };
    const clear = pts(false), snow = pts(true);
    console.log('avg points clear', clear.toFixed(1), 'snow', snow.toFixed(1), counts);
    expect(snow).toBeLessThan(clear - 3);
  }, 120_000);
});
