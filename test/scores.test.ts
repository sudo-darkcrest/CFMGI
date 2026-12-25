import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { playByPlayGame } from '../src/engine/pbp';
import { blowoutEase, simGame } from '../src/engine/sim';
import { makeRng } from '../src/engine/rng';
import { teamRatings } from '../src/engine/team';
import { BLOWOUT } from '../src/data/balance';

const lg = newLeague({ seed: 77, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' }, careerMode: 'coach', start: 'pick' });
const ids = lg.teams.filter(t => t.divisionId === 1).map(t => t.id);
const ovr = new Map(ids.map(i => [i, teamRatings(lg, lg.teams[i - 1]).ovr]));

/** Home margins for games on a neutral field where the home team is `gap` points better. */
function margins(engine: 'play' | 'quick', gap: number, n: number): number[] {
  const rng = makeRng(5 + gap), out: number[] = [];
  while (out.length < n) {
    const home = rng.pick(ids), away = rng.pick(ids);
    if (home === away || ovr.get(home)! - ovr.get(away)! !== gap) continue;
    const g = { ...lg.games[0], id: 800_000 + out.length, home, away, neutral: true };
    lg.games.push(g);
    const r = engine === 'play' ? playByPlayGame(lg, g, 900 + out.length) : simGame(lg, g, makeRng(900 + out.length));
    lg.games.pop();
    out.push(r.home.pts - r.away.pts);
  }
  return out;
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => Math.sqrt(mean(xs.map(x => (x - mean(xs)) ** 2)));

describe('score spread', () => {
  for (const [engine, n] of [['play', 160], ['quick', 600]] as const) {
    it(`keeps even games close and still lets the better team win (${engine})`, () => {
      const even = margins(engine, 0, n);
      expect(Math.abs(mean(even))).toBeLessThan(5);
      expect(sd(even)).toBeGreaterThan(12);
      expect(sd(even)).toBeLessThan(19);
      const better = margins(engine, 6, n);
      const wins = better.filter(m => m > 0).length / n;
      expect(wins).toBeGreaterThan(0.72);
      expect(wins).toBeLessThan(0.94);
      expect(mean(better)).toBeLessThan(23);
    }, 60_000);
  }

  it('eases off only once a lead is out of hand', () => {
    expect(blowoutEase(BLOWOUT.from)).toBeCloseTo(0);
    expect(blowoutEase(BLOWOUT.from + 4)).toBeCloseTo(4 * BLOWOUT.perPoint);
    expect(blowoutEase(-90)).toBe(-BLOWOUT.max);
  });
});
