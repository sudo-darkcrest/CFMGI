// Play-by-play game engine. Every snap is resolved from the players on the
// field, the offensive play and the defensive call: downs and distance, the
// game clock, kickoffs, punts, field goals, extra points and two-point tries,
// timeouts and college overtime. The coordinator AI calls plays for any team
// the user is not controlling. Pure TypeScript (no React) so it can run in a
// Web Worker.

import { BLOWOUT, GAME_PLAN, PASS_RATE, PBP, SIM, type RKey, type StatKey } from '../data/balance';
import {
  CONCEPTS, DEF_CALLS, DEF_STYLE, defCallOf, playOf, targetRole, type DefCall, type OffPlay, type PlayType, type Role,
} from '../data/playbook';
import { rating } from './player';
import { clamp, makeRng, type Rng } from './rng';
import { blowoutEase, emptyLine, SI } from './sim';
import { staffEdge } from './staff';
import { weatherFx } from './weather';
import { nearestStandard } from './customDefense';
import { has } from './abilities';
import { teamBook } from './customPlays';
import { depthChart } from './team';
import { BASE_CALLS, basePass, planCalls, planEdge, planFeatures, planFourth, planPass, planRunoff, plansFor } from './gamePlan';
import type { Game, GamePlan, League, LiveGame, Player, PlayLog, Position, Team, TeamBox } from './types';

/* ---------------- lineups ---------------- */

export interface Side {
  team: Team;
  book: OffPlay[];
  qb?: Player; rb?: Player; rb2?: Player; fb?: Player; wr: Player[]; te?: Player; ol: Player[];
  de: Player[]; dt: Player[]; olb: Player[]; mlb?: Player; cb: Player[]; fs?: Player; ss?: Player;
  k?: Player; p?: Player;
  /** staff edge in rating points (coordinators, analytics, head coach) */
  edge: { off: number; def: number; st: number };
}

const r = (p: Player | undefined, k: RKey) => (p ? rating(p, k) : 35);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 40);

/** this game's weather effects (cached per game) */
const wxCache = new Map<number, ReturnType<typeof weatherFx>>();
const liveWx = (lg: League, live: LiveGame) => {
  const key = lg.season * 1e6 + live.gameId;
  let fx = wxCache.get(key);
  if (!fx) { fx = weatherFx(lg, lg.games.find(g => g.id === live.gameId)); if (wxCache.size > 50) wxCache.clear(); wxCache.set(key, fx); }
  return fx;
};

export function sideFor(lg: League, team: Team): Side {
  const d = depthChart(lg, team);
  const top = (pos: Position, n: number) => (d.get(pos) ?? []).slice(0, n);
  const rbs = top('RB', 2);
  return {
    team, book: teamBook(lg, team),
    qb: top('QB', 1)[0], rb: rbs[0], rb2: rbs[1], fb: top('FB', 1)[0] ?? rbs[1], wr: top('WR', 3), te: top('TE', 1)[0],
    ol: [...top('LT', 1), ...top('LG', 1), ...top('C', 1), ...top('RG', 1), ...top('RT', 1)],
    de: top('DE', 2), dt: top('DT', 2), olb: top('OLB', 2), mlb: top('MLB', 1)[0], cb: top('CB', 3), fs: top('FS', 1)[0], ss: top('SS', 1)[0],
    k: top('K', 1)[0], p: top('P', 1)[0],
    edge: staffEdge(lg, team),
  };
}

export function playerFor(s: Side, role: string): Player | undefined {
  switch (role) {
    case 'QB': return s.qb;
    case 'RB': return s.rb;
    case 'FB': return s.fb ?? s.rb;
    case 'WR1': return s.wr[0];
    case 'WR2': return s.wr[1] ?? s.wr[0];
    case 'WR3': return s.wr[2] ?? s.te;
    case 'TE': return s.te ?? s.wr[2];
    default: return s.rb;
  }
}

const front = (s: Side) => [...s.de, ...s.dt, ...(s.mlb ? [s.mlb] : []), ...s.olb];
const dbs = (s: Side) => [...s.cb, ...(s.fs ? [s.fs] : []), ...(s.ss ? [s.ss] : [])];

/** The defender responsible for a receiver role. */
function coverMan(d: Side, role: string): Player | undefined {
  switch (role) {
    case 'WR1': return d.cb[0];
    case 'WR2': return d.cb[1] ?? d.cb[0];
    case 'WR3': return d.cb[2] ?? d.ss;
    case 'TE': return d.ss ?? d.olb[0];
    default: return d.olb[0] ?? d.mlb;
  }
}

/* ---------------- game state helpers ---------------- */

const box = (): TeamBox => ({ q: [0, 0, 0, 0], pts: 0, yds: 0, pyd: 0, ryd: 0, fd: 0, to: 0, third: [0, 0], pen: 0, penYds: 0, top: 0, plays: 0 });
const isHome = (lg: League, live: LiveGame, team: number) => gameOf(lg, live).home === team;
export const gameOf = (lg: League, live: LiveGame): Game => lg.games.find(g => g.id === live.gameId)!;
export const other = (g: Game, team: number) => (g.home === team ? g.away : g.home);
const boxOf = (lg: League, live: LiveGame, team: number) => (isHome(lg, live, team) ? live.home_box : live.away_box);
/** points for `team` minus points for the other side */
export const margin = (lg: League, live: LiveGame, team: number) =>
  isHome(lg, live, team) ? live.home_box.pts - live.away_box.pts : live.away_box.pts - live.home_box.pts;
const tIdx = (lg: League, live: LiveGame, team: number) => (isHome(lg, live, team) ? 0 : 1);

/** stand-in games for pro teams have ids from here up (see proLive.ts) */
export const PRO_GAME_IDS = 9_000_000;

export function startLive(lg: League, game: Game, seed: number): LiveGame {
  const rng = makeRng(seed);
  const kicker = rng.chance(0.5) ? game.home : game.away;
  const live: LiveGame = {
    gameId: game.id, rngState: rng.state(), q: 1, clock: PBP.quarterSecs, poss: kicker, yl: 35, down: 1, dist: 10,
    phase: 'kickoff', timeouts: [PBP.timeouts, PBP.timeouts], openingKicker: kicker, otPoss: 0, otFirst: game.home,
    home_box: box(), away_box: box(), lines: {}, log: [],
  };
  // everyone who suits up gets a game played
  for (const t of [game.home, game.away]) {
    const s = sideFor(lg, lg.teams[t - 1]);
    for (const p of [s.qb, s.rb, s.rb2, s.fb, ...s.wr, s.te, ...s.ol, ...front(s), ...dbs(s), s.k, s.p]) {
      if (p) (live.lines[p.id] ??= emptyLine())[SI.gp] = 1;
    }
  }
  // pro games use the pro mode's own game plans
  if (game.id < PRO_GAME_IDS) live.plans = plansFor(lg, game);
  return live;
}

/* ---------------- coordinator AI ---------------- */

export interface Calls {
  /** offensive play id, or PUNT / FG / KNEEL / XP / TWO / ONSIDE */
  off?: string;
  def?: string;
}

function pickWeighted<T>(rng: Rng, items: T[], weights: number[]): T {
  let x = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { x -= weights[i]; if (x <= 0) return items[i]; }
  return items[items.length - 1];
}

const lateGame = (live: LiveGame) => live.q >= 4;
const halfEnding = (live: LiveGame) => (live.q === 2 || live.q === 4) && live.clock <= 120;

/** Should the offense take a knee to end the game? */
function shouldKneel(lg: League, live: LiveGame): boolean {
  if (live.q !== 4 || live.phase !== 'play') return false;
  const lead = margin(lg, live, live.poss);
  if (lead <= 0) return false;
  const defTo = live.timeouts[1 - tIdx(lg, live, live.poss)];
  const snapsLeft = 4 - live.down + 1;
  // each kneel burns about 40 seconds unless the defense stops the clock
  return live.clock <= (snapsLeft - defTo) * 40 + 2 && snapsLeft > defTo;
}

