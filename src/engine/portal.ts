// The transfer portal and NIL money. Players decide to transfer at the end of
// the season (you can talk them out of it first), the portal opens with the
// Departures step, and every school signs portal players when it closes.
// NIL: a yearly budget from your collective for recruits, transfers and
// keeping your own stars. Spending past it hurts team chemistry.

import { DIVISIONS, NIL, PORTAL, RECRUIT, ROSTER_TEMPLATE } from '../data/balance';
import { clamp, type Rng } from './rng';
import { SI } from './sim';
import { staffIn } from './staff';
import { depthChart, fmtMoney, rosterOf, STARTERS } from './team';
import type { League, Player, PortalEntry, Prospect, Team } from './types';
import { fitOf, refundNil, regionOf, spendNil } from './recruiting';
export { refundNil, spendNil };

const userTeam = (lg: League) => lg.teams[lg.userTeamId - 1];

/* ---------------- NIL ---------------- */

export function nilOn(lg: League) { return lg.settings.nil !== false; }

/** The yearly NIL budget for your school. */
export function nilBudget(lg: League, t = userTeam(lg)): number {
  const dir = staffIn(lg, t.id, 'NIL')[0];
  const staff = 1 + (dir ? (dir.r.rec - 50) / 250 : 0) + (dir?.perks.collective ?? 0) * 0.05;
  return Math.round(t.budget * NIL.budgetShare * (0.5 + t.prestige / 100 + t.fanBase / 200) * staff / 5000) * 5000;
}

export function resetNil(lg: League) { lg.nil = { budget: nilBudget(lg), spent: 0 }; }

/** Can you spend this much NIL money? ('' = yes) */
export function nilBlocked(lg: League, amount: number): string {
  if (!nilOn(lg)) return 'NIL is turned off in Settings.';
  if (lg.nil.spent + amount > lg.nil.budget * NIL.overLimit) return 'That would blow way past your NIL budget.';
  return '';
}

/** Team chemistry penalty (rating points in games) from NIL overspending. */
export function nilChemistry(lg: League): number {
  if (!nilOn(lg) || !lg.nil?.budget) return 0;
  return Math.max(0, (lg.nil.spent / lg.nil.budget - 1) * 10 * NIL.chemistryPer10);
}

/** NIL price for a recruit or player by star level. */
const hcPerk = (lg: League, id: string) => lg.coaches.find(c => c.id === lg.userCoachId)?.perks?.[id] ?? 0;
export const nilPrice = (lg: League, stars: number) => Math.round(userTeam(lg).budget * NIL.recruitCost[clamp(stars, 1, 5)] * (1 - hcPerk(lg, 'negotiator') * 0.06) / 1000) * 1000;

/** A player's star level relative to his division (for NIL prices). */
export function starsOf(lg: League, p: Player, teamId = p.teamId): number {
  const d = DIVISIONS[(lg.teams[teamId - 1]?.divisionId ?? 1) - 1];
  return clamp(Math.round(2 + (p.ovr - d.ratingMean) / 7), 1, 5);
}

/** Offer a recruit an NIL deal. */
export function nilRecruit(lg: League, pid: number): string {
  const pr = lg.recruiting.prospects[pid];
  if (!pr || pr.signed) return 'He has signed.';
  if (pr.nil) return 'You already made him an NIL offer.';
  const cost = nilPrice(lg, pr.p.stars);
  const why = nilBlocked(lg, cost);
  if (why) return why;
  spendNil(lg, cost);
  pr.nil = cost;
  const gain = NIL.recruitGain * fitOf(lg, userTeam(lg), pr);
  pr.interest[lg.userTeamId] = Math.min(100, (pr.interest[lg.userTeamId] ?? 0) + gain);
  if (!lg.recruiting.board.includes(pid)) lg.recruiting.board.push(pid);
  return `NIL deal (${fmtMoney(cost)}) offered to ${pr.p.first} ${pr.p.last}: interest +${gain.toFixed(0)}.`;
}
export const nilRecruitBlocked = (lg: League, pr: Prospect) => (pr.signed ? 'He has signed.' : pr.nil ? 'Already offered.' : nilBlocked(lg, nilPrice(lg, pr.p.stars)));

