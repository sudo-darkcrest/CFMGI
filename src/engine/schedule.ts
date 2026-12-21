// Builds each season's schedule: 12 games in 13 weeks for every team, 8 of
// them in conference, the rivalry game in the last week, and non-conference
// games against other conferences in the same division.

import { SEASON } from '../data/balance';
import type { Rng } from './rng';
import type { Game, League, Team } from './types';

interface Slot { home: number; away: number; week: number; conf: boolean; rivalry: boolean }

/** Try to schedule one division. Returns the games and how many slots were left unfilled. */
function tryDivision(rng: Rng, teams: Team[]): { slots: Slot[]; missing: number } {
  const W = SEASON.regularWeeks, G = SEASON.games, CG = SEASON.confGames;
  const ids = teams.map(t => t.id);
  const byId = new Map(teams.map(t => [t.id, t]));
  const games = new Map(ids.map(id => [id, 0]));
  const confGames = new Map(ids.map(id => [id, 0]));
  const played = new Map(ids.map(id => [id, new Set<number>()]));
  const busy: Set<number>[] = Array.from({ length: W + 1 }, () => new Set());
  const homes = new Map(ids.map(id => [id, 0]));
  const slots: Slot[] = [];

  const add = (a: number, b: number, week: number, rivalry = false) => {
    const conf = byId.get(a)!.conferenceId === byId.get(b)!.conferenceId;
    // whoever has had fewer home games hosts
    const [home, away] = homes.get(a)! <= homes.get(b)! ? [a, b] : [b, a];
    homes.set(home, homes.get(home)! + 1);
    slots.push({ home, away, week, conf, rivalry });
    for (const x of [a, b]) {
      games.set(x, games.get(x)! + 1);
      if (conf) confGames.set(x, confGames.get(x)! + 1);
      busy[week].add(x);
    }
    played.get(a)!.add(b); played.get(b)!.add(a);
  };

  // Rivalry week: last week of the regular season
  for (const t of teams) {
    const r = t.rivals.find(id => byId.has(id));
    if (r && !busy[W].has(t.id) && !busy[W].has(r)) add(t.id, r, W, true);
  }

  for (let w = 1; w <= W; w++) {
    const weeksLeftAfter = W - w; // weeks after this one (week W partly used already)
    const free = ids.filter(id => !busy[w].has(id) && games.get(id)! < G);
    // teams that must play now to reach 12 games come first
    const urgency = (id: number) => (G - games.get(id)!) - weeksLeftAfter + (busy[W].has(id) && w < W ? 1 : 0);
    const order = free.map(id => ({ id, u: urgency(id) + rng.next() })).sort((a, b) => b.u - a.u).map(x => x.id);
    const open = new Set(order);
    for (const a of order) {
      if (!open.has(a)) continue;
      open.delete(a);
      const ta = byId.get(a)!;
      const needConf = confGames.get(a)! < CG;
      const needNon = games.get(a)! - confGames.get(a)! < G - CG;
      let best = -1, bestScore = -Infinity;
      for (const b of open) {
        if (played.get(a)!.has(b)) continue;
        const tb = byId.get(b)!;
        const conf = ta.conferenceId === tb.conferenceId;
        const okA = conf ? needConf : needNon;
        const okB = conf ? confGames.get(b)! < CG : games.get(b)! - confGames.get(b)! < G - CG;
        let score = rng.next();
        if (okA) score += 4;
        if (okB) score += 4;
        score += urgency(b) * 0.5;
        if (score > bestScore) { bestScore = score; best = b; }
      }
      // only accept a game that breaks the conference/non-conference split if someone really needs it
      if (best !== -1 && (bestScore >= 8 || urgency(a) > 0)) { open.delete(best); add(a, best, w); }
      // otherwise this team is idle this week (its bye)
    }
  }
  const missing = ids.reduce((s, id) => s + (G - games.get(id)!), 0);
  return { slots, missing };
}

/** Generate the regular season for every division and store it in lg.games. */
export function buildSchedule(lg: League, rng: Rng): void {
  const games: Game[] = [];
  let id = lg.nextIds.game;
  for (const div of lg.divisions) {
    const teams = lg.teams.filter(t => t.divisionId === div.id);
    let best: { slots: Slot[]; missing: number } | null = null;
    for (let attempt = 0; attempt < 40 && (!best || best.missing > 0); attempt++) {
      const r = tryDivision(rng, teams);
      if (!best || r.missing < best.missing) best = r;
    }
    for (const s of best!.slots.sort((a, b) => a.week - b.week)) {
      games.push({
        id: id++, season: lg.season, week: s.week, divisionId: div.id, kind: 'regular', home: s.home, away: s.away,
        neutral: false, conf: s.conf, rivalry: s.rivalry, played: false,
      });
    }
  }
  lg.nextIds.game = id;
  lg.games = games;
}

export const gamesOf = (lg: League, teamId: number) => lg.games.filter(g => g.home === teamId || g.away === teamId).sort((a, b) => a.week - b.week);
