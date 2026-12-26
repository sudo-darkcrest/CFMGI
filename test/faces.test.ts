import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateLeague } from '../src/gen/league';
import { migrate } from '../src/engine/migrate';
import { COACH_FACES, PLAYER_FACES, faceIndex } from '../src/ui/components/common';

const pad = (i: number) => String(i).padStart(2, '0');

describe('drawn faces', () => {
  it('has a picture for every face', () => {
    for (let i = 0; i < PLAYER_FACES; i++) expect(existsSync(`public/faces/players/${pad(i)}.webp`), `player ${i}`).toBe(true);
    for (let i = 0; i < COACH_FACES; i++) expect(existsSync(`public/faces/coaches/${pad(i)}.webp`), `coach ${i}`).toBe(true);
  });

  it('uses every player face in a new league', () => {
    const lg = generateLeague({ seed: 8, careerMode: 'program', start: 'climb', coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Motivator' } });
    const used = new Set(Object.values(lg.players).map(p => faceIndex('player', p.id, undefined, lg.newFacesFrom)));
    expect(used.size).toBe(PLAYER_FACES);
  });

  it('keeps the face of everyone already in an older save, and gives newcomers the new ones', () => {
    const lg = generateLeague({ seed: 9, careerMode: 'program', start: 'climb', coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Motivator' } });
    lg.version = 13;
    migrate(lg);
    const first = lg.nextIds.player;
    expect(lg.newFacesFrom).toBe(first);
    // faces these ids had when there were 96 drawings
    expect([1, 2, 500, 12345].map(id => faceIndex('player', id, undefined, first))).toEqual([3,86,39,27]);
    for (let id = 1; id < first; id++) expect(faceIndex('player', id, undefined, first)).toBeLessThan(96);
    const fresh = new Set(Array.from({ length: 3000 }, (_, i) => faceIndex('player', first + i, undefined, first)));
    expect(fresh.size).toBe(PLAYER_FACES);
  });
});
