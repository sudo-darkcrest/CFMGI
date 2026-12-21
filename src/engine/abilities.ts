// Special abilities: small perks, Bronze/Silver/Gold abilities and rare
// Legendary game changers. They unlock when a player's ratings and level
// reach the bar (Legendary ones also need luck) and each has a clear effect
// in the game engine.

import { ABILITIES, ABILITY_SIM_VALUE, ABILITY_TIER_ORDER, LEGENDARY_CHANCE, MAX_ABILITIES } from '../data/balance';
import { rating } from './player';
import type { Rng } from './rng';
import type { Player } from './types';

/** Does this player have the ability? */
export const has = (p: Player | undefined, id: string) => !!p?.abilities?.some(a => a.id === id);

/** Abilities he qualifies for right now (ignoring luck and the limit). */
export function qualifies(p: Player, id: string): boolean {
  const a = ABILITIES[id];
  if (!a.pos.includes('*') && !a.pos.includes(p.pos)) return false;
  if (a.level && p.level < a.level) return false;
  if (a.ovr && p.ovr < a.ovr) return false;
  return a.req.every(([k, v]) => rating(p, k) >= v);
}

/** Check for new abilities (after camp or a level-up). Returns the names of new ones. */
export function checkAbilities(p: Player, rng: Rng): string[] {
  p.abilities ??= [];
  const out: string[] = [];
  // best tiers first, so a player's three slots fill with his strongest abilities
  const ids = Object.keys(ABILITIES).sort((a, b) => ABILITY_TIER_ORDER.indexOf(ABILITIES[b].tier) - ABILITY_TIER_ORDER.indexOf(ABILITIES[a].tier));
  for (const id of ids) {
    if (has(p, id) || !qualifies(p, id)) continue;
    const def = ABILITIES[id];
    if (def.tier === 'Legendary' && !rng.chance(LEGENDARY_CHANCE)) continue;
    if (p.abilities.length >= MAX_ABILITIES) {
      // a better ability can replace his weakest one
      const weakest = [...p.abilities].sort((a, b) => ABILITY_TIER_ORDER.indexOf(a.tier) - ABILITY_TIER_ORDER.indexOf(b.tier))[0];
      if (ABILITY_TIER_ORDER.indexOf(weakest.tier) >= ABILITY_TIER_ORDER.indexOf(def.tier)) continue;
      p.abilities = p.abilities.filter(a => a !== weakest);
    }
    p.abilities.push({ id, tier: def.tier });
    out.push(`${def.name} (${def.tier})`);
  }
  // abilities can be lost if a player's ratings slip below the bar
  p.abilities = p.abilities.filter(a => !ABILITIES[a.id] || qualifies(p, a.id) || ABILITIES[a.id].tier === 'Legendary');
  return out;
}

/** Quick-sim value of a group of players' abilities (rating points). */
export function abilityValue(players: (Player | undefined)[]): number {
  let v = 0;
  for (const p of players) for (const a of p?.abilities ?? []) v += ABILITY_SIM_VALUE[a.tier] ?? 0;
  return v;
}
