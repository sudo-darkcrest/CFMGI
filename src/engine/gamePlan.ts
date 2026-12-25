// The weekly game plan: what your team knows about the next opponent (the scouting report) and how you want to
// attack them. Both teams bring a plan to your games: the other coach's staff always picks theirs, and your staff
// picks yours unless you do it yourself. Plans change what the coordinators call and give small edges on snaps
// that go the way you prepared for (and small costs on snaps that don't).

import { GAME_PLAN, PASS_RATE, PLAN_DEFAULT } from '../data/balance';
import { CONCEPTS, DEF_CALLS, DEF_STYLE, type PlayType } from '../data/playbook';
import { teamBook } from './customPlays';
import { gamesOf } from './schedule';
import { unitFor } from './sim';
import type { Game, GamePlan, League, LiveGame, Player } from './types';

const RUNS: PlayType[] = ['run_in', 'run_out', 'option'];
export const isRunType = (t: PlayType) => RUNS.includes(t);

/* ---------------- how good each unit is, compared with the division ---------------- */

export interface UnitGrades {
  /** standard deviations above the division average */
  z: { passOff: number; runOff: number; passDef: number; runDef: number };
  rank: { passOff: number; runOff: number; passDef: number; runDef: number };
  /** teams in the division */
  of: number;
}
const KEYS = ['passOff', 'runOff', 'passDef', 'runDef'] as const;

/** Grade the user's team and an opponent against every team in the opponent's division. */
export function gradeTeams(lg: League, ids: number[]): UnitGrades[] {
  const div = lg.teams[ids[ids.length - 1] - 1].divisionId;
  const units = lg.teams.filter(t => t.divisionId === div || ids.includes(t.id)).map(t => ({ id: t.id, u: unitFor(lg, t) }));
  const out = ids.map((): UnitGrades => ({ z: { passOff: 0, runOff: 0, passDef: 0, runDef: 0 }, rank: { passOff: 1, runOff: 1, passDef: 1, runDef: 1 }, of: units.length }));
  for (const k of KEYS) {
    const vals = units.map(x => x.u[k]);
    const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length) || 1;
    ids.forEach((id, i) => {
      const v = units.find(x => x.id === id)!.u[k];
      out[i].z[k] = (v - mean) / sd;
      out[i].rank[k] = 1 + vals.filter(x => x > v).length;
    });
  }
  return out;
}

/* ---------------- the staff's pick ---------------- */

/** What a coaching staff would choose against this opponent. */
function pickPlan(lg: League, teamId: number, oppId: number, me: UnitGrades, them: UnitGrades): GamePlan {
  const G = GAME_PLAN.staff;
  const passGap = me.z.passOff - them.z.passDef, runGap = me.z.runOff - them.z.runDef;
  const attack = passGap - runGap > G.lean ? 'pass' : runGap - passGap > G.lean ? 'run' : 'balanced';
  // what they do most, and what they do best
  const theirPass = ((PASS_RATE[lg.teams[oppId - 1].offScheme] ?? 0.5) - 0.5) * G.rateWeight + (them.z.passOff - them.z.runOff) * 0.5;
  const focus = theirPass > G.focus ? 'pass' : theirPass < -G.focus ? 'run' : 'balanced';
  // a better team wants more snaps, an underdog wants fewer
  const gap = KEYS.reduce((s, k) => s + me.z[k] - them.z[k], 0);
  return {
    attack, focus, tempo: gap > G.tempo ? 'fast' : gap < -G.tempo ? 'slow' : 'normal', fourth: gap < -G.tempo ? 'bold' : 'normal',
    featured: staffPlays(lg, teamId, attack),
  };
}

/** Two plays that fit the plan: one the team leans on, one to keep the defense honest. */
function staffPlays(lg: League, teamId: number, attack: GamePlan['attack']): string[] {
  const list = planConcepts(lg, teamId);
  const run = list.find(c => isRunType(CONCEPTS[c].type)), pass = list.find(c => ['quick', 'short'].includes(CONCEPTS[c].type));
  const medium = list.find(c => CONCEPTS[c].type === 'medium');
  const picks = attack === 'pass' ? [pass, medium] : attack === 'run' ? [run, list.find(c => c !== run && isRunType(CONCEPTS[c].type))] : [run, pass];
  return picks.filter((c): c is string => !!c).slice(0, GAME_PLAN.featuredMax);
}

/** Every play concept in a team's playbook. */
export const planConcepts = (lg: League, teamId: number) => [...new Set(teamBook(lg, lg.teams[teamId - 1]).filter(p => p.formation !== 'Goal Line').map(p => p.concept))];

