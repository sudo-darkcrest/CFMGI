// The professional league: 40 fictional teams in two conferences of four 5-team divisions. Its season runs
// alongside college weeks 1-14, then the division winners meet in playoffs. College players reach it through
// the draft (which boosts team strength); coaches, including yours, can move up. Schools can't.

import { DRAFT, PRO, PRO_CONFERENCES, PRO_DIVISIONS, PRO_TEAMS } from '../data/balance';
import { FIRST_NAMES, LAST_NAMES, PLACES } from '../data/names';
import { makeRng, type Rng } from './rng';
import { successorCandidates } from './retirement';
import { planEdge, startProCareer, userGamePlayed } from './proCareer';
import { hcSalary } from './program';
import type { Coach, League, ProGame, TeamRecord } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const proDivOf = (i: number) => PRO_DIVISIONS.findIndex(d => d.teams.includes(i));
export const proConfOf = (i: number) => PRO_DIVISIONS[proDivOf(i)].conf;
export const proCoach = (lg: League, i: number) => lg.coaches.find(c => c.pro === i);
export const proPct = (t: { w: number; l: number }) => (t.w + t.l ? t.w / (t.w + t.l) : 0);

export function newProCoach(lg: League, rng: Rng, team: number): Coach {
  return { id: lg.nextIds.coach++, teamId: null, pro: team, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(40, 60), hometown: rng.pick(PLACES),
    role: 'HC', level: rng.int(6, 12), xp: 0, prestige: 70, isUser: false, proRecord: { w: 0, l: 0, titles: 0 } };
}

/** Five teams in a division: two rounds of a round robin (each team sits one week per round and plays
 *  a team from another division in the same conference that week), then four weeks across the conference. */
