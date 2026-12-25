/**
 * Live pro games: your pro team's games on the same live game screen as college.
 *
 * Pro teams other than yours only have a team rating, so each matchup gets a stand-in
 * "game league": two teams built for the play-by-play engine, with your real pro roster
 * and an opponent roster generated to match its rating (the same every time for that game,
 * so it never needs saving). The live game itself is saved in lg.proCareer.live. When it
 * ends, its score is handed to the pro week (or playoff round) through lg.proCareer.forced.
 * Pure TypeScript (no React).
 */
import { DEF_SCHEMES, OFF_SCHEMES, PRO, PRO_LIVE, PRO_TEAMS, PRO_TEAM_INFO } from '../data/balance';
import { PRO_GAME_IDS, liveResult, startLive } from './pbp';
import { calcOvr, genPlayer } from './player';
import { depth, SLOTS as PC_SLOTS } from './proCareer';
import { proPlayoffs } from './pro';
import { clamp, makeRng, type Rng } from './rng';
import { SI } from './sim';
import type { Coach, Game, League, LiveGame, Player, Position, ProSlot, Team } from './types';

type ProLiveState = NonNullable<NonNullable<League['proCareer']>['live']>;

/** College positions for each pro slot, filled in this order (extra players repeat the pattern). */
const SLOT_POS: Record<ProSlot, Position[]> = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], OL: ['LT', 'RT', 'LG', 'RG', 'C'], DL: ['DE', 'DE', 'DT', 'DT'],
  LB: ['OLB', 'MLB', 'OLB'], CB: ['CB'], S: ['FS', 'SS'], K: ['K'], P: ['P'],
};
/** how many players a generated opponent carries at each slot */
const OPP_COUNT: Record<ProSlot, number> = { QB: 2, RB: 3, WR: 5, TE: 2, OL: 7, DL: 6, LB: 5, CB: 4, S: 3, K: 1, P: 1 };
const EMPTY: never[] = [];

/** A play-by-play player at a set overall rating. */
function synth(rng: Rng, id: number, teamId: number, pos: Position, proOvr: number, first?: string, last?: string): Player {
  // pro ratings are squeezed onto the college scale the game engine is tuned for (pro teams are closer together)
  const def = ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'].includes(pos);
  const ovr = Math.round(clamp(PRO_LIVE.center + (proOvr - PRO.ratingMean) * PRO_LIVE.spread + (def ? PRO_LIVE.defense : 0), 30, 99));
  const p = genPlayer(rng, { id, teamId, pos, mean: ovr - 8, year: 'SR' });
  for (let k = 0; k < 4 && p.ovr !== ovr; k++) {
    const d = ovr - p.ovr;
    p.ratings = p.ratings.map(v => clamp(v + d, 1, 99)) as Player['ratings'];
    p.ovr = calcOvr(pos, p.ratings);
  }
  if (first) { p.first = first; p.last = last ?? ''; }
  p.abilities = [];
  delete p.injury;
  return p;
}

/** Spread a slot's players over its college positions. */
function place(list: { ovr: number }[], slot: ProSlot) {
  const pos = SLOT_POS[slot];
  return list.map((p, i) => ({ p, pos: pos[i % pos.length] }));
}

function baseTeam(lg: League, id: number, i: number, roster: number[], user: boolean, logoUrl?: (i: number) => string): Team {
  const info = PRO_TEAM_INFO[i];
  const me = lg.teams[lg.userTeamId - 1];
  return {
    ...lg.teams[0],
    id, school: PRO_TEAMS[i], abbr: info[0], mascot: '', colors: [info[1], info[2]],
    logo: { shape: 0, mark: 0, customDataUrl: logoUrl?.(i) },
    roster, depth: undefined, prestige: 80, divisionId: 1,
    facilities: { ...lg.teams[0].facilities, stadium: 7 },
    state: '',
    offScheme: user ? me.offScheme : OFF_SCHEMES[(i * 7 + 3) % OFF_SCHEMES.length],
    defScheme: user ? me.defScheme : DEF_SCHEMES[(i * 5 + 1) % DEF_SCHEMES.length],
  };
}