/** What the coordinator would call on offense right now. */
export function aiOffense(lg: League, live: LiveGame, rng: Rng): string {
  const g = gameOf(lg, live);
  const off = lg.teams[live.poss - 1];
  const diff = margin(lg, live, live.poss);
  if (live.phase === 'pat') return patDecision(live, diff) ;
  if (live.phase === 'kickoff') return lateGame(live) && live.clock < 180 && diff < 0 && diff >= -8 ? 'ONSIDE' : 'KICK';
  if (shouldKneel(lg, live)) return 'KNEEL';
  // last seconds of a half in range: kick it
  const fgDist = 117 - live.yl;
  const side = sideFor(lg, off);
  const range = 42 + r(side.k, 'kpw') / 6;
  if ((live.q === 2 || (live.q === 4 && diff >= -3 && diff <= 0)) && live.clock <= 6 && fgDist <= range) return 'FG';
  if (live.down === 4) {
    const d = fourthDown(live, diff, fgDist, range, rng);
    if (d !== 'go') return d;
  }
  return aiPlay(side, live, diff, rng, g);
}

function patDecision(live: LiveGame, diff: number): string {
  const period = live.q - 4;
  if (period >= 2) return 'TWO';
  if (live.q >= 4 && [-10, -5, -2, 1, 5].includes(diff)) return 'TWO';
  return 'XP';
}

function fourthDown(live: LiveGame, diff: number, fgDist: number, range: number, rng: Rng): 'go' | 'PUNT' | 'FG' {
  const inRange = fgDist <= range;
  const style = planFourth(live);
  if (live.q >= 5) return inRange && (live.dist > 2 || diff < 0) && diff >= -3 ? 'FG' : 'go';
  const late = live.q === 4 && live.clock < 240;
  if (late && diff < 0) return diff >= -3 && inRange ? 'FG' : 'go';
  if (late && diff === 0) return inRange ? 'FG' : live.yl > 50 ? 'go' : 'PUNT';
  if (live.q === 4 && live.clock < 480 && diff < -8 && live.yl > 30) return 'go';
  // the game plan: a bold coach goes for it more, a safe one takes the points or punts
  if (style === 'bold' && live.dist <= GAME_PLAN.boldDist && live.yl >= GAME_PLAN.boldFrom) return 'go';
  if (style === 'safe') return inRange ? 'FG' : 'PUNT';
  if (live.dist <= 1 && live.yl >= 40 && rng.chance(0.55)) return 'go';
  if (live.dist <= 2 && live.yl >= 58 && live.yl < 70 && rng.chance(0.5)) return 'go';
  if (live.yl >= 97 && rng.chance(0.45)) return 'go';
  if (inRange) return 'FG';
  if (live.yl >= 62 && live.dist <= 4) return 'go';
  return 'PUNT';
}

const RUN_TYPES: PlayType[] = ['run_in', 'run_out', 'option'];

function aiPlay(side: Side, live: LiveGame, diff: number, rng: Rng, _g: Game): string {
  const { down, dist } = live;
  let pass = basePass(PASS_RATE[side.team.offScheme] ?? 0.5, down, dist) + planPass(live);
  if (live.q >= 3 && diff < 0) pass += 0.2 * Math.min(1, -diff / 10) * (live.q >= 4 ? 1.5 : 1);
  if (halfEnding(live) && diff <= 0) pass += 0.3;
  if (live.q === 4 && diff > 0) pass -= live.clock < 300 ? 0.35 : 0.2;
  if (live.yl >= 97) pass -= 0.1;
  const throwIt = rng.chance(clamp(pass, 0.08, 0.95));

  if (!throwIt && (live.yl >= 97 || (dist <= 1 && live.yl >= 85)) && rng.chance(0.6)) {
    return `Goal Line|${rng.chance(0.55) ? 'Power' : 'Dive'}`;
  }
  const w: Partial<Record<PlayType, number>> = throwIt
    ? dist >= 15 ? { deep: 3, medium: 3, short: 1, screen: 0.6, pa_deep: down <= 2 ? 1 : 0 }
      : dist >= 7 ? { medium: 2.5, short: 2.5, quick: 1.5, deep: 1, screen: 0.8, pa_short: down <= 2 ? 1.2 : 0.2, pa_deep: down <= 2 ? 0.8 : 0 }
        : { quick: 3, short: 2.5, screen: 1, medium: 0.8, deep: down <= 2 ? 0.7 : 0.2, pa_short: down <= 2 ? 1.2 : 0.4, pa_deep: down <= 2 ? 0.6 : 0 }
    : dist <= 2 ? { run_in: 3, option: 1.5, run_out: 1 } : { run_in: 2, run_out: 1.6, option: 1.6 };
  const plays = side.book.filter(p => p.formation !== 'Goal Line' && (w[CONCEPTS[p.concept].type] ?? 0) > 0);
  if (!plays.length) return side.book[0].id;
  return pickWeighted(rng, plays, plays.map(p => w[CONCEPTS[p.concept].type]! * (planFeatures(live, p.concept) ? GAME_PLAN.featuredWeight : 1))).id;
}

/** What the defensive coordinator would call. */
export function aiDefense(lg: League, live: LiveGame, rng: Rng): string {
  const defTeam = lg.teams[other(gameOf(lg, live), live.poss) - 1];
  const w: Record<string, number> = { ...BASE_CALLS };
  const { down, dist } = live;
  if (down >= 3 && dist >= 7) { w.cover2 *= 1.5; w.cover4 *= 1.6; w.firezone *= 1.6; w.cover0 *= 1.4; w.runstop *= 0.2; }
  if (dist <= 2) { w.runstop *= 3; w.cover0 *= 1.5; w.cover4 *= 0.4; w.cover2 *= 0.5; }
  if (live.yl >= 95) { w.runstop *= 2; w.cover0 *= 2; w.cover1 *= 1.5; }
  const lead = -margin(lg, live, live.poss);
  if (live.q >= 4 && live.clock < 180 && lead >= 4 && live.yl < 70) { w.prevent = lead >= 9 ? 5 : 2; w.cover0 = 0; }
  for (const [k, m] of Object.entries(DEF_STYLE[defTeam.defScheme] ?? {})) w[k] *= m ?? 1;
  for (const [k, m] of Object.entries(planCalls(live, defTeam.id))) w[k] *= m;
  // your coordinator mixes in the calls you designed, when the situation suits them
  if (defTeam.id === lg.userTeamId) for (const c of DEF_CALLS) if (c.id.startsWith('cdef:')) w[c.id] = (w[nearestStandard(c)] ?? 1) * 0.9;
  const ids = Object.keys(w);
  return pickWeighted(rng, ids, ids.map(k => w[k]));
}

/* ---------------- resolving a snap ---------------- */

interface Outcome {
  kind: 'run' | 'pass' | 'sack' | 'scramble' | 'kneel';
  yards: number;
  complete?: boolean;
  int?: boolean;
  intReturn?: number;
  fumble?: boolean;
  fumbleLost?: boolean;
  carrier?: Player; passer?: Player; target?: Player; defender?: Player; tackler?: Player;
  air?: number;
  role: string;
  outOfBounds: boolean;
  why: string;
}

const name = (p?: Player) => (p ? `${p.first[0]}. ${p.last}` : 'the ball carrier');

function pickTackler(rng: Rng, d: Side, yards: number, wide: boolean): Player | undefined {
  const near = [...d.dt, ...d.de], mid = [...(d.mlb ? [d.mlb] : []), ...d.olb], deep = dbs(d);
  const groups = yards <= 1 ? [near, mid, deep] : yards < 9 ? [mid, near, deep] : [deep, mid, near];
  const weights = wide ? [1, 3, 2] : [4, 2, 1];
  const all: Player[] = [], ws: number[] = [];
  groups.forEach((gr, i) => gr.forEach(p => { all.push(p); ws.push(weights[i] * (0.6 + r(p, 'tak') / 150 + r(p, 'pur') / 300)); }));
  return all.length ? pickWeighted(rng, all, ws) : undefined;
}

