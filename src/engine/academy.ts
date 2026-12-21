/**
 * The player academy: a prep program where young players develop for up to two seasons
 * before joining the college roster. Academy players don't count against the 85-man limit,
 * don't play and don't use a year of eligibility.
 */
import { ACADEMY, DIVISIONS, POSITIONS, PRESTIGE_RATING_EFFECT, RECRUIT } from '../data/balance';
import { addXp, trainingCamp } from './develop';
import { genPlayer } from './player';
import { spend } from './program';
import { clamp, type Rng } from './rng';
import { depthChart, fmtMoney } from './team';
import type { Academy, League, Player } from './types';

export const emptyAcademy = (teamId: number): Academy => ({ teamId, level: 1, players: [], auto: true, log: [] });

/** The user's academy. If the coach changed jobs, the old academy's players join the old team and a new academy starts. */
export function academyOf(lg: League): Academy {
  let a = lg.academy;
  if (!a) a = lg.academy = emptyAcademy(lg.userTeamId);
  if (a.teamId !== lg.userTeamId) {
    const old = lg.teams[a.teamId - 1];
    for (const id of a.players) {
      const p = lg.players[id];
      if (!p) continue;
      delete p.academy;
      if (old && old.roster.length < RECRUIT.rosterMax) { p.teamId = old.id; old.roster.push(id); } else delete lg.players[id];
    }
    a = lg.academy = emptyAcademy(lg.userTeamId);
  }
  a.players = a.players.filter(id => lg.players[id]);
  return a;
}

export const academySlots = (a: Academy) => ACADEMY.slotsBase + ACADEMY.slotsPerLevel * a.level;
export const upgradeCost = (lg: League, a: Academy) => Math.round(lg.teams[lg.userTeamId - 1].budget * ACADEMY.upgradeShare * (a.level + 1));
export const academyPlayers = (lg: League) => academyOf(lg).players.map(id => lg.players[id]).filter(Boolean);

/** Moves are only allowed between seasons (offseason and preseason). */
export const academyOpen = (lg: League) => lg.phase === 'offseason' || lg.phase === 'preseason';

function log(a: Academy, text: string) {
  a.log.push(text);
  if (a.log.length > 40) a.log.splice(0, a.log.length - 40);
}

const nm = (p: Player) => `${p.pos} ${p.first} ${p.last}`;

/** Freshmen on the roster who could be sent to the academy. */
export function academyCandidates(lg: League): Player[] {
  const t = lg.teams[lg.userTeamId - 1];
  return t.roster.map(id => lg.players[id]).filter(p => p && p.year === 'FR' && !p.redshirt && !p.career.length);
}

export function sendToAcademy(lg: League, pid: number): string {
  const a = academyOf(lg);
  const p = lg.players[pid];
  const t = lg.teams[lg.userTeamId - 1];
  if (!p || !t.roster.includes(pid)) return 'He is not on your roster.';
  if (!academyOpen(lg)) return 'Players can only move between seasons.';
  if (p.year !== 'FR' || p.redshirt || p.career.length) return 'Only first-year players who haven\'t played can go to the academy.';
  if (a.players.length >= academySlots(a)) return 'The academy is full. Upgrade it or promote someone first.';
  t.roster = t.roster.filter(id => id !== pid);
  if (t.depth) for (const k of Object.keys(t.depth) as (keyof typeof t.depth)[]) t.depth[k] = t.depth[k]!.filter(id => id !== pid);
  p.academy = 0;
  a.players.push(pid);
  log(a, `${lg.season}: ${nm(p)} joined the academy.`);
  return `${p.first} ${p.last} joined the academy.`;
}

export function promote(lg: League, pid: number, force = false): string {
  const a = academyOf(lg);
  const p = lg.players[pid];
  const t = lg.teams[lg.userTeamId - 1];
  if (!p || !a.players.includes(pid)) return 'He is not in the academy.';
  if (!force && !academyOpen(lg)) return 'Players can only move between seasons.';
  if (t.roster.length >= RECRUIT.rosterMax) return `Your roster is full (${RECRUIT.rosterMax}). Make room first.`;
  a.players = a.players.filter(id => id !== pid);
  delete p.academy;
  p.year = 'FR'; p.redshirt = false; p.teamId = t.id;
  if (!p.num || t.roster.some(id => lg.players[id]?.num === p.num)) {
    const taken = new Set(t.roster.map(id => lg.players[id]?.num));
    p.num = Array.from({ length: 99 }, (_, i) => i + 1).find(n => !taken.has(n)) ?? 0;
  }
  t.roster.push(pid);
  log(a, `${lg.season}: ${nm(p)} was promoted to the team (${p.ovr} OVR).`);
  return `${p.first} ${p.last} joined the team.`;
}

export function upgradeAcademy(lg: League): string {
  const a = academyOf(lg);
  if (a.level >= ACADEMY.maxLevel) return 'The academy is already top of the line.';
  const cost = upgradeCost(lg, a);
  if (lg.finance.cash < cost) return `That costs ${fmtMoney(cost)}. You have ${fmtMoney(lg.finance.cash)}.`;
  spend(lg, 'Player academy', cost);
  a.level++;
  log(a, `${lg.season}: academy upgraded to level ${a.level}.`);
  return `Academy upgraded to level ${a.level} for ${fmtMoney(cost)}. It now has ${academySlots(a)} spots.`;
}

