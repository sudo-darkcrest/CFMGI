// Upgrades saves from older versions of the game so nobody loses a career.

import { SAVE_VERSION } from '../data/balance';
import { startSeason } from './season';
import type { League, Player } from './types';

export function migrate(lg: League): League {
  if (lg.version < 2) {
    // v1 (milestone 1): players were an array, and there were no games yet
    const old = lg.players as unknown as Player[] | Record<number, Player>;
    const players: Record<number, Player> = {};
    for (const p of Array.isArray(old) ? old : Object.values(old)) players[p.id] = { ...p, career: p.career ?? [] };
    lg.players = players;
    lg.nextIds = { ...lg.nextIds, game: lg.nextIds.game ?? 1 };
    lg.games = []; lg.seasonStats = {}; lg.polls = []; lg.history = lg.history ?? []; lg.alumni = lg.alumni ?? []; lg.news = lg.news ?? [];
    lg.version = 2;
    startSeason(lg);
  }
  if (lg.version < 3) {
    // v2 (milestone 2): no game-day mode yet
    lg.settings = { ...lg.settings, gameMode: lg.settings.gameMode ?? 'key' };
    lg.version = 3;
  }
  lg.version = SAVE_VERSION;
  return lg;
}
