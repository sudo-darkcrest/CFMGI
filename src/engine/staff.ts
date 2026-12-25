// Assistant coaches and support staff: generation, the hiring market, levels
// and perks, and the real effects they have on games, development, recruiting
// and scouting. Every school fills its coordinators; your school can fill
// the whole staff tree. An empty role counts as an average (50) staffer.

import { CPU_ROLES, DIVISIONS, FINANCE, NIL, STAFF, STAFF_ORDER, STAFF_ROLES, type StaffRole, PARITY } from '../data/balance';
import { moodEdge } from './story';
import { FIRST_NAMES, LAST_NAMES } from '../data/names';
import { clamp, type Rng } from './rng';
import type { League, Player, Staff, Team } from './types';
import { lifeBonus } from './lifestyle';

/* ---------------- lookup (cached, the game engine asks every snap) ---------------- */

let cacheArr: Staff[] | null = null;
let cacheLen = -1;
let cacheMap = new Map<number, Staff[]>();
const devCache = new Map<number, Record<string, number>>();
export function invalidateStaff() { cacheArr = null; devCache.clear(); }
/** Effects are cached for a week at a time; call this when a new week starts. */
export function clearEffectCache() { devCache.clear(); }

export function staffOfTeam(lg: League, teamId: number): Staff[] {
  if (cacheArr !== lg.staff || cacheLen !== lg.staff.length) {
    cacheMap = new Map();
    for (const s of lg.staff) if (s.teamId) (cacheMap.get(s.teamId) ?? cacheMap.set(s.teamId, []).get(s.teamId)!).push(s);
    cacheArr = lg.staff; cacheLen = lg.staff.length;
  }
  return cacheMap.get(teamId) ?? [];
}
export const staffIn = (lg: League, teamId: number, role: StaffRole) => staffOfTeam(lg, teamId).filter(s => s.role === role);
const one = (lg: League, teamId: number, role: StaffRole) => staffIn(lg, teamId, role)[0];
const perk = (s: Staff | undefined, id: string) => s?.perks[id] ?? 0;
/** a rating's distance from average, -1..1 (an empty role is average) */
const lift = (s: Staff | undefined, k: keyof Staff['r']) => ((s ? s.r[k] : 50) - 50) / 50;

/* ---------------- effects ---------------- */

/** Game-day edge in rating points from coordinators, analytics and the head coach. */
export function staffEdge(lg: League, team: Team): { off: number; def: number; st: number } {
  const oc = one(lg, team.id, 'OC'), dc = one(lg, team.id, 'DC'), stc = one(lg, team.id, 'STC'), vid = one(lg, team.id, 'VID');
  const hc = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  const tact = (hc?.isUser ? (hc.perks?.tactician ?? 0) : Math.max(hc?.perks?.tactician ?? 0, Math.min(PARITY.cpuTacticianMax, Math.round((hc?.level ?? 0) / PARITY.cpuTacticianPerLevel)))) * 0.5;
  const v = lift(vid, 'scout') * 1 + perk(vid, 'tendency') * 0.4;
  // NIL overspending hurts team chemistry (your team only)
  const chem = team.id === lg.userTeamId && lg.settings.nil !== false && lg.nil?.budget ? Math.max(0, (lg.nil.spent / lg.nil.budget - 1) * 10 * NIL.chemistryPer10) : 0;
  // everyone gives the defending champion and the No. 1 team their best shot
  const last = lg.teamSeasons?.[team.id]?.at(-1);
  const poll = lg.polls?.at(-1)?.[team.divisionId - 1];
  const target = (last && last[0] === lg.season - 1 && last[10] === 'National champions' ? PARITY.targetDefending : 0) + (poll && poll[0] === team.id && lg.phase === 'regular' ? PARITY.targetNo1 : 0);
  return {
    off: lift(oc, 'call') * 4 + perk(oc, 'tempo') * 0.6 + v + tact - chem + moodEdge(lg, team.id) - target,
    def: lift(dc, 'call') * 4 + perk(dc, 'blitz') * 0.6 + v + tact - chem + moodEdge(lg, team.id) - target,
    st: lift(stc, 'call') * 4 + perk(stc, 'leg') * 2,
  };
}

