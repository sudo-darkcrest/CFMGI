import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { migrate } from '../src/engine/migrate';
import { OLD_CONFERENCE_NAMES } from '../src/data/names';
import type { League } from '../src/engine/types';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('conference names', () => {
  it('new leagues use made-up names with unique codes', () => {
    const lg = newLeague(opts(3));
    const names = lg.conferences.map(c => c.name);
    expect(names.some(n => n.includes('Mountain West') || n.includes('Sun Belt'))).toBe(false);
    expect(new Set(lg.conferences.map(c => c.abbr)).size).toBe(lg.conferences.length);
    expect(new Set(names).size).toBe(names.length);
  });
  it('old saves get the old names replaced, but a renamed conference keeps its name', () => {
    const lg = JSON.parse(JSON.stringify(newLeague(opts(4)))) as League;
    lg.conferences[0].name = 'Mountain West Conference'; lg.conferences[0].abbr = 'MWC';
    lg.conferences[1].name = 'Jay Super League';
    lg.conferences[2].name = 'Sun Belt Alliance Conference'; lg.conferences[2].abbr = 'Sun';
    lg.version = 8;
    migrate(lg);
    expect(lg.conferences[0].name).not.toContain('Mountain West');
    expect(lg.conferences[0].abbr).not.toBe('MWC');
    expect(lg.conferences[1].name).toBe('Jay Super League');
    expect(lg.conferences[2].name).not.toContain('Sun Belt');
    expect(lg.conferences[2].abbr).toBe('Sun');
    expect(lg.conferences.some(c => OLD_CONFERENCE_NAMES.some(n => c.name === `${n} Conference`))).toBe(false);
    expect(new Set(lg.conferences.map(c => c.name)).size).toBe(lg.conferences.length);
  });
});