/* ---------------- who wants to transfer ---------------- */

/** Chance a player enters the portal this offseason (0-0.6). */
export function portalRisk(lg: League, p: Player, depthRank?: number): number {
  const t = lg.teams[p.teamId - 1];
  if (!t) return 0;
  const met = lg.portal.met[p.id];
  if (met === 'stayed' || met === 'nil') return 0;
  const gp = lg.seasonStats[p.id]?.[SI.gp] ?? 0;
  const d = DIVISIONS[t.divisionId - 1];
  const rank = depthRank ?? (depthChart(lg, t).get(p.pos) ?? []).indexOf(p);
  const starter = rank >= 0 && rank < (STARTERS[p.pos] ?? 1);
  let risk = PORTAL.base;
  if (!starter && p.ovr >= d.ratingMean + 6) risk += PORTAL.benchWant * (gp <= 6 ? 1 : 0.5);
  if (t.newCoach === lg.season) risk += PORTAL.coachChange;
  if (p.personality === 'Diva' || p.personality === 'Hothead') risk += PORTAL.divaHothead;
  if (p.personality === 'Team player' || p.personality === 'Leader') risk -= 0.015;
  risk += (70 - p.morale) / 400;
  if (met === 'leaving') risk *= 1.3;
  if (t.id === lg.userTeamId) risk *= 1 - hcPerk(lg, 'culture') * 0.08;
  return clamp(risk, 0, 0.6);
}

/** Your players most likely to transfer (shown late in the season and in the offseason). */
export function atRisk(lg: League): { p: Player; risk: number }[] {
  const t = userTeam(lg);
  const depth = depthChart(lg, t);
  // before departures, seniors are about to graduate anyway
  const seniorsLeaving = !(lg.phase === 'offseason' && lg.offStep >= 2);
  return rosterOf(lg, t).filter(p => !(seniorsLeaving && p.year === 'SR')).map(p => ({ p, risk: portalRisk(lg, p, (depth.get(p.pos) ?? []).indexOf(p)) }))
    .filter(x => x.risk >= 0.08).sort((a, b) => b.risk - a.risk);
}

/** Sit down with a player and ask him to stay. */
export function retentionMeeting(lg: League, pid: number): string {
  const p = lg.players[pid];
  if (!p || p.teamId !== lg.userTeamId) return '';
  if (lg.portal.met[pid]) return 'You already met with him.';
  const coach = lg.coaches.find(c => c.id === lg.userCoachId)!;
  const chance = PORTAL.retainBase + coach.prestige / 300 + (coach.perks?.motivator ?? 0) * 0.05 + (coach.perks?.culture ?? 0) * 0.04 + (p.personality === 'Team player' || p.personality === 'Leader' ? 0.1 : 0) - (p.personality === 'Diva' ? 0.1 : 0);
  const ok = seeded(lg, pid) < chance;
  lg.portal.met[pid] = ok ? 'stayed' : 'leaving';
  if (ok) p.morale = Math.min(99, p.morale + 5);
  return ok ? `${p.first} ${p.last} is staying!` : `${p.first} ${p.last} is still thinking about leaving. An NIL deal might keep him.`;
}

export const retainNilCost = (lg: League, p: Player) => nilPrice(lg, starsOf(lg, p));

/** Keep a player with NIL money. */
export function retentionNil(lg: League, pid: number): string {
  const p = lg.players[pid];
  if (!p || p.teamId !== lg.userTeamId) return '';
  if (lg.portal.met[pid] === 'nil' || lg.portal.met[pid] === 'stayed') return 'He is already staying.';
  const cost = retainNilCost(lg, p);
  const why = nilBlocked(lg, cost);
  if (why) return why;
  spendNil(lg, cost);
  lg.portal.met[pid] = 'nil';
  p.morale = Math.min(99, p.morale + 8);
  return `${p.first} ${p.last} signed an NIL deal (${fmtMoney(cost)}) and is staying.`;
}