/** XP multiplier for every position on a team (position coaches, coordinators, nutritionist, HC). */
export function devMultipliers(lg: League, team: Team): Record<string, number> {
  const hit = devCache.get(team.id);
  if (hit) return hit;
  const out: Record<string, number> = {};
  const nut = one(lg, team.id, 'NUT');
  const hc = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  const base = 1 + lift(nut, 'dev') * 0.05 + perk(nut, 'meal') * 0.04 + (hc?.perks?.motivator ?? 0) * 0.05 + team.facilities.training * 0.01;
  for (const role of STAFF_ORDER) {
    const def = STAFF_ROLES[role];
    if (!def.positions) continue;
    const s = one(lg, team.id, role);
    for (const pos of def.positions) {
      const m = def.group === 'position' ? 1 + lift(s, 'dev') * 0.25 + perk(s, 'factory') * 0.08
        : role === 'STC' ? 1 + lift(s, 'dev') * 0.25 + perk(s, 'factory') * 0.08
          : 1 + lift(s, 'dev') * 0.1 + perk(s, 'guru') * 0.05;
      out[pos] = (out[pos] ?? base) * m;
    }
  }
  devCache.set(team.id, out);
  return out;
}

/** Recruiting interest multiplier at a position (position coach, coordinator pitch, recruiting coordinator). */
export function recruitMult(lg: League, team: Team, pos: string): number {
  const rc = one(lg, team.id, 'RC');
  const hc = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  let m = 1 + perk(rc, 'closer') * 0.05 + (hc?.perks?.closer ?? 0) * 0.04;
  for (const role of STAFF_ORDER) {
    const def = STAFF_ROLES[role];
    if (!def.positions?.includes(pos)) continue;
    const s = one(lg, team.id, role);
    m *= 1 + (def.group === 'position' ? lift(s, 'rec') * 0.2 : 0) + perk(s, 'pitch') * 0.08;
  }
  return m;
}

/** Multiplier on weekly recruiting points. */
export function pointsMult(lg: League, team: Team): number {
  const rc = one(lg, team.id, 'RC');
  const hc = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  return 1 + lift(rc, 'rec') * 0.3 + perk(rc, 'pipeline') * 0.05 + (hc?.perks?.recruiter ?? 0) * 0.05 + lifeBonus(lg, hc, 'recruit');
}

/** Extra weekly scouting hours. */
export function extraHours(lg: League, team: Team): number {
  const per = one(lg, team.id, 'PER');
  const gas = staffIn(lg, team.id, 'GA');
  const hc = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  return Math.round((per ? 4 + lift(per, 'scout') * 6 : 0) + perk(per, 'eye') * 3 + gas.reduce((s, g) => s + 2 + lift(g, 'scout') * 2 + perk(g, 'film') * 2, 0) + (hc?.perks?.scout ?? 0) * 3);
}

/** Multiplier on training camp gains. */
export function campMult(lg: League, team: Team): number {
  const str = one(lg, team.id, 'STR'), nut = one(lg, team.id, 'NUT');
  return 1 + lift(str, 'dev') * 0.15 + perk(str, 'camp') * 0.06 + lift(nut, 'dev') * 0.05 + perk(nut, 'meal') * 0.04;
}

/** Yearly prestige from the academic advisor. */
export function academicPrestige(lg: League, team: Team): number {
  const aca = one(lg, team.id, 'ACA');
  return (aca ? 0.3 + lift(aca, 'mot') * 0.3 : 0) + perk(aca, 'honor') * 0.3;
}

/* ---------------- people ---------------- */

const RATING_KEYS = ['call', 'dev', 'rec', 'scout', 'mot', 'loy', 'amb'] as const;

