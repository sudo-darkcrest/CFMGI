// Turns a League into a gzip-compressed blob and back. Used for cloud sync
// and for the .gdsave export file. Works in browsers and in Node 18+.

import { SAVE_VERSION } from '../data/balance';
import { migrate } from './migrate';
import type { League } from './types';

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const body = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function packLeague(lg: League): Promise<Uint8Array> {
  return pipe(new TextEncoder().encode(JSON.stringify(lg)), new CompressionStream('gzip'));
}

export async function unpackLeague(bytes: Uint8Array): Promise<League> {
  const json = new TextDecoder().decode(await pipe(bytes, new DecompressionStream('gzip')));
  return checkLeague(JSON.parse(json));
}

/** Basic shape check so a broken or foreign file can't load as a league. */
export function checkLeague(x: unknown): League {
  const lg = x as League;
  if (!lg || typeof lg !== 'object' || !Array.isArray(lg.teams) || !lg.players || typeof lg.players !== 'object' || typeof lg.userTeamId !== 'number') {
    throw new Error('This file is not a Gridiron Dynasty save.');
  }
  if (lg.version > SAVE_VERSION) throw new Error('This save is from a newer version of the game. Refresh the page to update.');
  return migrate(lg);
}