/** A stable 0-1 number for this player this season (so a meeting can't be re-rolled by reloading). */
function seeded(lg: League, pid: number) {
  let x = (lg.seed ^ Math.imul(pid, 2654435761) ^ Math.imul(lg.season, 40503)) >>> 0;
  x ^= x >>> 15; x = Math.imul(x, 2246822507) >>> 0; x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/* ---------------- the window ---------------- */

/** Open the portal (offseason, after departures): players across the country enter. */
export function openPortal(lg: League, rng: Rng): { mine: string[]; total: number } {
  lg.portal.entries = [];
  lg.portal.log = [];
  const mine: string[] = [];
  if (lg.settings.portal === false) return { mine, total: 0 };
  for (const t of lg.teams) {
    const depth = depthChart(lg, t);
    let n = 0;
    for (const id of [...t.roster]) {
      const p = lg.players[id];
      if (!p || n >= 8) continue;
      if (!rng.chance(portalRisk(lg, p, (depth.get(p.pos) ?? []).indexOf(p)))) continue;
      n++;
      t.roster = t.roster.filter(x => x !== id);
      if (t.depth?.[p.pos]) t.depth[p.pos] = t.depth[p.pos]!.filter(x => x !== id);
      lg.portal.entries.push({ pid: id, from: t.id });
      if (t.id === lg.userTeamId) mine.push(`${p.pos} ${p.first} ${p.last} (${p.year}, ${p.ovr} OVR)`);
    }
  }
  lg.portal.entries.sort((a, b) => lg.players[b.pid].ovr - lg.players[a.pid].ovr);
  return { mine, total: lg.portal.entries.length };
}

export const portalOpen = (lg: League) => lg.phase === 'offseason' && lg.offStep === 2 && lg.portal.entries.length > 0;

/** How many more players you could take without going over the roster limit. */
export function rosterRoom(lg: League) {
  const t = userTeam(lg);
  const commits = Object.values(lg.recruiting.prospects).filter(pr => pr.committed === t.id).length;
  const offers = lg.portal.entries.filter(e => e.offered).length;
  return RECRUIT.rosterMax - t.roster.length - commits - offers;
}

function wantAt(_lg: League, t: Team, pos: string) {
  return Math.max(1, Math.round((ROSTER_TEMPLATE as Record<string, number>)[pos] * DIVISIONS[t.divisionId - 1].rosterScale));
}

/** Per team and position: how many players and the best rating (built once when the portal closes; it's the slow part). */
type PosIndex = Map<string, { n: number; best: number; ovrs: number[] }>;
function posIndex(lg: League): PosIndex {
  const m: PosIndex = new Map();
  for (const t of lg.teams) for (const id of t.roster) {
    const x = lg.players[id];
    if (!x) continue;
    const k = `${t.id}:${x.pos}`, v = m.get(k);
    if (v) { v.n++; v.best = Math.max(v.best, x.ovr); v.ovrs.push(x.ovr); } else m.set(k, { n: 1, best: x.ovr, ovrs: [x.ovr] });
  }
  return m;
}
function posInfo(lg: League, t: Team, pos: string, idx?: PosIndex) {
  if (idx) return idx.get(`${t.id}:${pos}`) ?? { n: 0, best: 0 };
  const at = t.roster.map(id => lg.players[id]).filter(x => x && x.pos === pos);
  return { n: at.length, best: Math.max(0, ...at.map(x => x.ovr)) };
}

/** How much a school appeals to a portal player (no luck involved). */
export function portalAppeal(lg: League, t: Team, p: Player, e: PortalEntry, idx?: PosIndex): number {
  const at = idx?.get(`${t.id}:${p.pos}`);
  const better = idx ? (at ? at.ovrs.filter(o => o >= p.ovr).length : 0) : t.roster.filter(id => { const x = lg.players[id]; return x && x.pos === p.pos && x.ovr >= p.ovr; }).length;
  const play = clamp(1 - better / ((STARTERS[p.pos] ?? 1) + 1), 0, 1);
  const hc = lg.coaches.find(c => c.teamId === t.id && c.role === 'HC');
  const home = t.state === p.state ? 8 : regionOf(t.state) === regionOf(p.state) ? 4 : 0;
  const pro = t.id === lg.userTeamId ? hcPerk(lg, 'portalPro') * 3 : 0;
  const nil = t.id === lg.userTeamId ? (e.nil ? 10 + e.nil / Math.max(1, nilPrice(lg, starsOf(lg, p, e.from))) * 6 : 0) : t.prestige / 12;
  return t.prestige * 0.5 + play * 30 + home + (hc?.prestige ?? 40) * 0.1 + nil + pro;
}

/** The best computer school after him and how much he likes it. */
function bestCpu(lg: League, e: PortalEntry, p: Player, rng?: Rng, idx?: PosIndex): { team: Team | null; v: number } {
  const from = lg.teams[e.from - 1];
  let best: Team | null = null, bv = -1;
  for (const t of lg.teams) {
    if (t.id === lg.userTeamId || t.id === e.from) continue;
    const d = DIVISIONS[t.divisionId - 1];
    if (p.ovr < d.ratingMean - 4) continue;
    // big programs only chase transfers who would start for them (the same bar your helper uses)
    if (t.roster.length >= RECRUIT.rosterMax) continue;
    const at = posInfo(lg, t, p.pos, idx);
    if (t.prestige > from.prestige + 20 && p.ovr <= at.best) continue;
    if (at.n >= wantAt(lg, t, p.pos) + 1) continue;
    const v = portalAppeal(lg, t, p, e, idx) + (rng ? rng.normal(0, 6) : 0);
    if (v > bv) { bv = v; best = t; }
  }
  return { team: best, v: bv };
}

/** Is he leaning toward you? */
export function portalLeaning(lg: League, e: PortalEntry): { mine: number; best: number; team: Team | null } {
  const p = lg.players[e.pid];
  const cpu = bestCpu(lg, e, p);
  return { mine: portalAppeal(lg, userTeam(lg), p, e) + (e.offered ? 6 : 0), best: cpu.v, team: cpu.team };
}

export function portalAction(lg: League, pid: number, a: 'scout' | 'offer' | 'nil' | 'withdraw'): string {
  const e = lg.portal.entries.find(x => x.pid === pid);
  const p = lg.players[pid];
  if (!e || !p) return '';
  if (!portalOpen(lg)) return 'The portal is closed.';
  if (e.from === lg.userTeamId) return 'He just left your program.';
  const r = lg.recruiting;
  if (a === 'scout') {
    if (e.scouted) return 'Already scouted.';
    if (r.hours < RECRUIT.scoutHours) return 'No scouting hours left.';
    r.hours -= RECRUIT.scoutHours; e.scouted = true;
    return `Scouted ${p.first} ${p.last}: ${p.ovr} OVR.`;
  }
  if (a === 'offer') {
    if (e.offered) return 'Already offered.';
    if (lg.portal.entries.filter(x => x.offered).length >= PORTAL.maxOffers) return `You can have ${PORTAL.maxOffers} portal offers out at once.`;
    if (rosterRoom(lg) <= 0) return 'No roster room left.';
    e.offered = true;
    return `Offered ${p.first} ${p.last} a spot.`;
  }
  if (a === 'withdraw') {
    e.offered = false;
    if (e.nil) { refundNil(lg, e.nil); e.nil = 0; return 'Offer withdrawn. The NIL money is back in your budget.'; }
    return 'Offer withdrawn.';
  }
  if (e.nil) return 'You already made him an NIL offer.';
  if (!e.offered) return 'Offer him a spot first.';
  const cost = nilPrice(lg, starsOf(lg, p, e.from));
  const why = nilBlocked(lg, cost);
  if (why) return why;
  spendNil(lg, cost);
  e.nil = cost;
  return `NIL deal (${fmtMoney(cost)}) offered to ${p.first} ${p.last}.`;
}

/** Auto helper: NIL deals for the best warm recruits on the board, staying inside the budget. */
export function autoNilRecruits(lg: League): string[] {
  const out: string[] = [];
  if (!nilOn(lg) || !lg.nil) return out;
  const me = lg.userTeamId, r = lg.recruiting;
  const cap = lg.nil.budget * NIL.autoRecruitShare;
  const targets = r.board.map(id => r.prospects[id])
    .filter(pr => pr && !pr.signed && !pr.nil && pr.committed !== me && pr.p.stars >= NIL.autoMinStars && (pr.interest[me] ?? 0) >= NIL.autoInterest)
    // the deal matters most when he's close to deciding and you're near the top of his list
    .sort((a, b) => b.p.stars - a.p.stars || (b.interest[me] ?? 0) - (a.interest[me] ?? 0));
  for (const pr of targets) {
    if (out.length >= NIL.autoPerWeek) break;
    if (lg.nil.spent + nilPrice(lg, pr.p.stars) > cap) continue;
    out.push(nilRecruit(lg, pr.p.id));
  }
  return out;
}

/** Auto helper: NIL deals for the best transfers you offered, with what's left of the budget (never over it). */
function autoNilPortal(lg: League) {
  if (!nilOn(lg) || !lg.nil) return;
  const offered = lg.portal.entries.filter(e => e.offered && !e.nil).sort((a, b) => lg.players[b.pid].ovr - lg.players[a.pid].ovr);
  for (const e of offered) {
    const cost = nilPrice(lg, starsOf(lg, lg.players[e.pid], e.from));
    if (lg.nil.spent + cost > lg.nil.budget) continue;
    portalAction(lg, e.pid, 'nil');
  }
}

/** Auto helper: offer the best transfers at positions you need. */
export function autoPortal(lg: League) {
  const t = userTeam(lg);
  const offered = () => lg.portal.entries.filter(x => x.offered).length;
  for (const e of lg.portal.entries) {
    if (offered() >= 4 || rosterRoom(lg) <= 0) break;
    const p = lg.players[e.pid];
    if (e.from === t.id || e.offered) continue;
    const have = rosterOf(lg, t).filter(x => x.pos === p.pos);
    const best = Math.max(0, ...have.map(x => x.ovr));
    if (have.length < wantAt(lg, t, p.pos) || p.ovr > best) { e.offered = true; e.scouted = true; }
  }
  autoNilPortal(lg);
}

/** Close the portal: every player signs somewhere (or leaves football). */
export function closePortal(lg: League, rng: Rng): { mine: string[]; lost: string[]; signed: number } {
  const me = lg.userTeamId, t = userTeam(lg);
  if (lg.recruiting.auto) autoPortal(lg);
  const mine: string[] = [], lost: string[] = [];
  const taken = new Map<number, number>();
  let signed = 0;
  const idx = posIndex(lg);
  for (const e of lg.portal.entries) {
    const p = lg.players[e.pid];
    if (!p) continue;
    const cpu = bestCpu(lg, e, p, rng, idx);
    const cpuOk = cpu.team && (taken.get(cpu.team.id) ?? 0) < PORTAL.cpuPerTeam;
    const myV = e.offered && t.roster.length < RECRUIT.rosterMax ? portalAppeal(lg, t, p, e) + 6 + rng.normal(0, 6) : -1;
    const dest = myV > 0 && (!cpuOk || myV >= cpu.v) ? t : cpuOk ? cpu.team! : null;
    if (e.nil && dest?.id !== me) { refundNil(lg, e.nil); e.nil = 0; } // he went elsewhere: the money was never paid
    if (!dest) {
      // nobody had room: he leaves football
      if (e.from === me) lost.push(`${p.pos} ${p.first} ${p.last} found no new school.`);
      delete lg.players[e.pid];
      continue;
    }
    e.to = dest.id;
    taken.set(dest.id, (taken.get(dest.id) ?? 0) + 1);
    dest.roster.push(p.id);
    const k = `${dest.id}:${p.pos}`, v = idx.get(k);
    if (v) { v.n++; v.best = Math.max(v.best, p.ovr); v.ovrs.push(p.ovr); } else idx.set(k, { n: 1, best: p.ovr, ovrs: [p.ovr] });
    p.transfer = { from: e.from, season: lg.season };
    p.teamId = dest.id;
    p.num = 0;
    signed++;
    const text = `${p.pos} ${p.first} ${p.last} (${p.ovr} OVR) from ${lg.teams[e.from - 1].school}`;
    if (dest.id === me) mine.push(text);
    if (e.from === me) lost.push(`${p.pos} ${p.first} ${p.last} transferred to ${dest.school}.`);
    else if (e.offered) lost.push(`${p.pos} ${p.first} ${p.last} chose ${dest.school} over you.`);
  }
  lg.portal.log = [...mine.map(x => `Signed: ${x}`), ...lost];
  lg.portal.entries = [];
  return { mine, lost, signed };
}