/** Make a staff member. quality is about 20 (poor) to 90 (elite). */
export function genStaff(lg: League, rng: Rng, role: StaffRole, teamId: number | null, quality: number): Staff {
  const def = STAFF_ROLES[role];
  const r = Object.fromEntries(RATING_KEYS.map(k => {
    const key = (def.keys as string[]).includes(k);
    const v = k === 'loy' || k === 'amb' ? rng.int(20, 90) : key ? rng.normal(quality, 9) : rng.normal(quality - 12, 12);
    return [k, Math.round(clamp(v, 15, 99))];
  })) as unknown as Staff['r'];
  const level = clamp(Math.round((quality - 25) / 10 + rng.normal(0, 1)), 1, 8);
  const div = teamId ? lg.teams[teamId - 1].divisionId : 1;
  const s: Staff = {
    id: lg.nextIds.staff++, teamId, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: clamp(Math.round(rng.normal(28 + level * 3, 6)), 23, 66),
    role, r, level, xp: 0, perkPts: 0, perks: {}, salary: 0, years: rng.int(1, 4), history: [],
  };
  // starting perks for experienced staff
  for (let i = 1; i < level; i++) addPerk(s, rng);
  s.salary = askingSalary(s, div);
  return s;
}

/** What a staff member expects to be paid at a school in this division. */
export function askingSalary(s: Staff, divisionId: number): number {
  const [lo, hi] = STAFF_ROLES[s.role].salary;
  const keys = STAFF_ROLES[s.role].keys;
  const q = keys.reduce((a, k) => a + s.r[k], 0) / keys.length;
  const f = clamp((q - 30) / 60 + s.level / 20, 0, 1.2);
  return Math.round(((lo + (hi - lo) * f) * STAFF.salaryScale[divisionId - 1]) / 5000) * 5000;
}

/** Spend a perk point on a random perk that isn't maxed (the auto helper). */
export function addPerk(s: Staff, rng?: Rng) {
  const perks = STAFF_ROLES[s.role].perks.filter(p => (s.perks[p.id] ?? 0) < STAFF.maxPerkRank);
  if (!perks.length) return false;
  const p = rng ? rng.pick(perks) : perks.sort((a, b) => (s.perks[a.id] ?? 0) - (s.perks[b.id] ?? 0))[0];
  s.perks[p.id] = (s.perks[p.id] ?? 0) + 1;
  return true;
}

export function buyPerk(s: Staff, id: string): boolean {
  if (s.perkPts <= 0 || (s.perks[id] ?? 0) >= STAFF.maxPerkRank) return false;
  s.perks[id] = (s.perks[id] ?? 0) + 1;
  s.perkPts--;
  return true;
}

export const staffXpNext = (level: number) => STAFF.xpBase + level * STAFF.xpPerLevel;

export function staffXp(lg: League, s: Staff, xp: number, auto: boolean) {
  const hc = s.teamId ? lg.coaches.find(c => c.teamId === s.teamId && c.role === 'HC') : undefined;
  s.xp += Math.round(xp * (1 + (hc?.perks?.mentor ?? 0) * 0.1));
  while (s.xp >= staffXpNext(s.level)) {
    s.xp -= staffXpNext(s.level);
    s.level++;
    s.perkPts++;
    // a level also sharpens the key ratings a little
    for (const k of STAFF_ROLES[s.role].keys) s.r[k] = Math.min(99, s.r[k] + 1);
  }
  if (auto) while (s.perkPts > 0 && addPerk(s)) s.perkPts--;
}

/** Fill a new league's staffs: coordinators everywhere, the full tree for the user. */
export function generateStaffs(lg: League, rng: Rng) {
  lg.staff = [];
  for (const t of lg.teams) {
    const d = DIVISIONS[t.divisionId - 1];
    const q = 30 + (t.prestige - d.prestige[0]) / Math.max(1, d.prestige[1] - d.prestige[0]) * 40 + (3 - d.ratingMean / 20);
    const roles = t.id === lg.userTeamId ? STAFF_ORDER : CPU_ROLES;
    for (const role of roles) for (let i = 0; i < STAFF_ROLES[role].count; i++) lg.staff.push(genStaff(lg, rng, role, t.id, q + rng.normal(0, 6)));
  }
  invalidateStaff();
  fitPayroll(lg, lg.userTeamId);
  refreshMarket(lg, rng);
  invalidateStaff();
}