/** Good days and bad days: each team's form for one game, in rating points (same spread as the quick sim). */
function form(lg: League, gameId: number, team: number): number {
  const realism = lg.settings.realism / 100;
  const sd = (SIM.gameNoise[1] + (SIM.gameNoise[0] - SIM.gameNoise[1]) * realism) * PBP.formShare;
  return makeRng(((gameId * 2654435761) ^ (team * 40503)) >>> 0).normal(0, sd);
}

function homeEdge(lg: League, live: LiveGame, team: number) {
  const g = gameOf(lg, live);
  if (!g) return 0;
  const opp = g.home === team ? g.away : g.home;
  const f = (form(lg, g.id, team) - form(lg, g.id, opp) - blowoutEase(margin(lg, live, team))) / 8;
  if (g.neutral) return f;
  const e = (SIM.homeEdge + (lg.teams[g.home - 1].facilities.stadium - 5) * 0.3) / 8;
  return (g.home === team ? e : -e) + f;
}

function resolveRun(lg: League, live: LiveGame, rng: Rng, o: Side, d: Side, play: OffPlay, dc: DefCall): Outcome {
  const c = CONCEPTS[play.concept];
  let role: string = targetRole(play.formation, play.concept);
  if (c.type === 'option') {
    const x = rng.next();
    role = play.concept === 'Triple Option' ? (x < 0.4 ? role : x < 0.75 ? 'QB' : 'RB') : play.concept === 'Read Option' ? (x < 0.35 ? 'QB' : role) : role;
  }
  // the backup back spells the starter on about a third of the carries
  const carrier = role === 'QB' ? o.qb : role === 'RB' && o.rb2 && rng.chance(PBP.run.rb2Share) ? o.rb2 : playerFor(o, role);
  const wide = c.type === 'run_out' || (c.type === 'option' && role !== 'FB');
  const block = avg(o.ol.map(p => r(p, 'rbk'))) + (play.formation === 'I-Form' || play.formation === 'Goal Line' || play.formation === 'Pro Set' ? r(o.fb, 'lbk') / 25 : 0);
  const skill = r(carrier, 'spd') * 0.22 + r(carrier, 'acc') * 0.1 + r(carrier, 'elu') * 0.14 + r(carrier, 'btk') * 0.18 + r(carrier, 'vis') * 0.16 + r(carrier, 'trk') * 0.1 + r(carrier, 'car') * 0.1;
  const stoppers = wide ? [...d.olb, ...d.de, ...d.cb.slice(0, 2), ...(d.ss ? [d.ss] : [])] : [...d.dt, ...d.de, ...(d.mlb ? [d.mlb] : []), ...d.olb];
  const stop = avg(stoppers.map(p => (r(p, 'tak') + r(p, 'bsh') + r(p, 'pur') + r(p, 'prc')) / 4));
  let power = 0.55 * block + 0.45 * skill;
  // abilities: road graders up front, quick feet, film junkies reading the run
  power += [...o.ol, o.fb, o.te].filter(p => has(p, 'roadgrader')).length * 1.2 + (has(carrier, 'quickfeet') ? 1.5 : 0);
  const readers = stoppers.filter(p => has(p, 'filmjunkie')).length;
  const boxAdj = (7 - dc.box) * PBP.run.boxEffect * (wide ? 0.5 : 1);
  const blitz = dc.rushers >= 5;
  const optionBonus = c.type === 'option' && dc.coverage === 'man' ? 0.6 : 0;
  const plan = planEdge(live, d.team.id, play.concept, true);
  const mean = plan.run + PBP.run.base + (power - stop - Math.min(2, readers) * 1.2) * PBP.run.perPoint + boxAdj + optionBonus - (blitz ? 0.5 : 0) + homeEdge(lg, live, live.poss) + (o.edge.off - d.edge.def) * PBP.run.perPoint;
  let yards = Math.round(rng.normal(mean, PBP.run.sd + (blitz ? 1.5 : 0) + (wide ? 1 : 0)));
  let why = '';
  const dbSpd = avg(dbs(d).map(p => r(p, 'spd')));
  if (yards >= 5 && rng.chance(clamp(PBP.run.breakaway + (r(carrier, 'spd') - dbSpd) / 300 + (blitz ? 0.05 : 0) + (has(carrier, 'highlight') ? 0.06 : 0), 0.02, 0.3))) {
    yards += Math.round(8 + rng.next() ** 1.6 * 60);
    why = blitz ? `${dc.name} sent extra rushers and left nobody to clean up: one cut and ${name(carrier)} was gone.`
      : `${name(carrier)} (speed ${r(carrier, 'spd')}) outran the secondary (average speed ${Math.round(dbSpd)}).`;
  }
  yards = Math.max(-6, yards);
  if (!why) {
    if (dc.box >= 8 && yards <= 2) why = `${dc.name} put 8 in the box: the run had nowhere to go.`;
    else if (dc.box <= 6 && !wide && yards >= 5) why = `Only ${dc.box} in the box: the line won up front.`;
    else if (power - stop > 8 && yards >= 4) why = `Your blockers are pushing them around (run game ${Math.round(power)} vs run defense ${Math.round(stop)}).`;
    else if (stop - power > 8 && yards <= 2) why = `Their front is winning (run defense ${Math.round(stop)} vs run game ${Math.round(power)}).`;
    else if (optionBonus && yards >= 4) why = 'Man coverage turned defenders away from the ball: the option read was easy.';
    else if (plan.note && yards >= 5) why = plan.note;
    else if (plan.against && yards <= 2) why = plan.against;
    else if (yards < 0) why = 'Penetration in the backfield blew the play up.';
    else why = yards >= 6 ? 'Good blocking and a clean cut.' : 'The defense swarmed to the ball.';
  }
  const fumble = rng.chance(PBP.run.fumble * (1.6 - r(carrier, 'car') / 100) * liveWx(lg, live).fumble);
  return {
    kind: 'run', yards, carrier, role, outOfBounds: wide && rng.chance(0.3), fumble, fumbleLost: fumble && rng.chance(0.55),
    tackler: pickTackler(rng, d, yards, wide), why,
  };
}