/* ---------------- the engine hooks ---------------- */

/** Weekly practice for academy players (called from practiceWeek). */
export function academyPractice(lg: League, baseXp: number) {
  const a = academyOf(lg);
  const mult = ACADEMY.xpMult + ACADEMY.xpPerLevel * a.level;
  for (const p of academyPlayers(lg)) addXp(p, baseXp * mult, true);
}

/** Training camp for academy players. Returns their gains for the report. */
export function academyCamp(lg: League, rng: Rng, weightRoom: number, staffMult: number): string[] {
  const a = academyOf(lg);
  const mult = staffMult * (ACADEMY.campMult + ACADEMY.campPerLevel * a.level);
  return academyPlayers(lg).map(p => {
    const g = trainingCamp(rng, p, weightRoom, mult);
    return `${nm(p)}: +${g} (now ${p.ovr})`;
  });
}

/** End of season: everyone gets a year older; the academy finds new home-grown prospects; upkeep is paid. */
export function academySeasonEnd(lg: League, rng: Rng): string[] {
  const a = academyOf(lg);
  const t = lg.teams[lg.userTeamId - 1];
  const lines: string[] = [];
  for (const p of academyPlayers(lg)) p.academy = (p.academy ?? 0) + 1;
  spend(lg, 'Player academy', t.budget * ACADEMY.upkeepShare * a.level);
  const finds = Math.ceil(a.level / ACADEMY.findsPerLevel);
  const d = DIVISIONS[t.divisionId - 1];
  for (let i = 0; i < finds && a.players.length < academySlots(a); i++) {
    const mean = d.ratingMean + (t.prestige - 50) * PRESTIGE_RATING_EFFECT - 14;
    const p = genPlayer(rng, { id: lg.nextIds.player++, teamId: t.id, pos: rng.pick(POSITIONS.filter(x => x !== 'K' && x !== 'P' && x !== 'FB')), mean, year: 'FR' });
    p.level = 1; p.stars = Math.min(p.stars, 3);
    p.potential = clamp(Math.max(p.potential, p.ovr + 15 + rng.int(0, 12)), 1, 99);
    p.academy = 0; p.num = 0;
    lg.players[p.id] = p;
    a.players.push(p.id);
    lines.push(`Your academy found ${nm(p)} from ${p.hometown}, ${p.state} (${p.ovr} OVR, high potential).`);
    log(a, `${lg.season}: found ${nm(p)} (${p.ovr} OVR).`);
  }
  return lines;
}

/** Auto helper, run at training camp: promote players who are ready (or out of time), fill spots with raw freshmen. */
export function academyAuto(lg: League): string[] {
  const a = academyOf(lg);
  const t = lg.teams[lg.userTeamId - 1];
  const lines: string[] = [];
  const depth = depthChart(lg, t);
  // time's up: join the team or leave
  for (const p of academyPlayers(lg)) {
    const starter = depth.get(p.pos)?.[0]?.ovr ?? 0;
    const ready = a.auto && p.ovr >= starter - ACADEMY.promoteGap;
    if ((p.academy ?? 0) >= ACADEMY.maxYears || ready) {
      const msg = promote(lg, p.id, true);
      if (msg.endsWith('joined the team.')) lines.push(`${nm(p)} moved up from the academy (${p.ovr} OVR).`);
      else if ((p.academy ?? 0) >= ACADEMY.maxYears) {
        a.players = a.players.filter(id => id !== p.id);
        delete lg.players[p.id];
        lines.push(`${nm(p)} left the academy: no room on the roster after ${ACADEMY.maxYears} years.`);
        log(a, `${lg.season}: ${nm(p)} left (no roster room).`);
      }
    }
  }
  if (a.auto) {
    // the rawest freshmen with real upside go to the academy for a year
    const cands = academyCandidates(lg)
      .filter(p => p.potential - p.ovr >= 15 && p.ovr < (depth.get(p.pos)?.[1]?.ovr ?? 99))
      .sort((x, y) => (y.potential - y.ovr) - (x.potential - x.ovr));
    for (const p of cands) {
      if (a.players.length >= academySlots(a)) break;
      sendToAcademy(lg, p.id);
      lines.push(`${nm(p)} went to the academy to develop (${p.ovr} OVR, room to grow).`);
    }
  }
  return lines;
}

/** Signing Day: rather than cutting raw freshmen to get down to the roster limit, the auto helper sends them to the academy. */
export function academyOverflow(lg: League): string[] {
  const a = academyOf(lg);
  const t = lg.teams[lg.userTeamId - 1];
  if (!a.auto) return [];
  const lines: string[] = [];
  const cands = academyCandidates(lg).sort((x, y) => (y.potential - y.ovr) - (x.potential - x.ovr));
  for (const p of cands) {
    if (t.roster.length <= RECRUIT.rosterMax || a.players.length >= academySlots(a)) break;
    sendToAcademy(lg, p.id);
    lines.push(`${nm(p)} went to the academy instead of being cut.`);
  }
  return lines;
}