/** New faces on the hiring market each offseason. */
export function refreshMarket(lg: League, rng: Rng) {
  lg.staff = lg.staff.filter(s => s.teamId !== null);
  for (const role of STAFF_ORDER) {
    for (let i = 0; i < STAFF.marketPerRole; i++) lg.staff.push(genStaff(lg, rng, role, null, rng.int(25, 80)));
  }
  invalidateStaff();
}

/** A new staff's contracts fit under 90% of the pool (they signed with the school before you arrived). */
export function fitPayroll(lg: League, teamId: number) {
  const t = lg.teams[teamId - 1];
  const pay = staffPayroll(lg, teamId), cap = staffPool(lg, t) * 0.9;
  if (pay <= cap) return;
  for (const s of staffOfTeam(lg, teamId)) s.salary = Math.floor(s.salary * cap / pay / 5000) * 5000;
}

/** Yearly salary bill and the room left under the staff pool. */
export function staffPayroll(lg: League, teamId: number) {
  return staffOfTeam(lg, teamId).reduce((a, s) => a + s.salary, 0);
}
export function staffPool(_lg: League, team: Team) {
  return Math.round(team.budget * FINANCE.staffPool / 50_000) * 50_000;
}

export function canHire(lg: League, s: Staff): string {
  const me = lg.userTeamId, t = lg.teams[me - 1];
  if (s.teamId !== null) return 'Not available.';
  if (s.left === lg.season) return 'He just left you over his contract and won\'t come back this year.';
  const have = staffIn(lg, me, s.role).length;
  if (have >= STAFF_ROLES[s.role].count) return `You already have ${STAFF_ROLES[s.role].count === 1 ? 'a' : 'enough'} ${STAFF_ROLES[s.role].name.toLowerCase()}. Let one go first.`;
  const salary = askingSalary(s, t.divisionId);
  if (staffPayroll(lg, me) + salary > staffPool(lg, t)) return 'Not enough room in your staff salary pool.';
  return '';
}

export function hire(lg: League, staffId: number): string {
  const s = lg.staff.find(x => x.id === staffId);
  if (!s) return '';
  const why = canHire(lg, s);
  if (why) return why;
  const t = lg.teams[lg.userTeamId - 1];
  s.teamId = t.id; s.salary = askingSalary(s, t.divisionId); s.years = 3;
  s.history.push({ season: lg.season, teamId: t.id, role: s.role });
  invalidateStaff();
  return `Hired ${s.first} ${s.last} as ${STAFF_ROLES[s.role].name.toLowerCase()}.`;
}

/** Let someone go. You pay part of what's left on the contract. Returns the buyout. */
export function fire(lg: League, staffId: number): number {
  const s = lg.staff.find(x => x.id === staffId);
  if (!s || s.teamId !== lg.userTeamId) return 0;
  const buyout = Math.round(s.salary * s.years * STAFF.buyout);
  lg.finance.cash -= buyout;
  lg.finance.exp.buyouts = (lg.finance.exp.buyouts ?? 0) + buyout;
  s.teamId = null; s.years = 0;
  lg.staffTalks = lg.staffTalks.filter(t => t.staffId !== s.id);
  lg.staffOffers = lg.staffOffers.filter(o => o.staffId !== s.id);
  invalidateStaff();
  return buyout;
}

/** Weekly staff XP after a game. */
export function staffWeek(lg: League, won: boolean | null, commits: number) {
  const me = lg.userTeamId;
  for (const s of staffOfTeam(lg, me)) {
    let xp = STAFF.xpWeek;
    if (won !== null) xp += won ? STAFF.xpWin : STAFF.xpLoss;
    if (s.role === 'RC' || STAFF_ROLES[s.role].group === 'position') xp += commits * STAFF.xpCommit / (s.role === 'RC' ? 1 : 3);
    staffXp(lg, s, xp, lg.staffAuto);
  }
}

/** Is this player's development helped by a staff member? (for the UI) */
export function coachFor(lg: League, p: Player): Staff | undefined {
  const role = STAFF_ORDER.find(r => STAFF_ROLES[r].group === 'position' && STAFF_ROLES[r].positions?.includes(p.pos));
  return role ? one(lg, p.teamId, role) : undefined;
}