function resolvePass(lg: League, live: LiveGame, rng: Rng, o: Side, d: Side, play: OffPlay, dc: DefCall): Outcome {
  const c = CONCEPTS[play.concept];
  const qb = o.qb;
  const t = c.type;
  const rushers = dc.rushers + (t === 'pa_short' || t === 'pa_deep' ? 0.3 : 0);
  const rush = avg([...d.de, ...d.dt, ...d.olb].map(p => (r(p, 'pmv') + r(p, 'fmv')) / 2));
  const pbk = avg(o.ol.map(p => r(p, 'pbk')));
  let pressure = PBP.pass.pressureBase + (rushers - 4) * PBP.pass.pressurePerRusher + (rush - pbk) / 150
    - o.ol.filter(p => has(p, 'wall')).length * 0.015
    + (live.down === 3 ? [...d.de, ...d.olb].filter(p => has(p, 'edgeterror')).length * 0.07 : 0);
  if (has(qb, 'pocketescape')) pressure *= 0.8;
  if (t === 'quick' || t === 'screen') pressure *= 0.45;
  if (t === 'deep' || t === 'pa_deep') pressure *= 1.3;
  const pressured = rng.chance(clamp(pressure, 0.03, 0.75));
  const rushWhy = `${dc.rushers} rushers against ${o.ol.length} blockers: the pressure got home.`;
  if (pressured) {
    if (qb && r(qb, 'spd') > 65 && rng.chance(PBP.pass.scramble * (r(qb, 'spd') - 55) / 15)) {
      const y = Math.max(0, Math.round(rng.normal(5 + (r(qb, 'spd') - 70) / 6, 4)));
      return { kind: 'scramble', yards: y, carrier: qb, role: 'QB', outOfBounds: rng.chance(0.4), tackler: pickTackler(rng, d, y, true), why: `${name(qb)} escaped the rush and took off.` };
    }
    if (rng.chance(PBP.pass.sackShare * (1.25 - r(qb, 'pkt') / 120))) {
      const rushersP = [...d.de, ...d.olb, ...d.dt];
      const sacker = rushersP.length ? pickWeighted(rng, rushersP, rushersP.map(p => (p.pos === 'DE' || p.pos === 'OLB' ? 2 : 1) * r(p, 'pmv'))) : undefined;
      const y = -Math.max(1, Math.round(rng.normal(7, 2.5)));
      const fumble = rng.chance(0.08);
      return { kind: 'sack', yards: y, passer: qb, carrier: qb, defender: sacker, role: 'QB', outOfBounds: false, fumble, fumbleLost: fumble && rng.chance(0.55), why: rushWhy };
    }
  }
  // who gets the ball: first read, or a check-down under pressure / tight coverage
  let role: string = targetRole(play.formation, play.concept);
  let depth = c.depth;
  if (rng.chance(pressured ? 0.45 : 0.18)) {
    const options = (['RB', 'TE', 'WR3', 'FB'] as Role[]).filter(x => x !== role && playerFor(o, x));
    if (options.length) { role = rng.pick(options); depth = rng.int(1, 6); }
  }
  const target = playerFor(o, role);
  const cover = coverMan(d, role);
  const air = Math.max(-3, Math.min(Math.round(depth + rng.normal(0, 1.5)), 100 - live.yl + 8));
  const acc = air <= 7 ? r(qb, 'sac') : air <= 16 ? r(qb, 'mac') : r(qb, 'dac');
  const route = air <= 7 ? r(target, 'srr') : air <= 16 ? r(target, 'mrr') : r(target, 'drr');
  const matchup = dc.coverage === 'man'
    ? ((route + r(target, 'spd')) / 2 - (r(cover, 'mcv') + r(cover, 'spd')) / 2) / 120
    : ((route + r(target, 'iq')) / 2 - (r(cover, 'zcv') + r(cover, 'prc')) / 2) / 140;
  let adj = 0;
  // reasons the offense or the defense had the edge, used for the "why" note
  let good = '', bad = '';
  const deepBall = t === 'deep' || t === 'pa_deep';
  // abilities
  const close = live.q >= 4 && Math.abs(live.home_box.pts - live.away_box.pts) <= 8;
  if (has(target, 'surehands')) adj += 0.025;
  if (has(qb, 'franchisearm')) { adj += deepBall ? 0.07 : 0.025; good ||= deepBall ? `${name(qb)}'s Franchise Arm dropped it in the bucket.` : ''; }
  if (close && (has(qb, 'clutch') || has(target, 'clutch'))) { adj += 0.04; good ||= 'Clutch Gene: ice in the veins in a close fourth quarter.'; }
  if (dc.coverage === 'man' && has(cover, 'lockdown')) { adj -= 0.05; bad ||= `${name(cover)} is a Lockdown corner.`; }
  if (deepBall) {
    adj += [0.16, 0, -0.07, -0.15][dc.deep];
    if (dc.deep === 0) good = `${dc.name} left nobody deep.`;
    if (dc.deep >= 2) bad = `${dc.deep} deep safeties took away the deep ball.`;
  }
  if ((t === 'quick' || t === 'short') && dc.coverage === 'zone' && dc.deep >= 2) { adj += 0.05; good ||= `${dc.name} sat back deep, leaving room underneath.`; }
  if (dc.coverage === 'man' && (play.concept === 'Mesh' || play.concept === 'Slants')) { adj += 0.05; good ||= 'Crossing routes rubbed off the man defenders.'; }
  if (t === 'pa_short' || t === 'pa_deep') {
    if (dc.box >= 7) { adj += 0.07; good ||= `The play-action fake froze the ${dc.box}-man box.`; } else { adj -= 0.02; bad ||= `Only ${dc.box} in the box, so nobody bit on the fake.`; }
  }
  if (t === 'screen') {
    if (dc.rushers >= 5) { adj += 0.1; good ||= 'The screen burned the blitz.'; } else if (dc.id === 'prevent' || dc.box <= 6) { adj -= 0.04; bad ||= 'Plenty of defenders were waiting for the screen.'; }
  }
  const plan = planEdge(live, d.team.id, play.concept, false);
  adj += plan.comp;
  if (matchup > 0.06) good ||= `${name(target)} (${target?.ovr}) beat ${name(cover)} (${cover?.ovr}) in coverage.`;
  if (matchup < -0.06) bad ||= `${name(cover)} (${cover?.ovr}) blanketed ${name(target)} (${target?.ovr}).`;
  if (plan.note) good ||= plan.note;
  if (plan.against) bad ||= plan.against;
  if (pressured) bad = `Pressure: ${dc.rushers} rushers hurried the throw.`;
  const base = PBP.pass.base[t] ?? 0.6;
  const pComp = clamp(base + (acc - 60) / 160 + (r(target, 'cth') - 60) / 250 + matchup * PBP.matchup + adj - (pressured ? 0.14 : 0) + homeEdge(lg, live, live.poss) / 20 + (o.edge.off - d.edge.def) / 120 - liveWx(lg, live).acc, 0.08, 0.93);
  const pInt = clamp((PBP.pass.int[t] ?? 0.025) + (pressured ? 0.02 : 0) - ((r(qb, 'iq') + r(qb, 'awr')) / 2 - 60) / 2000
    + ((dc.coverage === 'man' ? r(cover, 'mcv') : r(cover, 'zcv')) - 60) / 2500 + (deepBall && dc.deep >= 2 ? 0.01 : 0)
    + (has(cover, 'ballhawk') || has(d.fs, 'ballhawk') ? 0.012 : 0), 0.003, 0.1);
  const x = rng.next();
  if (x < pInt) {
    const picker = deepBall && (d.fs || d.ss) && rng.chance(0.5) ? (d.fs ?? d.ss) : cover;
    const ret = Math.max(0, Math.round(rng.normal(8, 9)));
    return { kind: 'pass', yards: 0, int: true, intReturn: ret, passer: qb, target, defender: picker, air, role, outOfBounds: false, why: bad || `${name(picker)} jumped the route.` };
  }
  if (x < pInt + pComp) {
    const ya = (PBP.pass.yac[t] ?? 3.5) + ((r(target, 'spd') + r(target, 'elu')) / 2 - (r(cover, 'spd') + r(cover, 'tak')) / 2) / 15 + (has(target, 'yac') ? 2 : 0);
    let yac = Math.max(0, Math.round(rng.normal(ya, 3)));
    if (rng.chance(clamp(0.03 + (r(target, 'spd') - r(cover, 'spd')) / 300 + (dc.deep === 0 ? 0.08 : 0) + (has(target, 'highlight') ? 0.06 : 0), 0.01, 0.22))) {
      yac += Math.round(6 + rng.next() ** 1.7 * 55);
      good ||= `${name(target)} broke free after the catch.`;
    }
    const yards = air + yac;
    const fumble = rng.chance(0.006);
    return {
      kind: 'pass', yards, complete: true, passer: qb, target, carrier: target, air, role,
      outOfBounds: rng.chance(play.concept === 'Quick Out' || play.concept === 'Comeback' || play.concept === 'Go Route' ? 0.5 : 0.18),
      fumble, fumbleLost: fumble && rng.chance(0.55), tackler: pickTackler(rng, d, yards, true), defender: cover,
      why: good || (yards >= 15 ? 'Clean pocket and a well-thrown ball.' : bad ? `Completed anyway. ${bad}` : 'An easy completion.'),
    };
  }
  return { kind: 'pass', yards: 0, complete: false, passer: qb, target, defender: rng.chance(0.4) ? cover : undefined, air, role, outOfBounds: false, why: bad || (good ? `${good} But the throw was off target.` : 'Tight coverage or an off-target throw.') };
}

