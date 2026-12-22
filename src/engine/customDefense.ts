// Defensive calls drawn in the defense designer. Each one becomes a regular defensive call (box count,
// rushers, coverage, deep safeties) that the game engine already understands, so it can be called on
// game day, tested in the sandbox, and mixed in by your defensive coordinator.

import { DEF_CALLS, type DefCall } from '../data/playbook';
import type { CustomDef, League } from './types';

export interface Spot { id: string; label: string; group: 'DL' | 'LB' | 'DB'; x: number; y: number }

/** Where each defender lines up: x = yards from the ball (positive = deeper), y = yards from the middle. */
export const FRONTS: Record<CustomDef['front'], Spot[]> = {
  '4-3': [
    { id: 'DE1', label: 'DE', group: 'DL', x: 1, y: -6 }, { id: 'DT1', label: 'DT', group: 'DL', x: 1, y: -2 }, { id: 'DT2', label: 'DT', group: 'DL', x: 1, y: 2 }, { id: 'DE2', label: 'DE', group: 'DL', x: 1, y: 6 },
    { id: 'WLB', label: 'WLB', group: 'LB', x: 5, y: -6 }, { id: 'MLB', label: 'MLB', group: 'LB', x: 5, y: 0 }, { id: 'SLB', label: 'SLB', group: 'LB', x: 5, y: 6 },
    { id: 'CB1', label: 'CB', group: 'DB', x: 6, y: -20 }, { id: 'CB2', label: 'CB', group: 'DB', x: 6, y: 20 }, { id: 'FS', label: 'FS', group: 'DB', x: 13, y: -5 }, { id: 'SS', label: 'SS', group: 'DB', x: 11, y: 6 },
  ],
  '3-4': [
    { id: 'DE1', label: 'DE', group: 'DL', x: 1, y: -4 }, { id: 'NT', label: 'NT', group: 'DL', x: 1, y: 0 }, { id: 'DE2', label: 'DE', group: 'DL', x: 1, y: 4 },
    { id: 'OLB1', label: 'OLB', group: 'LB', x: 2, y: -8 }, { id: 'ILB1', label: 'ILB', group: 'LB', x: 5, y: -2.5 }, { id: 'ILB2', label: 'ILB', group: 'LB', x: 5, y: 2.5 }, { id: 'OLB2', label: 'OLB', group: 'LB', x: 2, y: 8 },
    { id: 'CB1', label: 'CB', group: 'DB', x: 6, y: -20 }, { id: 'CB2', label: 'CB', group: 'DB', x: 6, y: 20 }, { id: 'FS', label: 'FS', group: 'DB', x: 13, y: -5 }, { id: 'SS', label: 'SS', group: 'DB', x: 11, y: 6 },
  ],
  Nickel: [
    { id: 'DE1', label: 'DE', group: 'DL', x: 1, y: -6 }, { id: 'DT1', label: 'DT', group: 'DL', x: 1, y: -2 }, { id: 'DT2', label: 'DT', group: 'DL', x: 1, y: 2 }, { id: 'DE2', label: 'DE', group: 'DL', x: 1, y: 6 },
    { id: 'LB1', label: 'LB', group: 'LB', x: 5, y: -3 }, { id: 'LB2', label: 'LB', group: 'LB', x: 5, y: 3 },
    { id: 'CB1', label: 'CB', group: 'DB', x: 6, y: -20 }, { id: 'NB', label: 'NB', group: 'DB', x: 5, y: 12 }, { id: 'CB2', label: 'CB', group: 'DB', x: 6, y: 20 }, { id: 'FS', label: 'FS', group: 'DB', x: 13, y: -5 }, { id: 'SS', label: 'SS', group: 'DB', x: 12, y: 5 },
  ],
  Dime: [
    { id: 'DE1', label: 'DE', group: 'DL', x: 1, y: -6 }, { id: 'DT1', label: 'DT', group: 'DL', x: 1, y: -2 }, { id: 'DT2', label: 'DT', group: 'DL', x: 1, y: 2 }, { id: 'DE2', label: 'DE', group: 'DL', x: 1, y: 6 },
    { id: 'LB1', label: 'LB', group: 'LB', x: 5, y: 0 },
    { id: 'CB1', label: 'CB', group: 'DB', x: 6, y: -20 }, { id: 'NB', label: 'NB', group: 'DB', x: 5, y: -11 }, { id: 'DB6', label: 'DB', group: 'DB', x: 5, y: 11 }, { id: 'CB2', label: 'CB', group: 'DB', x: 6, y: 20 }, { id: 'FS', label: 'FS', group: 'DB', x: 13, y: -5 }, { id: 'SS', label: 'SS', group: 'DB', x: 13, y: 5 },
  ],
};

export const cdefId = (d: CustomDef) => `cdef:${d.id}`;

/** The numbers the engine plays with. */
export function toDefCall(d: CustomDef): DefCall {
  const spots = FRONTS[d.front];
  const blitz = spots.filter(s => d.blitz.includes(s.id));
  const dl = spots.filter(s => s.group === 'DL').length;
  const lbs = spots.filter(s => s.group === 'LB').length;
  const dbBlitz = blitz.filter(s => s.group === 'DB').length;
  const box = Math.max(5, Math.min(9, dl + lbs + dbBlitz + (d.deep === 0 ? 1 : 0) - (d.deep >= 3 ? 1 : 0)));
  const rushers = dl + blitz.length;
  const desc = `Your design: ${d.front} front, ${rushers} rushers, ${d.coverage} coverage, ${d.deep} deep.`;
  return { id: cdefId(d), name: d.name, box, rushers, coverage: d.coverage, deep: d.deep, desc };
}

/** Problems with a design ('' = fine). */
export function defenseProblem(d: CustomDef): string {
  const spots = FRONTS[d.front];
  const cover = spots.filter(s => s.group !== 'DL' && !d.blitz.includes(s.id));
  const dbsLeft = spots.filter(s => s.group === 'DB' && !d.blitz.includes(s.id)).length;
  if (!d.name.trim()) return 'Give the call a name.';
  if (cover.length < 3) return 'Too many blitzers: keep at least 3 players in coverage.';
  if (d.deep > dbsLeft - 1) return `Only ${dbsLeft} defensive backs are left in coverage: play ${Math.max(0, dbsLeft - 1)} deep or fewer.`;
  return '';
}

/** Put this league's designs into the list of defensive calls (and take out any from another career). */
export function registerCustomDefense(lg: League) {
  for (let i = DEF_CALLS.length - 1; i >= 0; i--) if (DEF_CALLS[i].id.startsWith('cdef:')) DEF_CALLS.splice(i, 1);
  for (const d of lg.customDefense ?? []) DEF_CALLS.push(toDefCall(d));
}

/** The standard call a design plays most like (so the coordinator knows when to use it). */
export function nearestStandard(c: DefCall): string {
  if (c.deep === 0) return 'cover0';
  if (c.rushers >= 5) return 'firezone';
  if (c.box >= 8) return 'runstop';
  if (c.deep >= 3) return 'prevent';
  if (c.deep >= 2) return c.coverage === 'man' ? 'cover4' : 'cover2';
  return c.coverage === 'man' ? 'cover1' : 'cover3';
}