export function staffPlan(lg: League, teamId: number, oppId: number): GamePlan {
  const [a, b] = gradeTeams(lg, [teamId, oppId]);
  return pickPlan(lg, teamId, oppId, a, b);
}

/** The plans both teams take into a game. Yours is the one you set, unless your staff handles it. */
export function plansFor(lg: League, g: Game): Record<number, GamePlan> {
  const [h, a] = gradeTeams(lg, [g.home, g.away]);
  const out: Record<number, GamePlan> = { [g.home]: pickPlan(lg, g.home, g.away, h, a), [g.away]: pickPlan(lg, g.away, g.home, a, h) };
  const mine = lg.gamePlan;
  if (mine && !mine.auto && out[lg.userTeamId]) out[lg.userTeamId] = cleanPlan(lg, mine.plan);
  return out;
}

/** Drop featured plays that are no longer in the playbook (a new scheme or a deleted play). */
export function cleanPlan(lg: League, plan: GamePlan): GamePlan {
  const have = new Set(planConcepts(lg, lg.userTeamId));
  return { ...PLAN_DEFAULT, ...plan, featured: plan.featured.filter(c => have.has(c)).slice(0, GAME_PLAN.featuredMax) };
}

/** Your plan for the next game: what you set, or your staff's pick. */
export function currentPlan(lg: League, oppId: number): GamePlan {
  return lg.gamePlan && !lg.gamePlan.auto ? cleanPlan(lg, lg.gamePlan.plan) : staffPlan(lg, lg.userTeamId, oppId);
}

/* ---------------- effects on a snap (used by the play-by-play engine) ---------------- */

const planOf = (live: LiveGame, team: number) => live.plans?.[team];

export const planPass = (live: LiveGame) => GAME_PLAN.attackPass[planOf(live, live.poss)?.attack ?? 'balanced'];
export const planRunoff = (live: LiveGame) => GAME_PLAN.tempoRunoff[planOf(live, live.poss)?.tempo ?? 'normal'];
export const planFourth = (live: LiveGame) => planOf(live, live.poss)?.fourth ?? 'normal';
export const planFeatures = (live: LiveGame, concept: string) => !!planOf(live, live.poss)?.featured.includes(concept);
/** How much more (or less) often the defense makes each call. */
export const planCalls = (live: LiveGame, defTeam: number): Record<string, number> => GAME_PLAN.focusCalls[planOf(live, defTeam)?.focus ?? 'balanced'];

export interface PlanEdge { run: number; comp: number; note?: string; against?: string }

/** The edge a snap gets from both plans: yards on a run, completion chance on a pass. */
export function planEdge(live: LiveGame, defTeam: number, concept: string, run: boolean): PlanEdge {
  if (!live.plans) return { run: 0, comp: 0 };
  let v = 0; // in "steps": + helps the offense
  let note: string | undefined, against: string | undefined;
  const focus = planOf(live, defTeam)?.focus ?? 'balanced';
  if (focus === 'run') v += run ? -1 : 1;
  if (focus === 'pass') v += run ? 1 : -1;
  if (focus === 'run' || focus === 'pass') {
    if ((focus === 'run') === run) against = `The defense prepared for the ${run ? 'run' : 'pass'} all week.`;
    else note = `The defense was looking for the ${run ? 'pass' : 'run'}.`;
  }
  if (planFeatures(live, concept)) {
    // practiced all week, but the defense catches on if you keep calling it
    const used = live.log.reduce((n, p) => n + (p.off === live.poss && p.call?.split('|')[1] === concept ? 1 : 0), 0);
    const fresh = Math.max(0, 1 - used / GAME_PLAN.featuredFresh);
    v += fresh * GAME_PLAN.featuredSteps;
    if (fresh > 0) note = 'A featured play this week, practiced over and over.';
  }
  return { run: v * GAME_PLAN.runStep, comp: v * GAME_PLAN.compStep, note, against };
}

/* ---------------- the scouting report ---------------- */

export interface ScoutReport {
  me: UnitGrades;
  opp: UnitGrades;
  /** how often they throw: overall, 1st down, 3rd and short, 3rd and long (0-1) */
  pass: { usual: number; first: number; short: number; long: number };
  /** games and yards per game this season */
  games: number; passYds: number; runYds: number; allowedPass: number; allowedRun: number;
  /** their favorite defensive calls, most used first, and how often they blitz */
  calls: { name: string; share: number }[];
  blitz: number;
  stars: Player[];
  tips: string[];
}

/** The coordinator's usual chance of a pass on a down (before score and clock). */
export function basePass(rate: number, down: number, dist: number): number {
  let p = rate;
  if (down === 1) p -= 0.03;
  if (down === 2 && dist >= 8) p += 0.12;
  if (down >= 3) p += dist >= 7 ? 0.3 : dist <= 2 ? -0.3 : 0.05;
  return p;
}
/** The defensive coordinator's usual mix of calls, before the situation. */
export const BASE_CALLS: Record<string, number> = { cover3: 3, cover2: 2, cover4: 1.4, cover1: 2, firezone: 1, cover0: 0.4, runstop: 1, prevent: 0 };

