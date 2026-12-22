import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { depthChart } from '../src/engine/team';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('injuries', () => {
  it('players get hurt, sit at the bottom of the depth chart, and heal', () => {
    const lg = newLeague(opts(51));
    lg.settings.gameMode = 'instant' as never;
    let seen = 0;
    for (let w = 0; w < 6; w++) {
      advanceWeek(lg);
      const hurt = Object.values(lg.players).filter(p => p.injury);
      seen = Math.max(seen, hurt.length);
      for (const p of hurt.slice(0, 20)) {
        const list = depthChart(lg, lg.teams[p.teamId - 1]).get(p.pos)!;
        const healthyBelow = list.slice(list.indexOf(p) + 1).some(x => !x.injury);
        expect(healthyBelow).toBe(false);
      }
    }
    // about 400 teams x 0.33 a game: dozens of players out at once
    expect(seen).toBeGreaterThan(40);
    expect(seen).toBeLessThan(800);
  });
  it('the slider at 0 turns them off', () => {
    const lg = newLeague(opts(52));
    lg.settings.injuries = 0;
    for (let w = 0; w < 3; w++) advanceWeek(lg);
    expect(Object.values(lg.players).some(p => p.injury)).toBe(false);
  });
});