interface Built { key: string; teams: Team[]; players: Record<number, Player>; game: Game; coaches: Coach[]; userId: number }
let cache: Built | null = null;

function build(lg: League, s: { week: number; round?: string; h: number; a: number }, logoUrl?: (i: number) => string): Built {
  const pc = lg.proCareer!;
  const key = `${lg.season}:${s.week}:${s.round ?? ''}:${s.h}:${s.a}:${pc.roster.map(p => `${p.id}.${p.ovr}`).join(',')}`;
  if (cache && cache.key === key) {
    // logos may be asked for later (the engine doesn't need them)
    if (logoUrl) cache.teams.forEach((t, k) => { t.logo.customDataUrl = logoUrl(k ? s.a : s.h); });
    return cache;
  }
  const players: Record<number, Player> = {};
  const teams: Team[] = [];
  const userId = s.h === pc.team ? 1 : 2;
  [s.h, s.a].forEach((i, k) => {
    const id = k + 1, roster: number[] = [];
    const rng = makeRng((Math.imul(lg.season, 2654435761) ^ Math.imul(i + 1, 40503) ^ Math.imul(s.week + 1, 97)) >>> 0);
    if (i === pc.team) {
      const d = depth(pc);
      for (const slot of PC_SLOTS) for (const { p, pos } of place(d[slot], slot)) {
        const pp = p as (typeof d)[ProSlot][number];
        players[pp.id] = synth(rng, pp.id, id, pos, pp.ovr, pp.first, pp.last);
        roster.push(pp.id);
      }
    } else {
      const r = lg.pro!.teams[i].rating;
      let n = 0;
      for (const slot of PC_SLOTS) {
        const ovrs = Array.from({ length: OPP_COUNT[slot] }, (_, j) => Math.round(clamp(r + rng.normal(j < (PRO_STARTERS[slot] ?? 1) ? 0 : -8, 3), 45, 99))).sort((a, b) => b - a);
        for (const { p, pos } of place(ovrs.map(ovr => ({ ovr })), slot)) {
          const pid = 1_000_000 + k * 1000 + n++;
          players[pid] = synth(rng, pid, id, pos, p.ovr);
          roster.push(pid);
        }
      }
    }
    teams.push(baseTeam(lg, id, i, roster, i === pc.team, logoUrl));
  });
  // head coaches: your coach (his perks count) and the other team's
  const coaches: Coach[] = [];
  const mine = lg.coaches.find(c => c.id === pc.coachId);
  if (mine) coaches.push({ ...mine, teamId: userId, role: 'HC', isUser: true });
  const oppIdx = s.h === pc.team ? s.a : s.h;
  const theirs = lg.coaches.find(c => c.pro === oppIdx && c.id !== pc.coachId);
  if (theirs) coaches.push({ ...theirs, teamId: 3 - userId, role: 'HC', isUser: false });
  const game: Game = {
    id: PRO_GAME_IDS + (lg.season % 1000) * 100 + (s.round ? 50 + s.round.length : s.week), season: lg.season, week: Math.min(s.week, PRO.weeks), divisionId: 1,
    kind: s.round ? 'playoff' : 'regular', home: 1, away: 2, neutral: s.round === 'Pro Championship', conf: false, rivalry: false, played: false, name: s.round,
  };
  cache = { key, teams, players, game, coaches, userId };
  return cache;
}

const PRO_STARTERS: Partial<Record<ProSlot, number>> = { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 };

/** The stand-in league the engine and the live game screen use for a pro game. */
function gameLeague(lg: League, s: { week: number; round?: string; h: number; a: number }, live: LiveGame | undefined, logoUrl?: (i: number) => string): League {
  const b = build(lg, s, logoUrl);
  return {
    ...lg,
    teams: b.teams, players: b.players, games: [b.game], coaches: b.coaches,
    staff: EMPTY, teamSeasons: {}, polls: [], story: undefined, userTeamId: b.userId, phase: 'regular', week: b.game.week,
    live,
  } as League;
}

/** The league to show and play the current pro live game in (null when none is going). */
export function proGameLeague(lg: League, logoUrl?: (i: number) => string): League | null {
  const L = lg.proCareer?.live;
  return L ? gameLeague(lg, L, L.game, logoUrl) : null;
}