/* ---------------- applying results ---------------- */

const DOWN = ['', '1st', '2nd', '3rd', '4th'];
export function downText(down: number, dist: number, yl: number) {
  return `${DOWN[down] ?? ''} & ${yl + dist >= 100 ? 'Goal' : dist}`;
}
export function spotText(lg: League, g: Game, poss: number, yl: number) {
  if (yl === 50) return 'the 50';
  const own = lg.teams[poss - 1].abbr;
  const opp = lg.teams[other(g, poss) - 1].abbr;
  return yl < 50 ? `${own} ${yl}` : `${opp} ${100 - yl}`;
}

class Engine {
  rng: Rng;
  g: Game;
  constructor(public lg: League, public live: LiveGame) {
    this.rng = makeRng(live.rngState);
    this.g = gameOf(lg, live);
  }
  add(p: Player | undefined, k: StatKey, v = 1) { if (p) (this.live.lines[p.id] ??= emptyLine())[SI[k]] += v; }
  boxFor(team: number) { return boxOf(this.lg, this.live, team); }
  get defTeam() { return other(this.g, this.live.poss); }
  points(team: number, pts: number) {
    const b = this.boxFor(team);
    const qi = Math.min(this.live.q - 1, 4);
    while (b.q.length <= qi) { this.live.home_box.q.push(0); this.live.away_box.q.push(0); }
    b.q[qi] += pts; b.pts += pts;
  }
  log(entry: Omit<PlayLog, 'q' | 'clock' | 'score' | 'off' | 'down' | 'dist' | 'yl'>, before: { off: number; down: number; dist: number; yl: number; q: number; clock: number }): PlayLog {
    const l: PlayLog = { ...before, ...entry, score: [this.live.home_box.pts, this.live.away_box.pts] };
    this.live.log.push(l);
    return l;
  }
  snapshot() { const { poss, down, dist, yl, q, clock } = this.live; return { off: poss, down, dist, yl, q, clock }; }
  abbr(team: number) { return this.lg.teams[team - 1].abbr; }

  /** run clock after a snap; returns seconds used */
  runClock(secs: number, clockRuns: boolean) {
    const live = this.live;
    if (live.q >= 5) return 0; // no clock in overtime
    let used = secs;
    if (clockRuns && live.phase === 'play') {
      const off = live.poss;
      const diff = margin(this.lg, live, off);
      const decided = live.q >= 3 && Math.abs(diff) > BLOWOUT.from;
      const hurry = !decided && ((live.q === 4 && diff < 0 && live.clock < PBP.hurryInside) || (live.q === 2 && live.clock < 120));
      const milk = decided || (live.q === 4 && diff > 0 && live.clock < 600);
      let runoff = hurry ? PBP.runoff.hurry : milk ? PBP.runoff.milk : PBP.runoff.normal + planRunoff(live);
      // timeouts: the trailing defense stops the clock late; a hurrying offense saves time too
      const defI = 1 - tIdx(this.lg, live, off), offI = tIdx(this.lg, live, off);
      if (live.q === 4 && live.clock - secs < 180 && diff > 0 && live.timeouts[defI] > 0 && diff <= 16) {
        live.timeouts[defI]--; runoff = 0;
        this.note(`Timeout, ${this.abbr(other(this.g, off))}.`);
      } else if (hurry && live.clock - secs < 60 && live.timeouts[offI] > 0) {
        live.timeouts[offI]--; runoff = 0;
        this.note(`Timeout, ${this.abbr(off)}.`);
      }
      used += runoff;
    }
    used = Math.min(used, live.clock);
    live.clock -= used;
    this.boxFor(live.poss).top += used;
    return used;
  }
  note(text: string) {
    const last = this.live.log[this.live.log.length - 1];
    if (last) last.text += ` ${text}`;
  }

  /** end of a quarter / half / regulation */
  checkPeriod() {
    const live = this.live;
    if (live.q >= 5 || live.clock > 0 || live.phase === 'pat') return;
    if (live.q === 1 || live.q === 3) { live.q++; live.clock = PBP.quarterSecs; return; }
    if (live.q === 2) {
      live.q = 3; live.clock = PBP.quarterSecs; live.phase = 'kickoff';
      live.poss = other(this.g, live.openingKicker);
      live.timeouts = [PBP.timeouts, PBP.timeouts];
      return;
    }
    // end of regulation
    if (live.home_box.pts !== live.away_box.pts) { live.phase = 'over'; return; }
    this.startOt(this.rng.chance(0.5) ? this.g.home : this.g.away);
  }
  startOt(first: number) {
    const live = this.live;
    live.q = live.q < 5 ? 5 : live.q + 1;
    live.otPoss = 0; live.otFirst = first; live.clock = 0;
    this.otPossession(first);
  }
  otPossession(team: number) {
    const live = this.live;
    live.poss = team;
    if (live.q - 4 >= 3) { live.phase = 'pat'; live.yl = 97; } // two-point shootout
    else { live.phase = 'play'; live.yl = 75; live.down = 1; live.dist = 10; }
  }
  /** a possession ends in overtime (score, turnover, downs, field goal try) */
  endOtPossession() {
    const live = this.live;
    live.otPoss++;
    if (live.otPoss >= 2) {
      if (live.home_box.pts !== live.away_box.pts) { live.phase = 'over'; return; }
      this.startOt(other(this.g, live.otFirst));
      return;
    }
    this.otPossession(other(this.g, live.otFirst));
  }

  /** change of possession at a spot (yl from the new offense's goal line) */
  turnover(newYl: number) {
    const live = this.live;
    if (live.q >= 5) { this.endOtPossession(); return; }
    live.poss = this.defTeam; live.yl = clamp(newYl, 1, 99); live.down = 1; live.dist = Math.min(10, 100 - live.yl); live.phase = 'play';
  }
  touchdown(team: number) {
    this.points(team, 6);
    const live = this.live;
    live.poss = team; live.phase = 'pat'; live.yl = 97;
    // overtime: a team that is already ahead after the second possession's touchdown doesn't kick
    if (live.q >= 5 && live.otPoss === 1 && margin(this.lg, live, team) > 0) { live.otPoss = 2; live.phase = 'over'; }
  }
  safety() {
    const live = this.live;
    this.points(this.defTeam, 2);
    if (live.q >= 5) { this.endOtPossession(); return; }
    live.phase = 'kickoff'; // the team that gave up the safety kicks
    this.checkPeriod();
  }

  kickoff(onside: boolean): PlayLog {
    const live = this.live, before = { ...this.snapshot(), down: 0 };
    const kicker = live.poss, recv = other(this.g, kicker);
    const ks = sideFor(this.lg, this.lg.teams[kicker - 1]);
    const rs = sideFor(this.lg, this.lg.teams[recv - 1]);
    live.phase = 'play'; live.down = 1; live.dist = 10;
    if (onside) {
      const got = this.rng.chance(PBP.kick.onside);
      live.poss = got ? kicker : recv; live.yl = got ? 46 : 54;
      this.runClock(3, false);
      return this.log({ kind: 'onside', yards: 10, result: got ? 'gain' : 'gain', text: `Onside kick... ${got ? `recovered by ${this.abbr(kicker)}!` : `${this.abbr(recv)} recovers.`}`, big: got }, before);
    }
    live.poss = recv;
    if (this.rng.chance(PBP.kick.touchback * (0.6 + r(ks.k, 'kpw') / 150))) {
      live.yl = 25;
      return this.log({ kind: 'kickoff', yards: 65, result: 'touchback', text: `${name(ks.k)} kicks off. Touchback.` }, before);
    }
    const returner = [...rs.wr, rs.rb, rs.rb2].filter(Boolean).sort((a, b) => r(b, 'spd') - r(a, 'spd'))[0];
    const ret = Math.round(clamp(this.rng.normal(PBP.kick.returnMean + (r(returner, 'spd') - 75) / 4, 7), 8, 60));
    this.runClock(this.rng.int(5, 8), false);
    if (this.rng.chance(PBP.kick.returnTd)) {
      this.touchdown(recv);
      return this.log({ kind: 'kickoff', yards: 100, carrier: returner?.id, result: 'td', text: `${name(returner)} takes the kickoff all the way back! Touchdown ${this.abbr(recv)}!`, big: true }, before);
    }
    live.yl = ret;
    this.checkPeriod();
    return this.log({ kind: 'kickoff', yards: ret, carrier: returner?.id, result: 'gain', text: `${name(ks.k)} kicks off, ${name(returner)} returns it to the ${ret}.` }, before);
  }