export function proSchedule(rng: Rng): ProGame[] {
  const games: ProGame[] = [];
  for (let round = 0; round < 2; round++) {
    for (let w = 0; w < 5; w++) {
      const week = round * 5 + w + 1;
      const idle: number[][] = [[], []];
      for (const d of PRO_DIVISIONS) {
        // circle method with a dummy sixth team: whoever draws the dummy is idle this week
        const ring = [...d.teams, -1];
        const rot = [ring[0], ...ring.slice(1).map((_, k) => ring[1 + ((k + w) % 5)])];
        for (let k = 0; k < 3; k++) {
          const a = rot[k], b = rot[5 - k];
          if (a < 0 || b < 0) { idle[d.conf].push(a < 0 ? b : a); continue; }
          games.push(round === 0 ? { week, h: a, a: b } : { week, h: b, a: a });
        }
      }
      for (const list of idle) for (let k = 0; k + 1 < list.length; k += 2) games.push({ week, h: list[k], a: list[k + 1] });
    }
  }
  // four more weeks: random pairs across each conference (not from the same division)
  for (let week = 11; week <= PRO.weeks; week++) {
    for (const conf of [0, 1]) {
      const pool = PRO_DIVISIONS.filter(d => d.conf === conf).flatMap(d => d.teams);
      for (let i = pool.length - 1; i > 0; i--) { const j = rng.int(0, i); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      const left = [...pool];
      while (left.length) {
        const a = left.shift()!;
        let j = left.findIndex(b => proDivOf(b) !== proDivOf(a));
        if (j < 0) j = 0;
        const b = left.splice(j, 1)[0];
        games.push(rng.chance(0.5) ? { week, h: a, a: b } : { week, h: b, a: a });
      }
    }
  }
  return games;
}

/** Make the league (new careers and older saves). */
export function initPro(lg: League, rng = makeRng((lg.seed ^ 0x9e3779b9) >>> 0)) {
  lg.pro = {
    season: lg.season, games: [], playoffs: [], champions: [],
    teams: PRO_TEAMS.map(() => ({ rating: Math.round(clamp(rng.normal(PRO.ratingMean, PRO.ratingSd), PRO.ratingRange[0], PRO.ratingRange[1]) * 10) / 10, w: 0, l: 0, pf: 0, pa: 0, allW: 0, allL: 0, titles: 0 })),
  };
  for (let i = 0; i < PRO_TEAMS.length; i++) if (!proCoach(lg, i)) lg.coaches.push(newProCoach(lg, rng, i));
  lg.pro.games = proSchedule(rng);
  // joined mid-season (an older save): catch up on the weeks already played
  if (lg.phase === 'regular') for (let w = 1; w < Math.min(lg.week, PRO.weeks + 1); w++) proWeek(lg, rng, w);
  else if (lg.phase !== 'preseason') { for (let w = 1; w <= PRO.weeks; w++) proWeek(lg, rng, w); }
}

function playGame(lg: League, rng: Rng, g: ProGame, key?: string) {
  const P = lg.pro!;
  // your game was played on the live game screen: use that score
  const f = lg.proCareer?.forced;
  if (f && key && f.key === key && f.h === g.h && f.a === g.a) {
    g.hs = f.hs; g.as = f.as;
    const win = f.hs > f.as ? g.h : g.a, lose = f.hs > f.as ? g.a : g.h;
    return { win, lose, ws: Math.max(f.hs, f.as), ls: Math.min(f.hs, f.as) };
  }
  const H = P.teams[g.h], A = P.teams[g.a];
  const coachEdge = (i: number) => ((proCoach(lg, i)?.level ?? 8) - 8) * PRO.coachPerLevel;
  const margin = (H.rating + coachEdge(g.h) + planEdge(lg, g.h, g.a)) - (A.rating + coachEdge(g.a) + planEdge(lg, g.a, g.h)) + PRO.homeEdge + rng.normal(0, PRO.gameSd);
  const total = Math.max(10, rng.normal(PRO.avgTotal, 9));
  let hs = Math.max(0, Math.round((total + margin) / 2)), as = Math.max(0, Math.round((total - margin) / 2));
  if (hs === as) { if (margin >= 0) hs += 3; else as += 3; } // overtime field goal
  g.hs = hs; g.as = as;
  const win = hs > as ? g.h : g.a, lose = hs > as ? g.a : g.h;
  return { win, lose, ws: Math.max(hs, as), ls: Math.min(hs, as) };
}

function record(lg: League, win: number, lose: number, ws: number, ls: number, counts = true) {
  const P = lg.pro!;
  const W = P.teams[win], L = P.teams[lose];
  if (counts) { W.w++; L.l++; W.pf += ws; W.pa += ls; L.pf += ls; L.pa += ws; }
  W.allW++; L.allL++;
  const cw = proCoach(lg, win), cl = proCoach(lg, lose);
  if (cw) { cw.proRecord ??= { w: 0, l: 0, titles: 0 }; cw.proRecord.w++; }
  if (cl) { cl.proRecord ??= { w: 0, l: 0, titles: 0 }; cl.proRecord.l++; }
}

/** Play one pro week (college weeks 1-14). After the last week, the playoffs. Returns headlines. */
export function proWeek(lg: League, rng: Rng, week: number): string[] {
  const P = lg.pro;
  if (!P || week > PRO.weeks) return [];
  for (const g of P.games) if (g.week === week && g.hs === undefined) { const r = playGame(lg, rng, g, `w${week}`); record(lg, r.win, r.lose, r.ws, r.ls); userGamePlayed(lg, rng, week, g.h, g.a, g.hs!, g.as!, undefined, forcedLines(lg, `w${week}`, g)); }
  return week === PRO.weeks ? proPlayoffs(lg, rng) : [];
}

/** The pro season is finished once this season's champion is crowned. */
export const proSeasonOver = (lg: League) => lg.pro?.champions.at(-1)?.season === lg.season;

/** Star lines from your live game, used once with its score. */
function forcedLines(lg: League, key: string, g: ProGame): string[] | undefined {
  const f = lg.proCareer?.forced;
  if (!f || f.key !== key || f.h !== g.h || f.a !== g.a) return undefined;
  delete lg.proCareer!.forced;
  return f.lines;
}

/** Standings order inside a group: win share, then point difference. */
export const proSort = (lg: League, ids: number[]) => [...ids].sort((a, b) => {
  const A = lg.pro!.teams[a], B = lg.pro!.teams[b];
  return proPct(B) - proPct(A) || (B.pf - B.pa) - (A.pf - A.pa) || B.rating - A.rating;
});

/** Division winners make the playoffs: semifinals (1 v 4, 2 v 3) and a final in each conference, then the championship. */
export function proPlayoffs(lg: League, rng: Rng): string[] {
  const P = lg.pro!;
  if (proSeasonOver(lg)) return [];
  const pc = lg.proCareer;
  // the bracket can stop at your game (to play it live) and pick up again: rounds already played are skipped
  let paused = false;
  const game = (round: string, a: number | null, b: number | null): number | null => {
    if (paused || a === null || b === null) return null;
    const done = P.playoffs.find(g => g.round === round && ((g.w === a && g.l === b) || (g.w === b && g.l === a)));
    if (done) return done.w;
    const mine = !!pc && (a === pc.team || b === pc.team);
    if (mine && pc!.callGames && !(pc!.forced?.key === round && pc!.forced.h === a && pc!.forced.a === b)) {
      pc!.pending = { round, h: a, a: b };
      pc!.log.push({ text: `${round}: you play the ${PRO_TEAMS[a === pc!.team ? b : a]}. Press the yellow button to coach it.` });
      paused = true;
      return null;
    }
    const g: ProGame = { week: 99, h: a, a: b };
    const r = playGame(lg, rng, g, round);
    record(lg, r.win, r.lose, r.ws, r.ls, false);
    P.playoffs.push({ round, w: r.win, l: r.lose, ws: r.ws, ls: r.ls });
    userGamePlayed(lg, rng, PRO.weeks + 1, g.h, g.a, g.hs!, g.as!, round, forcedLines(lg, round, g));
    return r.win;
  };
  const finalists = [0, 1].map(conf => {
    const seeds = proSort(lg, PRO_DIVISIONS.filter(d => d.conf === conf).map(d => proSort(lg, d.teams)[0]));
    const s1 = game(`${PRO_CONFERENCES[conf]} semifinal`, seeds[0], seeds[3]);
    const s2 = game(`${PRO_CONFERENCES[conf]} semifinal`, seeds[1], seeds[2]);
    return game(`${PRO_CONFERENCES[conf]} final`, s1, s2);
  });
  const champ = game('Pro Championship', finalists[0], finalists[1]);
  if (champ === null) return [];
  const last = P.playoffs[P.playoffs.length - 1];
  P.teams[champ].titles++;
  const c = proCoach(lg, champ);
  if (c?.proRecord) c.proRecord.titles++;
  P.champions.push({ season: lg.season, team: champ, runnerUp: last.l, score: `${last.ws}-${last.ls}`, coach: c ? `${c.first} ${c.last}` : undefined });
  if (P.champions.length > 500) P.champions.shift();
  const text = `Pro Championship: the ${PRO_TEAMS[champ]} beat the ${PRO_TEAMS[last.l]} ${last.ws}-${last.ls}${c ? ` (coach ${c.first} ${c.last}${c.proRecord?.from ? `, formerly of ${c.proRecord.from}` : ''})` : ''}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [] });
  return [text];
}

/** Draft picks make their new teams better. */
export function proDraftBoost(lg: League, picks: { ovr: number; pro: number }[]) {
  if (!lg.pro) return;
  // the draft moves teams against each other (a good class beats an average one), it doesn't inflate the league
  const gain = new Map<number, number>();
  for (const p of picks) gain.set(p.pro, (gain.get(p.pro) ?? 0) + Math.max(-0.5, (p.ovr - 70) * PRO.draftPerOvr));
  const mean = [...gain.values()].reduce((a, b) => a + b, 0) / Math.max(1, gain.size);
  for (const [t, g] of gain) if (t !== lg.proCareer?.team) lg.pro.teams[t].rating += g - mean;
}

/** Draft order: worst record first, the champion last. */
export function proDraftOrder(lg: League): number[] | null {
  const P = lg.pro;
  if (!P || P.season !== lg.season || !P.champions.length) return null;
  const champ = P.champions[P.champions.length - 1];
  const order = proSort(lg, PRO_TEAMS.map((_, i) => i)).reverse().filter(i => i !== champ.team && i !== champ.runnerUp);
  return [...order, champ.runnerUp, champ.team].slice(0, DRAFT.perRound);
}

/** A new season: records reset, strength drifts, new schedule. */
export function proNewSeason(lg: League, rng: Rng) {
  if (!lg.pro) { initPro(lg, rng); return; }
  const P = lg.pro;
  for (const t of P.teams) {
    t.rating = Math.round(clamp(t.rating * (1 - PRO.regress) + PRO.ratingMean * PRO.regress + rng.normal(0, PRO.yearlySd), PRO.ratingRange[0], PRO.ratingRange[1]) * 10) / 10;
    t.w = 0; t.l = 0; t.pf = 0; t.pa = 0;
  }
  P.season = lg.season; P.playoffs = [];
  lg.job.proOffer = undefined;
  P.games = proSchedule(rng);
}

/** Pro coaching changes (offseason): retirements, firings, and hires, often from college. Your coach may get an offer.
 *  Returns league news lines. College schools that lose their coach are filled by the college carousel. */
export function proCoachMoves(lg: League, rng: Rng, recs: Map<number, TeamRecord>): string[] {
  const P = lg.pro;
  if (!P) return [];
  const out: string[] = [];
  lg.job.proOffer = undefined;
  const open: number[] = [];
  for (let i = 0; i < PRO_TEAMS.length; i++) {
    const c = proCoach(lg, i);
    if (!c) { open.push(i); continue; }
    if (c.id === lg.proCareer?.coachId) continue; // your coach answers to the owner (proCareer.ts)
    if (c.age >= PRO.retireAge) { out.push(`The ${PRO_TEAMS[i]}' ${c.first} ${c.last} retired.`); lg.coaches = lg.coaches.filter(x => x !== c); open.push(i); }
    else if (P.teams[i].w <= PRO.fireWins && rng.chance(PRO.fireChance)) {
      out.push(`The ${PRO_TEAMS[i]} fired ${c.first} ${c.last} after a ${P.teams[i].w}-${P.teams[i].l} season.`);
      c.pro = undefined; // back on the market (college schools may hire him)
      open.push(i);
    }
  }
  const me = lg.userTeamId;
  const user = lg.coaches.find(c => c.id === lg.userCoachId);
  for (const i of open) {
    // your coach first, if he has earned it (Coach mode only)
    if (user && !lg.proCareer && !lg.job.proOffer && !lg.job.fired && user.level >= PRO.userMinLevel && rng.chance(PRO.userOfferChance)) {
      // this season (not archived yet) plus the two before it
      const rows = (lg.teamSeasons[me] ?? []).filter(r => r[0] < lg.season).slice(-2);
      const now = recs.get(me);
      const w = rows.reduce((a, r) => a + r[1], now?.w ?? 0), l = rows.reduce((a, r) => a + r[2], now?.l ?? 0);
      if (w + l > 0 && w / (w + l) >= PRO.userMinWinPct) {
        const t = lg.teams[me - 1];
        lg.job.proOffer = { team: i, salary: Math.round(hcSalary(t) * PRO.salary / 10_000) * 10_000 };
        out.push(`The ${PRO_TEAMS[i]} want your coach ${user.first} ${user.last} as their head coach. Answer on the Job screen.`);
        // an interim coach holds the job until you answer
        lg.coaches.push({ ...newProCoach(lg, rng, i), level: rng.int(4, 7) });
        continue;
      }
    }
    // a successful college head coach moves up, or a pro assistant gets his chance
    const candidates = lg.coaches.filter(c => !c.isUser && c.role === 'HC' && c.teamId !== null && c.pro === undefined && c.level >= PRO.collegeMinLevel && lg.teams[c.teamId - 1]?.divisionId === 1);
    const score = (c: Coach) => { const r = recs.get(c.teamId!); return c.level * 2 + (r ? r.w - r.l : 0) + lg.teams[c.teamId! - 1].prestige / 10; };
    const best = candidates.sort((a, b) => score(b) - score(a))[rng.int(0, Math.min(4, candidates.length - 1))];
    if (best && rng.chance(PRO.collegeHireChance)) {
      const school = lg.teams[best.teamId! - 1];
      best.teamId = null; best.pro = i; best.proRecord = { w: 0, l: 0, titles: 0, from: school.school };
      school.newCoach = lg.season;
      out.push(`${school.school}'s ${best.first} ${best.last} leaves for the pros: new head coach of the ${PRO_TEAMS[i]}.`);
    } else {
      const c = newProCoach(lg, rng, i);
      lg.coaches.push(c);
      out.push(`The ${PRO_TEAMS[i]} hired ${c.first} ${c.last} as head coach.`);
    }
  }
  for (const c of lg.coaches) if (c.pro !== undefined && !c.isUser && c.id !== lg.proCareer?.coachId) c.level = Math.min(30, c.level + (rng.chance(0.3) ? 1 : 0));
  return out;
}

/** Your coach takes the pro job: he leaves, and you pick his successor at your school (same flow as retiring). */
export function acceptProOffer(lg: League): string {
  const o = lg.job.proOffer;
  if (!o) return 'That offer is gone.';
  // Coach mode: your career follows the coach. Program mode: the program stays yours and a successor takes over.
  if (lg.settings.careerMode === 'coach') return startProCareer(lg, o.team, o.salary);
  const me = lg.coaches.find(c => c.id === lg.userCoachId)!;
  const interim = proCoach(lg, o.team);
  if (interim) lg.coaches = lg.coaches.filter(c => c !== interim);
  me.pro = o.team; // takes effect for the pro team now; chooseSuccessor keeps him in the league as a pro coach
  me.proRecord = { w: 0, l: 0, titles: 0, from: lg.teams[lg.userTeamId - 1].school };
  lg.job.proOffer = undefined;
  lg.job.retire = true;
  lg.job.successors = successorCandidates(lg);
  return `${me.first} ${me.last} accepted the ${PRO_TEAMS[o.team]} job. Pick who takes over ${lg.teams[lg.userTeamId - 1].school}.`;
}