/** Your pro game this week (or your playoff game waiting), if there is one to play live. */
export function nextProGame(lg: League): { week: number; round?: string; h: number; a: number } | null {
  const pc = lg.proCareer, P = lg.pro;
  if (!pc || !P) return null;
  if (pc.pending) return { week: PRO.weeks + 1, ...pc.pending };
  // pro weeks 1-14 run alongside college weeks 1-14 (week 14 is college championship week)
  if (lg.phase === 'preseason' || lg.phase === 'offseason' || lg.week > PRO.weeks) return null;
  const g = P.games.find(x => x.week === lg.week && x.hs === undefined && (x.h === pc.team || x.a === pc.team));
  return g ? { week: g.week, h: g.h, a: g.a } : null;
}

/** Start your next pro game on the live game screen. */
export function startProLive(lg: League, seed: number): ProLiveState | null {
  const pc = lg.proCareer, s = nextProGame(lg);
  if (!pc || !s) return null;
  const L = gameLeague(lg, s, undefined);
  const game = startLive(L, L.games[0], seed);
  pc.live = { ...s, game };
  return pc.live;
}

/** The live game is over: hand its score to the pro season. Returns true if it was a playoff game (the bracket has moved on). */
export function finishProLive(lg: League, rng: Rng): boolean {
  const pc = lg.proCareer, L = pc?.live;
  if (!pc || !L) return false;
  const res = liveResult(L.game);
  const b = build(lg, L, undefined);
  pc.forced = { key: L.round ?? `w${L.week}`, h: L.h, a: L.a, hs: res.home.pts, as: res.away.pts, lines: starLines(b, res.lines) };
  delete pc.live;
  if (!L.round) return false;
  delete pc.pending;
  proPlayoffs(lg, rng);
  return true;
}

/** Your best passer, runner, receiver and defender in the game, as report lines. */
function starLines(b: Built, lines: Map<number, number[]>): string[] {
  const mine = [...lines.entries()].map(([id, l]) => ({ p: b.players[id], l })).filter(x => x.p && x.p.teamId === b.userId);
  const best = (k: keyof typeof SI) => mine.filter(x => x.l[SI[k]] > 0).sort((x, y) => y.l[SI[k]] - x.l[SI[k]])[0];
  const out: string[] = [];
  const qb = best('pyd'), rb = best('ryd'), wr = best('recyd'), df = mine.filter(x => x.l[SI.tkl] + x.l[SI.dsk] * 2 + x.l[SI.dint] * 3 > 0).sort((x, y) => (y.l[SI.tkl] + y.l[SI.dsk] * 2 + y.l[SI.dint] * 3) - (x.l[SI.tkl] + x.l[SI.dsk] * 2 + x.l[SI.dint] * 3))[0];
  const name = (x: { p: Player }) => `${x.p.first} ${x.p.last}`;
  if (qb) out.push(`QB ${name(qb)}: ${qb.l[SI.cmp]} of ${qb.l[SI.att]}, ${qb.l[SI.pyd]} passing yards, ${qb.l[SI.ptd]} TD${qb.l[SI.int] ? `, ${qb.l[SI.int]} INT` : ''}`);
  if (rb) out.push(`${rb.p.pos} ${name(rb)}: ${rb.l[SI.ratt]} carries, ${rb.l[SI.ryd]} rushing yards${rb.l[SI.rtd] ? `, ${rb.l[SI.rtd]} TD` : ''}`);
  if (wr) out.push(`${wr.p.pos} ${name(wr)}: ${wr.l[SI.rec]} catches, ${wr.l[SI.recyd]} yards${wr.l[SI.rectd] ? `, ${wr.l[SI.rectd]} TD` : ''}`);
  if (df) out.push(`${df.p.pos} ${name(df)}: ${df.l[SI.tkl]} tackles${df.l[SI.dsk] ? `, ${df.l[SI.dsk]} sack${df.l[SI.dsk] > 1 ? 's' : ''}` : ''}${df.l[SI.dint] ? `, ${df.l[SI.dint]} INT` : ''}`);
  return out;
}