  pat(choice: string, play?: string, defCall?: string): PlayLog {
    const live = this.live, before = { ...this.snapshot(), down: 0, dist: 3 };
    const team = live.poss;
    const s = sideFor(this.lg, this.lg.teams[team - 1]);
    let text: string, ok: boolean;
    const forcedTwo = live.q - 4 >= 2;
    if (choice === 'XP' && !forcedTwo) {
      ok = this.rng.chance(clamp(0.9 + r(s.k, 'kac') / 1000, 0.85, 0.995));
      this.add(s.k, 'xpa'); if (ok) this.add(s.k, 'xpm');
      if (ok) this.points(team, 1);
      text = `${name(s.k)}'s extra point is ${ok ? 'good' : 'NO GOOD'}.`;
      this.finishPat();
      return this.log({ kind: 'xp', yards: 0, result: ok ? 'good' : 'no good', text, big: !ok }, before);
    }
    const d = sideFor(this.lg, this.lg.teams[other(this.g, team) - 1]);
    const callId = play && play !== 'TWO' && play !== 'XP' ? play : aiPlay(s, { ...live, down: 3, dist: 3 } as LiveGame, margin(this.lg, live, team), this.rng, this.g);
    const pl = playOf(callId), dc = defCallOf(defCall ?? 'runstop');
    const out = RUN_TYPES.includes(CONCEPTS[pl.concept].type) ? resolveRun(this.lg, live, this.rng, s, d, pl, dc) : resolvePass(this.lg, live, this.rng, s, d, pl, dc);
    ok = !out.int && !out.fumbleLost && (out.kind === 'pass' ? !!out.complete : true) && out.yards >= 3;
    if (ok) this.points(team, 2);
    text = `Two-point try: ${CONCEPTS[pl.concept].name}... ${ok ? 'GOOD!' : 'no good.'}`;
    this.finishPat();
    return this.log({ kind: 'two', call: callId, defCall: dc.id, yards: out.yards, air: out.air, role: out.role, carrier: out.carrier?.id, result: ok ? 'good' : 'no good', text, why: out.why, big: true }, before);
  }
  finishPat() {
    const live = this.live;
    if (live.q >= 5) { this.endOtPossession(); return; }
    live.phase = 'kickoff';
    this.checkPeriod();
  }

  punt(): PlayLog {
    const live = this.live, before = this.snapshot();
    const s = sideFor(this.lg, this.lg.teams[live.poss - 1]);
    this.add(s.p, 'pnt');
    if (this.rng.chance(PBP.punt.block)) {
      this.runClock(5, false);
      this.turnover(100 - live.yl + 8);
      return this.log({ kind: 'punt', yards: 0, result: 'gain', text: 'The punt is BLOCKED!', big: true }, before);
    }
    const dist = Math.round(clamp(this.rng.normal(38 + (r(s.p, 'ppw') - 60) / 5 + (has(s.p, 'coffin') ? 3 : 0), 6), 20, 70));
    this.add(s.p, 'pntyd', dist);
    const land = live.yl + dist;
    this.runClock(this.rng.int(6, 10), false);
    if (land >= 100) {
      this.turnover(20);
      this.checkPeriod();
      return this.log({ kind: 'punt', yards: dist, result: 'touchback', text: `${name(s.p)} punts ${dist} yards into the end zone. Touchback.` }, before);
    }
    const ret = land >= 88 ? 0 : Math.max(0, Math.round(this.rng.normal(PBP.punt.returnMean, 5)));
    this.turnover(100 - land + ret);
    this.checkPeriod();
    return this.log({ kind: 'punt', yards: dist, result: 'gain', text: `${name(s.p)} punts ${dist} yards${ret ? `, returned ${ret}` : ', fair catch'}.` }, before);
  }

  fieldGoal(): PlayLog {
    const live = this.live, before = this.snapshot();
    const s = sideFor(this.lg, this.lg.teams[live.poss - 1]);
    const dist = 117 - live.yl;
    const kp = s.k ? clamp(0.98 - (dist - 20) * (0.018 - r(s.k, 'kac') / 9000) - (dist > 45 ? (60 - r(s.k, 'kpw')) / 200 : 0) - (dist > 55 ? 0.15 : 0) + s.edge.st / 100 + (dist > 45 && has(s.k, 'bigleg') ? 0.06 : 0) - liveWx(this.lg, live).kick
      + (live.q >= 4 && Math.abs(live.home_box.pts - live.away_box.pts) <= 3 && has(s.k, 'clutch') ? 0.04 : 0), 0.05, 0.99) : 0.4;
    this.add(s.k, 'fga');
    const ok = this.rng.chance(kp);
    this.runClock(5, false);
    const team = live.poss;
    if (ok) {
      this.add(s.k, 'fgm');
      if (s.k) { const line = (live.lines[s.k.id] ??= emptyLine()); line[SI.fglng] = Math.max(line[SI.fglng], dist); }
      this.points(team, 3);
      const late = live.q >= 4 && Math.abs(margin(this.lg, live, team)) <= 3;
      if (live.q >= 5) this.endOtPossession(); else { live.phase = 'kickoff'; this.checkPeriod(); }
      return this.log({ kind: 'fg', yards: dist, result: 'good', text: `${name(s.k)}'s ${dist}-yard field goal is GOOD.`, big: late || dist >= 50 }, before);
    }
    this.turnover(Math.max(20, 100 - (live.yl - 7)));
    if (live.q < 5) this.checkPeriod();
    return this.log({ kind: 'fg', yards: dist, result: 'no good', text: `${name(s.k)}'s ${dist}-yard field goal is NO GOOD.`, big: live.q >= 4 }, before);
  }

  kneel(): PlayLog {
    const live = this.live, before = this.snapshot();
    const s = sideFor(this.lg, this.lg.teams[live.poss - 1]);
    this.add(s.qb, 'ratt'); this.add(s.qb, 'ryd', -1);
    this.boxFor(live.poss).plays++; this.boxFor(live.poss).ryd -= 1; this.boxFor(live.poss).yds -= 1;
    live.yl -= 1;
    live.down++; live.dist++;
    // a kneel lets the clock run its full 40 seconds unless the defense stops it
    const defI = 1 - tIdx(this.lg, live, live.poss);
    let used = 40;
    if (live.timeouts[defI] > 0) { live.timeouts[defI]--; used = 2; }
    used = Math.min(used, live.clock);
    live.clock -= used; this.boxFor(live.poss).top += used;
    const entry = this.log({ kind: 'kneel', call: 'Singleback|Inside Zone', defCall: 'cover3', role: 'QB', yards: -1, carrier: s.qb?.id, result: 'gain', text: `${name(s.qb)} takes a knee.` }, before);
    if (live.down > 4 && live.clock > 0) this.turnover(100 - live.yl);
    this.checkPeriod();
    return entry;
  }

