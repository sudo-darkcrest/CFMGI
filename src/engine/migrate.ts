import { CONFERENCE_NAMES, OLD_CONFERENCE_NAMES, confAbbr } from '../data/names';
// Upgrades saves from older versions of the game so nobody loses a career.

import { makeBonusGoals } from './bonusGoals';
import { ensureRivalries } from './rivalry';
import { initPro } from './pro';
import { COACH, SAVE_VERSION } from '../data/balance';
import { startSeason } from './season';
import { generateClass } from './recruiting';
import { makeRng } from './rng';
import { seasonStartProgram } from './program';
import { openPoachTalk } from './staffTalks';
import { resetNil } from './portal';
import { setupProgram } from '../gen/league';
import { initHistory } from './history';
import { emptyAcademy } from './academy';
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
  if (lg.version < 4) {
    // v3 (milestone 3): no recruiting, practice or offseason steps yet
    lg.practice = { focus: 'balanced', auto: true, autoSkill: true };
    lg.offStep = 0;
    const rng = makeRng(lg.rngState);
    generateClass(lg, rng);
    lg.rngState = rng.state();
    lg.version = 4;
  }
  if (lg.version < 5) {
    // v4 (milestone 4): no staff, money or job security yet
    const rng = makeRng(lg.rngState);
    setupProgram(lg, rng);
    if (lg.phase !== 'offseason') seasonStartProgram(lg, rng);
    // the offseason gained a first step (the coaching carousel)
    else if (lg.offStep > 0) lg.offStep++;
    lg.rngState = rng.state();
    lg.version = 5;
  }
  if (lg.version < 6) {
    // v5 (milestone 5): no postseason, awards, draft, portal, NIL or custom plays yet
    lg.post = null; lg.awards = []; lg.drafts = []; lg.portal = { entries: [], met: {}, log: [] }; lg.customPlays = [];
    resetNil(lg);
    // the offseason gained a transfer portal step after departures
    if (lg.phase === 'offseason' && lg.offStep >= 2) lg.offStep++;
    for (const p of Object.values(lg.players)) p.abilities ??= [];
    lg.version = 6;
  }
  if (lg.version < 7) {
    // v6 (milestone 6): no record books, team history or achievements yet; rebuild what we can from the user's seasons
    initHistory(lg);
    for (const h of lg.history) {
      const [w, l] = h.user.record.split('-').map(Number);
      const [cw, cl] = h.user.confRecord.split('-').map(Number);
      (lg.teamSeasons[h.user.teamId] ??= []).push([h.season, w || 0, l || 0, cw || 0, cl || 0, 0, 0, h.user.finalRank ?? 0, h.user.confChamp ? 1 : 0, lg.userCoachId, h.user.post ?? '']);
    }
    const me = lg.coaches.find(c => c.id === lg.userCoachId);
    if (me) lg.coachNames[me.id] = `${me.first} ${me.last}`;
    lg.version = 7;
  }
  if (lg.version < 8) {
    // v7: no player academy yet
    lg.academy = emptyAcademy(lg.userTeamId);
    lg.version = 8;
  }
  if (lg.version < 9) {
    // v8: some generated conference names matched real conferences. Rename the ones the player hasn't renamed.
    const taken = new Set(lg.conferences.map(c => c.abbr));
    const used = new Set(lg.conferences.map(c => c.name));
    const fresh = CONFERENCE_NAMES.filter(n => !used.has(`${n} Conference`));
    for (const c of lg.conferences) {
      const i = OLD_CONFERENCE_NAMES.findIndex(n => c.name === `${n} Conference`);
      if (i < 0 || !fresh.length) continue;
      const oldAbbr = OLD_CONFERENCE_NAMES[i].split(/[\s-]+/).map(w => w[0]).join('').toUpperCase() + 'C';
      const name = fresh.shift()!;
      c.name = `${name} Conference`;
      if (c.abbr === oldAbbr) { taken.delete(c.abbr); c.abbr = confAbbr(name, taken); }
    }
    lg.version = 9;
  }
  if (lg.version < 10) {
    // coach perks now pay 2 points a level and 1 per conference title: give the coach the points he would
    // have earned so far (everything he already bought stays)
    const c = lg.coaches.find(x => x.id === lg.userCoachId);
    if (c) c.perkPts = (c.perkPts ?? 0) + Math.max(0, c.level - 1) * (COACH.pointsPerLevel - 1) + (c.record?.titles ?? 0) * COACH.pointsPerTitle;
    lg.version = 10;
  }
  if (lg.version < 11) {
    // the professional league: 40 teams, their coaches and a season in progress
    if (!lg.pro) initPro(lg);
    lg.version = 11;
  }
  if (lg.version < 12) {
    // contract talks with assistants: offers already on the table become talks
    lg.staffTalks = [];
    for (const o of lg.staffOffers) {
      const s = lg.staff.find(x => x.id === o.staffId);
      if (s && !o.hc) openPoachTalk(lg, s, o.teamId, o.salary);
    }
    lg.version = 12;
  }
  if (lg.version < 13) {
    // rivalry trophies: name one for every pair of rivals, counting the games they already played
    ensureRivalries(lg);
    lg.version = 13;
  }
  if (lg.version < 14) {
    // 32 more player faces: everyone already in the save keeps the face he has
    lg.newFacesFrom = lg.nextIds.player;
    lg.version = 14;
  }
  // bonus goals (added 2026-12-23): older saves get this season's set right away
  if (!lg.job.bonusGoals && lg.job.goalOptions?.length && lg.phase !== 'offseason') lg.job.bonusGoals = makeBonusGoals(lg, lg.job.expectedWins, lg.job.goalOptions);
  lg.version = SAVE_VERSION;
  return lg;
}
