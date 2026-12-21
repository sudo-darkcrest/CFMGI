import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { generateLeague } from '../src/gen/league';
import { packLeague, unpackLeague } from '../src/engine/saveCodec';
import { deleteSave, listSaves, loadLeague, saveLeague } from '../src/data/db';
import { SAVE_VERSION } from '../src/data/balance';

const lg = generateLeague({ seed: 99, careerMode: 'program', start: 'climb', coach: { first: 'Sam', last: 'Rivers', age: 45, hometown: 'Ashford', background: 'Motivator' } });

describe('saves', () => {
  it('round-trips a league through the gzip save format', async () => {
    const back = await unpackLeague(await packLeague(lg));
    expect(back).toEqual(lg);
  });

  it('rejects files that are not saves', async () => {
    const bytes = new Uint8Array(await new Response(new Blob(['{"x":1}']).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    await expect(unpackLeague(bytes)).rejects.toThrow(/not a Gridiron Dynasty save/);
  });

  it('stores several slots locally and loads them back', async () => {
    const other = generateLeague({ seed: 5, careerMode: 'coach', start: 'pick', coach: { first: 'A', last: 'B', age: 30, hometown: 'X', background: 'Recruiter' } });
    await saveLeague(lg);
    await saveLeague(other);
    const list = await listSaves();
    expect(list.map(s => s.id).sort()).toEqual([lg.id, other.id].sort());
    expect(list.find(s => s.id === lg.id)!.team).toBe(lg.teams[lg.userTeamId - 1].school);
    const loaded = await loadLeague(lg.id);
    expect(Object.keys(loaded.players).length).toBe(Object.keys(lg.players).length);
    await deleteSave(other.id);
    expect((await listSaves()).length).toBe(1);
  });
});

describe('old saves', () => {
  it('upgrades a milestone 1 save (players as a list, no games) into a playable season', async () => {
    const v2 = generateLeague({ seed: 3, careerMode: 'coach', start: 'pick', coach: { first: 'A', last: 'B', age: 30, hometown: 'X', background: 'Recruiter' } });
    const v1 = { ...v2, version: 1, players: Object.values(v2.players).map(({ career: _c, ...p }) => p) } as Record<string, unknown>;
    for (const k of ['games', 'seasonStats', 'polls', 'history', 'alumni', 'news']) delete v1[k];
    const bytes = new Uint8Array(await new Response(new Blob([JSON.stringify(v1)]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const up = await unpackLeague(bytes);
    expect(up.version).toBe(SAVE_VERSION);
    expect(up.settings.gameMode).toBe("key");
    expect(up.games.length).toBeGreaterThan(2000);
    expect(up.players[10].career).toEqual([]);
    expect(up.polls[0].length).toBe(3);
  });
});
