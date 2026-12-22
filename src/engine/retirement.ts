// Coach retirement: the user's coach retires (by choice from RETIRE.minAge, or at RETIRE.forcedAge) and a successor
// takes over the same school, so the career goes on. Program mode works the same way.

import { COACH, PRO_TEAMS, RETIRE, STAFF_ROLES } from '../data/balance';
import { FIRST_NAMES, LAST_NAMES, PLACES } from '../data/names';
import { makeRng } from './rng';
import { setupUserCoach, userCoach } from './program';
import { invalidateStaff } from './staff';
import type { Coach, League, Successor } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const yearsToForced = (lg: League) => RETIRE.forcedAge - userCoach(lg).age;
export const canRetire = (lg: League) => userCoach(lg).age >= RETIRE.minAge;

/** Who could take over: your coordinators, former assistants now head coaches elsewhere, and a young up-and-comer. Best first. */
export function successorCandidates(lg: League): Successor[] {
  const me = lg.userTeamId;
  const out: Successor[] = [];
  for (const s of lg.staff.filter(x => x.teamId === me && (x.role === 'OC' || x.role === 'DC'))) {
    out.push({ kind: 'coordinator', staffId: s.id, first: s.first, last: s.last, age: s.age, level: clamp(Math.round(s.level * RETIRE.staffLevelToCoach), 1, 30),
      background: s.role === 'OC' ? 'Play caller' : 'Motivator', note: `Your ${STAFF_ROLES[s.role].name.toLowerCase()}. Knows the players and keeps the system.` });
  }
  const treeNames = new Set(lg.job.tree.map(x => x.name));
  const tree = lg.coaches.filter(c => !c.isUser && c.role === 'HC' && c.teamId !== null && treeNames.has(`${c.first} ${c.last}`) && c.age < RETIRE.forcedAge - 5)
    .sort((a, b) => b.level - a.level)[0];
  if (tree) out.push({ kind: 'tree', coachId: tree.id, first: tree.first, last: tree.last, age: tree.age, level: tree.level, background: 'Program builder',
    note: `Your former assistant, now head coach at ${lg.teams[tree.teamId! - 1].school}. Comes home from your coaching tree.` });
  const rng = makeRng((lg.rngState ^ Math.imul(lg.season, 2246822519)) >>> 0);
  out.push({ kind: 'young', first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(32, 38), level: 1,
    background: rng.pick(['Recruiter', 'Play caller', 'Motivator', 'Program builder'] as const), note: 'A young up-and-comer. Starts at level 1 but has decades ahead of him.' });
  return out.sort((a, b) => b.level - a.level).slice(0, 4);
}

/** Offseason step 1: does the coach retire this year? Fills lg.job.successors and returns the news lines. */
export function checkRetirement(lg: League): string[] {
  const c = userCoach(lg);
  const forced = c.age >= RETIRE.forcedAge;
  if (lg.job.fired || (!lg.job.retire && !forced)) {
    if (c.age === RETIRE.forcedAge - 1) return [`Coach ${c.first} ${c.last} is ${c.age}. Next season is his last: he retires at ${RETIRE.forcedAge}.`];
    return [];
  }
  lg.job.successors = successorCandidates(lg);
  const s = lg.job.successors[0];
  return [`Coach ${c.first} ${c.last} is retiring${forced ? ` at ${c.age}` : ''}. Pick his successor on the Job screen (otherwise ${s.first} ${s.last} takes over when the new season starts).`];
}

/** Hand the program to a successor. */
export function chooseSuccessor(lg: League, i: number): string {
  const s = lg.job.successors?.[i];
  if (!s) return 'Nobody to pick.';
  const old = userCoach(lg);
  const t = lg.teams[lg.userTeamId - 1];
  // the retiring coach's line in your career
  const lineage = lg.job.lineage ?? [];
  const startedAt = lineage.length ? lineage[lineage.length - 1].to + 1 : (lg.history[0]?.season ?? lg.season);
  const rec = old.record ?? { w: 0, l: 0, titles: 0 };
  const goingPro = old.pro;
  lineage.push({ name: `${old.first} ${old.last}`, from: startedAt, to: lg.season, w: rec.w, l: rec.l, titles: rec.titles, ...(goingPro !== undefined ? { pro: goingPro, coachId: old.id } : {}) });
  lg.coachNames ??= {};
  lg.coachNames[old.id] = `${old.first} ${old.last}`;
  // a coach who took a pro job stays in the league as that team's coach
  if (goingPro !== undefined) { old.isUser = false; old.teamId = null; }
  else lg.coaches = lg.coaches.filter(c => c !== old);

  let face: number | undefined;
  if (s.kind === 'coordinator' && s.staffId != null) lg.staff = lg.staff.filter(x => x.id !== s.staffId);
  if (s.kind === 'tree' && s.coachId != null) {
    const from = lg.coaches.find(c => c.id === s.coachId);
    if (from) {
      const fromTeam = lg.teams[from.teamId! - 1];
      lg.coaches = lg.coaches.filter(c => c !== from);
      // his old school needs a new head coach
      const rng = makeRng((lg.rngState ^ from.id) >>> 0);
      lg.coaches.push({ id: lg.nextIds.coach++, teamId: fromTeam.id, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(36, 55), hometown: rng.pick(PLACES), role: 'HC', level: clamp(Math.round(fromTeam.prestige / 10), 1, 10), xp: 0, prestige: fromTeam.prestige, isUser: false });
      fromTeam.newCoach = lg.season;
      face = from.face;
    }
  }
  const rng = makeRng((lg.rngState ^ Math.imul(lg.nextIds.coach, 668265263)) >>> 0);
  const c: Coach = {
    id: lg.nextIds.coach++, teamId: t.id, first: s.first, last: s.last, age: s.age, hometown: rng.pick(PLACES), role: 'HC',
    background: s.background, level: s.level, xp: 0, prestige: old.prestige, isUser: true, face,
    perks: {}, perkPts: (s.level - 1) * COACH.pointsPerLevel, record: { w: 0, l: 0, titles: 0 },
    wallet: 0, autoLife: old.autoLife,
  };
  lg.coaches.push(c);
  lg.userCoachId = c.id;
  lg.coachNames[c.id] = `${c.first} ${c.last}`;
  setupUserCoach(lg);
  lg.job = { ...lg.job, security: RETIRE.successorSecurity, retire: false, successors: undefined, lineage, fired: false, offers: [] };
  t.newCoach = lg.season;
  invalidateStaff();
  const text = goingPro !== undefined
    ? `${old.first} ${old.last} left for the pros (head coach of the ${PRO_TEAMS[goingPro]}) after ${lg.season - startedAt + 1} season${lg.season > startedAt ? 's' : ''} (${rec.w}-${rec.l}). ${c.first} ${c.last} is the new head coach at ${t.school}.`
    : `${old.first} ${old.last} retired after ${lg.season - startedAt + 1} season${lg.season > startedAt ? 's' : ''} (${rec.w}-${rec.l}). ${c.first} ${c.last} is the new head coach at ${t.school}.`;
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [t.id] });
  return text;
}
