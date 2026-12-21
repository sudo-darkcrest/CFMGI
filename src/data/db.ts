// Local saves in the browser (IndexedDB via Dexie). Each save slot keeps the
// whole league compressed, plus a small summary for the save list.

import Dexie, { type Table } from 'dexie';
import { packLeague, unpackLeague } from '../engine/saveCodec';
import type { League } from '../engine/types';

export interface SaveSummary {
  id: string;
  name: string;
  coach: string;
  team: string;
  season: number;
  week: number;
  updated: number;
  /** cloud revision this local copy was last synced with (0 = never) */
  cloudRev: number;
  /** changed locally since the last cloud sync */
  dirty: boolean;
}

interface SaveRow extends SaveSummary { blob: Uint8Array }

class GdDb extends Dexie {
  saves!: Table<SaveRow, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  constructor() {
    super('gridiron-dynasty');
    this.version(1).stores({ saves: 'id, updated', meta: 'key' });
  }
}

export const db = new GdDb();

export function summarize(lg: League, extra?: Partial<SaveSummary>): SaveSummary {
  const team = lg.teams[lg.userTeamId - 1];
  const coach = lg.coaches.find(c => c.id === lg.userCoachId);
  return {
    id: lg.id, name: lg.name, coach: coach ? `${coach.first} ${coach.last}` : '', team: team ? team.school : '',
    season: lg.season, week: lg.week, updated: Date.now(), cloudRev: 0, dirty: true, ...extra,
  };
}

export async function listSaves(): Promise<SaveSummary[]> {
  const rows = await db.saves.orderBy('updated').reverse().toArray();
  return rows.map(({ blob: _b, ...s }) => s);
}

export async function saveLeague(lg: League, extra?: Partial<SaveSummary>): Promise<SaveSummary> {
  const prev = await db.saves.get(lg.id);
  const s = summarize(lg, { cloudRev: prev?.cloudRev ?? 0, ...extra });
  await db.saves.put({ ...s, blob: await packLeague(lg) });
  return s;
}

export async function loadLeague(id: string): Promise<League> {
  const row = await db.saves.get(id);
  if (!row) throw new Error('Save not found.');
  return unpackLeague(row.blob);
}

export async function getSaveBlob(id: string): Promise<{ summary: SaveSummary; blob: Uint8Array } | undefined> {
  const row = await db.saves.get(id);
  if (!row) return undefined;
  const { blob, ...summary } = row;
  return { summary, blob };
}

export async function putSaveBlob(summary: SaveSummary, blob: Uint8Array) {
  await db.saves.put({ ...summary, blob });
}

export async function markSynced(id: string, cloudRev: number) {
  await db.saves.update(id, { cloudRev, dirty: false });
}

export async function deleteSave(id: string) { await db.saves.delete(id); }

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}
export async function setMeta(key: string, value: unknown) { await db.meta.put({ key, value }); }