export function scoutReport(lg: League, oppId: number): ScoutReport {
  const [me, opp] = gradeTeams(lg, [lg.userTeamId, oppId]);
  const t = lg.teams[oppId - 1];
  const rate = PASS_RATE[t.offScheme] ?? 0.5;
  const played = gamesOf(lg, oppId).filter(g => g.played && g.home_box && g.away_box);
  const per = (f: (own: NonNullable<Game['home_box']>, their: NonNullable<Game['home_box']>) => number) =>
    played.length ? Math.round(played.reduce((s, g) => s + (g.home === oppId ? f(g.home_box!, g.away_box!) : f(g.away_box!, g.home_box!)), 0) / played.length) : 0;
  const style = DEF_STYLE[t.defScheme] ?? {};
  const mix = DEF_CALLS.filter(c => BASE_CALLS[c.id]).map(c => ({ c, w: BASE_CALLS[c.id] * (style[c.id] ?? 1) })).sort((a, b) => b.w - a.w);
  const sum = mix.reduce((s, x) => s + x.w, 0);
  const lim = (x: number) => Math.max(0.05, Math.min(0.95, x));
  const u = unitFor(lg, t);
  const top = (list: (Player | undefined)[], n: number) => list.filter((p): p is Player => !!p).sort((a, b) => b.ovr - a.ovr).slice(0, n);
  const tips: string[] = [];
  const gapP = me.z.passOff - opp.z.passDef, gapR = me.z.runOff - opp.z.runDef;
  if (Math.abs(gapP - gapR) > GAME_PLAN.staff.lean) tips.push(gapP > gapR ? 'Your passing game matches up better with their defense than your running game.' : 'Your running game matches up better with their defense than your passing game.');
  else tips.push('Your run and pass match up about the same, so a balanced attack keeps them guessing.');
  tips.push(rate >= 0.55 ? `They throw more than most teams (${Math.round(rate * 100)}% of plays).` : rate <= 0.42 ? `They run more than most teams (${Math.round((1 - rate) * 100)}% of plays).` : 'They mix run and pass, so preparing for only one is a gamble.');
  const blitz = mix.filter(x => x.c.rushers >= 5).reduce((s, x) => s + x.w, 0) / sum;
  if (blitz >= 0.17) tips.push('They blitz a lot. Screens and quick passes punish that.');
  return {
    me, opp,
    pass: { usual: rate, first: lim(basePass(rate, 1, 10)), short: lim(basePass(rate, 3, 2)), long: lim(basePass(rate, 3, 8)) },
    games: played.length, passYds: per(o => o.pyd), runYds: per(o => o.ryd), allowedPass: per((_, x) => x.pyd), allowedRun: per((_, x) => x.ryd),
    calls: mix.slice(0, 3).map(x => ({ name: x.c.name, share: x.w / sum })), blitz,
    stars: [...top([u.qb, ...u.rbs, ...u.targets], 2), ...top([...u.front, ...u.lbs, ...u.dbs], 2)].filter((p, i, a) => a.indexOf(p) === i),
    tips,
  };
}

/* ---------------- after the game ---------------- */

/** One line on how your plan worked, for the week report. */
export function planReview(g: Game, me: number): string | null {
  const plan = g.plan;
  if (!plan || !g.log) return null;
  const snaps = g.log.filter(p => p.call && p.defCall && p.kind !== 'kneel' && p.result !== 'penalty' && CONCEPTS[p.call.split('|')[1]]);
  const type = (p: (typeof snaps)[number]) => isRunType(CONCEPTS[p.call!.split('|')[1]].type);
  const parts: string[] = [];
  const feat = snaps.filter(p => p.off === me && plan.featured.includes(p.call!.split('|')[1]));
  if (feat.length) parts.push(`your featured plays gained ${(feat.reduce((s, p) => s + p.yards, 0) / feat.length).toFixed(1)} yards a snap (${feat.length} calls)`);
  const theirs = snaps.filter(p => p.off !== me);
  if (theirs.length && (plan.focus === 'run' || plan.focus === 'pass')) {
    const share = theirs.filter(p => type(p) === (plan.focus === 'run')).length / theirs.length;
    parts.push(`you prepared for the ${plan.focus} and they ${plan.focus === 'run' ? 'ran' : 'threw'} on ${Math.round(share * 100)}% of plays`);
  }
  return parts.length ? `Game plan: ${parts.join('; ')}.` : null;
}