  scrimmage(callId: string, defId: string): PlayLog {
    const live = this.live, before = this.snapshot();
    const off = live.poss, defT = this.defTeam;
    const o = sideFor(this.lg, this.lg.teams[off - 1]);
    const d = sideFor(this.lg, this.lg.teams[defT - 1]);
    const play = playOf(callId), dc = defCallOf(defId);
    const ob = this.boxFor(off);

    // penalties: a flag replaces the play
    if (this.rng.chance(PBP.penaltyRate)) {
      const onOffense = this.rng.chance(0.55);
      const isPass = !RUN_TYPES.includes(CONCEPTS[play.concept].type);
      const kind = onOffense ? (this.rng.chance(0.5) ? ['False start', 5] : ['Holding', 10]) : isPass && this.rng.chance(0.4) ? ['Pass interference', 15] : this.rng.chance(0.6) ? ['Offside', 5] : ['Personal foul', 15];
      const [what, yds] = kind as [string, number];
      const team = onOffense ? off : defT;
      const pb = this.boxFor(team);
      const half = onOffense ? Math.min(yds, Math.floor(live.yl / 2)) : Math.min(yds, Math.floor((100 - live.yl) / 2));
      pb.pen++; pb.penYds += half;
      if (onOffense) { live.yl -= half; live.dist += half; } else {
        live.yl += half; live.dist -= half;
        if (live.dist <= 0 || yds === 15) { live.down = 1; live.dist = Math.min(10, 100 - live.yl); ob.fd++; }
      }
      this.runClock(what === 'False start' || what === 'Offside' ? 0 : this.rng.int(4, 7), false);
      this.checkPeriod();
      return this.log({ kind: 'penalty', call: callId, defCall: defId, yards: onOffense ? -half : half, result: 'penalty', text: `Flag: ${what}, ${this.abbr(team)}, ${half} yards.` }, before);
    }

    const ctype = CONCEPTS[play.concept].type;
    const out = RUN_TYPES.includes(ctype) ? resolveRun(this.lg, live, this.rng, o, d, play, dc) : resolvePass(this.lg, live, this.rng, o, d, play, dc);
    ob.plays++;
    const third = live.down === 3;
    if (third) ob.third[1]++;
    let yards = out.yards;
    // can't gain more than the field allows
    yards = Math.min(yards, 100 - live.yl);
    const secs = this.rng.int(PBP.playSecs[0], PBP.playSecs[1]) + (yards > 20 ? 3 : 0);
    const label = CONCEPTS[play.concept].name;
    const base = { call: callId, defCall: defId, air: out.air, role: out.role, why: out.why, carrier: out.carrier?.id, passer: out.passer?.id, defender: (out.defender ?? out.tackler)?.id };

    // --- interceptions
    if (out.int) {
      this.add(out.passer, 'att'); this.add(out.passer, 'int'); this.add(out.target, 'tgt'); this.add(out.defender, 'dint');
      ob.to++;
      this.runClock(secs, false);
      const spot = live.yl + (out.air ?? 0);
      if (spot >= 100 && (out.intReturn ?? 0) < 8) {
        this.turnover(25);
        return this.log({ ...base, kind: 'pass', yards: 0, result: 'int', text: `${label}: ${name(out.passer)} is INTERCEPTED in the end zone by ${name(out.defender)}. Touchback.`, big: true }, before);
      }
      const newYl = 100 - spot + (out.intReturn ?? 0);
      if (newYl >= 100 || (out.intReturn! > 25 && this.rng.chance(0.35))) {
        live.poss = defT;
        this.touchdown(defT);
        return this.log({ ...base, kind: 'pass', yards: 0, result: 'int', text: `${label}: INTERCEPTED by ${name(out.defender)} and returned for a TOUCHDOWN!`, big: true }, before);
      }
      this.turnover(newYl);
      this.checkPeriod();
      return this.log({ ...base, kind: 'pass', yards: 0, result: 'int', text: `${label}: ${name(out.passer)}'s pass is INTERCEPTED by ${name(out.defender)}, returned ${out.intReturn} yards.`, big: true }, before);
    }

    // --- stats for the snap
    if (out.kind === 'pass') {
      this.add(out.passer, 'att'); this.add(out.target, 'tgt');
      if (out.complete) {
        this.add(out.passer, 'cmp'); this.add(out.passer, 'pyd', yards); this.add(out.target, 'rec'); this.add(out.target, 'recyd', yards);
        ob.pyd += yards; ob.yds += yards;
      } else if (out.defender) this.add(out.defender, 'pbu');
    } else if (out.kind === 'sack') {
      this.add(out.passer, 'sck'); this.add(out.defender, 'dsk'); this.add(out.defender, 'tfl'); this.add(out.defender, 'tkl');
      ob.ryd += yards; ob.yds += yards;
    } else {
      this.add(out.carrier, 'ratt'); this.add(out.carrier, 'ryd', yards);
      ob.ryd += yards; ob.yds += yards;
    }
    if (out.tackler && (out.kind !== 'pass' || out.complete) && out.kind !== 'sack' && live.yl + yards < 100) {
      this.add(out.tackler, 'tkl');
      if (yards < 0) this.add(out.tackler, 'tfl');
    }
    const incomplete = out.kind === 'pass' && !out.complete;
    const who = out.kind === 'pass' ? (out.complete ? `${name(out.passer)} to ${name(out.target)}` : `${name(out.passer)}'s pass for ${name(out.target)}`) : name(out.carrier);

    // --- fumbles
    if (out.fumble) {
      this.add(out.carrier, 'fum');
      const forcer = out.kind === 'sack' ? out.defender : out.tackler;
      this.add(forcer, 'ff');
      if (out.fumbleLost) {
        ob.to++;
        this.runClock(secs, false);
        const spot = live.yl + yards;
        if (spot <= 0) { // lost in their own end zone: defensive touchdown
          live.poss = defT;
          this.touchdown(defT);
          return this.log({ ...base, kind: out.kind, yards, result: 'fumble', text: `${who}... FUMBLE! Recovered in the end zone for a ${this.abbr(defT)} touchdown!`, big: true }, before);
        }
        this.turnover(100 - spot);
        this.checkPeriod();
        return this.log({ ...base, kind: out.kind, yards, result: 'fumble', text: `${out.kind === 'sack' ? `${name(out.passer)} is sacked` : `${who} for ${yards}`}... FUMBLE! ${this.abbr(defT)} recovers.`, big: true }, before);
      }
    }

    const newYl = live.yl + yards;
    // --- touchdown
    if (newYl >= 100) {
      if (third) ob.third[0]++;
      ob.fd++;
      if (out.kind === 'pass') { this.add(out.passer, 'ptd'); this.add(out.target, 'rectd'); } else this.add(out.carrier, 'rtd');
      this.runClock(secs, false);
      this.touchdown(off);
      return this.log({ ...base, kind: out.kind, yards, result: 'td', text: `${label}: ${who}, ${yards} yards, TOUCHDOWN ${this.abbr(off)}!`, big: true }, before);
    }
    // --- safety
    if (newYl <= 0) {
      this.runClock(secs, false);
      this.safety();
      return this.log({ ...base, kind: out.kind, yards, result: 'safety', text: `${who} is brought down in the end zone. SAFETY!`, big: true }, before);
    }

    live.yl = newYl;
    let result: PlayLog['result'] = incomplete ? 'incomplete' : 'gain';
    let first = false;
    if (!incomplete && yards >= live.dist) {
      first = true; result = 'first';
      if (third) ob.third[0]++;
      ob.fd++;
      live.down = 1; live.dist = Math.min(10, 100 - live.yl);
    } else {
      live.down++; live.dist -= incomplete ? 0 : yards;
    }
    const clockRuns = !incomplete && !out.outOfBounds && !(first && halfEnding(live));
    this.runClock(secs + (first ? 0 : 0), clockRuns);
    const yardText = incomplete ? 'incomplete' : out.kind === 'sack' ? `SACKED for ${-yards}` : `${yards >= 0 ? '' : 'loss of '}${Math.abs(yards)} yard${Math.abs(yards) === 1 ? '' : 's'}`;
    const text = `${label}: ${who}${incomplete ? '' : ','} ${yardText}${first ? '. First down' : ''}.`;
    const big = yards >= 20 || (live.down === 1 && before.down >= 3 && before.down > 0);
    let entry: PlayLog;
    if (live.down > 4) {
      entry = this.log({ ...base, kind: out.kind, yards, result: 'downs', text: `${text} Turnover on downs.`, big: true }, before);
      this.turnover(100 - live.yl);
    } else entry = this.log({ ...base, kind: out.kind, yards, result, text, big }, before);
    this.checkPeriod();
    return entry;
  }
}

/* ---------------- the public API ---------------- */

export type UserCall = 'offense' | 'defense' | null;

/** Does the user need to call this snap? (depends on the game-day mode) */
export function needsUserCall(lg: League, live: LiveGame, mode: string): UserCall {
  if (live.phase === 'over' || live.phase === 'kickoff' || mode === 'instant' || mode === 'quick') return null;
  const me = lg.userTeamId;
  const onOffense = live.poss === me;
  if (live.phase === 'pat') {
    if (!onOffense) return null;
    return mode === 'full' || live.q >= 4 ? 'offense' : null;
  }
  if (mode === 'full') return onOffense ? 'offense' : 'defense';
  const diff = Math.abs(margin(lg, live, me));
  const key = live.q >= 5 || live.down >= 3 || live.yl >= 80 || ((live.q === 2 || live.q === 4) && live.clock <= 240 && diff <= 16);
  return key ? (onOffense ? 'offense' : 'defense') : null;
}

/** Play one snap (or kick). Calls left out are made by the coordinator AI. */
export function step(lg: League, live: LiveGame, calls: Calls = {}): PlayLog | null {
  if (live.phase === 'over') return null;
  const e = new Engine(lg, live);
  let entry: PlayLog;
  if (live.phase === 'kickoff') {
    const c = calls.off ?? aiOffense(lg, live, e.rng);
    entry = e.kickoff(c === 'ONSIDE');
  } else if (live.phase === 'pat') {
    const c = calls.off ?? aiOffense(lg, live, e.rng);
    entry = e.pat(c === 'XP' ? 'XP' : 'TWO', c, calls.def ?? aiDefense(lg, live, e.rng));
  } else {
    const c = calls.off ?? aiOffense(lg, live, e.rng);
    if (c === 'PUNT') entry = e.punt();
    else if (c === 'FG') entry = e.fieldGoal();
    else if (c === 'KNEEL') entry = e.kneel();
    else entry = e.scrimmage(c, calls.def ?? aiDefense(lg, live, e.rng));
  }
  live.rngState = e.rng.state();
  return entry;
}

/** Let the coordinators play everything until the game ends (or the user is needed, when a mode is given). */
export function simLive(lg: League, live: LiveGame, untilUser?: string): void {
  let guard = 0;
  while (live.phase !== 'over' && guard++ < 1000) {
    if (untilUser && needsUserCall(lg, live, untilUser)) return;
    step(lg, live);
  }
  if (live.phase !== 'over') live.phase = 'over'; // safety net, never expected
}

export interface GameResult { home: TeamBox; away: TeamBox; ot: number; lines: Map<number, number[]>; log: PlayLog[]; plans?: Record<number, GamePlan> }

export function liveResult(live: LiveGame): GameResult {
  return {
    home: live.home_box, away: live.away_box, ot: Math.max(0, live.q - 4),
    lines: new Map(Object.entries(live.lines).map(([k, v]) => [Number(k), v])), log: live.log, plans: live.plans,
  };
}

/** Play a whole game snap by snap with both coordinators calling plays. */
export function playByPlayGame(lg: League, game: Game, seed: number): GameResult {
  const live = startLive(lg, game, seed);
  simLive(lg, live);
  return liveResult(live);
}

export const DEFENSE_CALLS = DEF_CALLS;

/* ---------------- play designer sandbox ---------------- */

export interface SandboxResult { reps: number; avg: number; success: number; comp: number; td: number; turnovers: number; sacks: number; big: number; why: string[] }

/**
 * Run one play many times against one defensive call (or a mix of every call) with your
 * starters against an opponent's, from your own 35 on 1st and 10. Nothing is saved.
 */
/** Defense sandbox: the opponent's offense runs its playbook against one of your defensive calls. */
export function sandboxDefense(lg: League, defId: string, oppId: number, reps = 400, seed = 11): SandboxResult {
  const rng = makeRng(seed);
  const me = lg.teams[lg.userTeamId - 1], opp = lg.teams[oppId - 1];
  const o = sideFor(lg, opp), d = sideFor(lg, me);
  const book = teamBook(lg, opp);
  const live: LiveGame = {
    gameId: -1, rngState: seed, q: 2, clock: 600, poss: opp.id, yl: 35, down: 1, dist: 10, phase: 'play', timeouts: [3, 3],
    openingKicker: me.id, otPoss: 0, otFirst: opp.id, home_box: box(), away_box: box(), lines: {}, log: [],
  };
  let yards = 0, success = 0, comp = 0, att = 0, td = 0, to = 0, sacks = 0, big = 0;
  const why = new Map<string, number>();
  const dc = defCallOf(defId);
  for (let i = 0; i < reps; i++) {
    const play = rng.pick(book);
    const isRun = RUN_TYPES.includes(CONCEPTS[play.concept].type);
    const out = isRun ? resolveRun(lg, live, rng, o, d, play, dc) : resolvePass(lg, live, rng, o, d, play, dc);
    const y = out.int ? 0 : Math.min(out.yards, 65);
    yards += y;
    if (y >= 4) success++;
    if (y >= 20) big++;
    if (out.yards >= 65 && !out.int) td++;
    if (out.int || out.fumbleLost) to++;
    if (out.kind === 'sack') sacks++;
    if (out.kind === 'pass') { att++; if (out.complete) comp++; }
    if (out.why) why.set(out.why, (why.get(out.why) ?? 0) + 1);
  }
  return {
    reps, avg: yards / reps, success: success / reps, comp: att ? comp / att : 0, td: td / reps, turnovers: to / reps, sacks: sacks / reps, big: big / reps,
    why: [...why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w),
  };
}

export function sandbox(lg: League, playId: string, defId: string, oppId: number, reps = 300, seed = 7): SandboxResult {
  const rng = makeRng(seed);
  const me = lg.teams[lg.userTeamId - 1], opp = lg.teams[oppId - 1];
  const o = sideFor(lg, me), d = sideFor(lg, opp);
  const play = playOf(playId);
  const live: LiveGame = {
    gameId: -1, rngState: seed, q: 2, clock: 600, poss: me.id, yl: 35, down: 1, dist: 10, phase: 'play', timeouts: [3, 3],
    openingKicker: opp.id, otPoss: 0, otFirst: me.id, home_box: box(), away_box: box(), lines: {}, log: [],
  };
  const isRun = RUN_TYPES.includes(CONCEPTS[play.concept].type);
  let yards = 0, success = 0, comp = 0, att = 0, td = 0, to = 0, sacks = 0, big = 0;
  const why = new Map<string, number>();
  for (let i = 0; i < reps; i++) {
    const dc = defId === 'mix' ? rng.pick(DEF_CALLS) : defCallOf(defId);
    const out = isRun ? resolveRun(lg, live, rng, o, d, play, dc) : resolvePass(lg, live, rng, o, d, play, dc);
    const y = out.int ? 0 : Math.min(out.yards, 65);
    yards += y;
    if (y >= 4) success++;
    if (y >= 20) big++;
    if (out.yards >= 65 && !out.int) td++;
    if (out.int || out.fumbleLost) to++;
    if (out.kind === 'sack') sacks++;
    if (out.kind === 'pass') { att++; if (out.complete) comp++; }
    if (out.why) why.set(out.why, (why.get(out.why) ?? 0) + 1);
  }
  return {
    reps, avg: yards / reps, success: success / reps, comp: att ? comp / att : 0, td: td / reps, turnovers: to / reps, sacks: sacks / reps, big: big / reps,
    why: [...why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([w]) => w),
  };
}
