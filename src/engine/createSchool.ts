/**
 * Create-a-school: add a brand new school to a conference, or put a new school in an
 * existing school's place. The player picks the name, mascot, location, colors, logo and
 * prestige. This is the one editor tool that changes a rating (prestige), by request.
 */
import { ensureRivalries } from './rivalry';
import { CPU_ROLES, DEF_SCHEMES, DIVISIONS, OFF_SCHEMES, POSITIONS, PRESTIGE_RATING_EFFECT, ROSTER_TEMPLATE, STAFF_ROLES } from '../data/balance';
import { FIRST_NAMES, LAST_NAMES, PLACES } from '../data/names';
import { assignNumbers, genPlayer } from './player';
import { clamp, makeRng } from './rng';
import { genStaff, invalidateStaff } from './staff';
import type { Facilities, League, Player, Team } from './types';

export interface SchoolSpec {
  school: string; short: string; mascot: string; abbr: string; city: string; state: string;
  colors: [string, string];
  logo: Team['logo'];
  prestige: number;
  /** add: the conference it joins. replace: ignored (it takes the old school's place) */
  conferenceId: number;
  /** replace this school (keeps its schedule and conference); omit to add a new school */
  replaceId?: number;
  /** build a new roster that matches the prestige (always done for a new school) */
  newRoster?: boolean;
}

/** The prestige range a division allows (prestige is kept inside it every season). */
export const prestigeRange = (divisionId: number) => DIVISIONS[divisionId - 1].prestige as [number, number];

/** When each kind of change is allowed, and why not. */
export function createBlocked(lg: League, replace: boolean): string {
  if (lg.live) return 'Finish the game in progress first.';
  if (replace) return lg.phase === 'offseason' || lg.phase === 'preseason' ? '' : 'Schools can be replaced between seasons (offseason or preseason).';
  return lg.phase === 'offseason' ? '' : 'New schools can join in the offseason, so they get a full schedule next season.';
}

export function validateSpec(lg: League, s: SchoolSpec): string {
  if (!s.school.trim()) return 'Give the school a name.';
  if (!s.mascot.trim()) return 'Give the school a mascot.';
  const abbr = s.abbr.trim().toUpperCase();
  if (abbr.length < 2) return 'The abbreviation needs 2 to 4 letters.';
  if (lg.teams.some(t => t.id !== s.replaceId && t.abbr === abbr)) return `${abbr} is already used by another school.`;
  if (lg.teams.some(t => t.id !== s.replaceId && t.school.toLowerCase() === s.school.trim().toLowerCase())) return 'Another school already has that name.';
  if (!s.replaceId && !lg.conferences[s.conferenceId - 1]) return 'Pick a conference.';
  return '';
}

function facilitiesFor(prestige: number, rnd: () => number): Facilities {
  const lvl = () => clamp(Math.round(prestige / 12 + (rnd() - 0.5) * 2), 1, 10);
  return { stadium: lvl(), practice: lvl(), weightRoom: lvl(), training: lvl(), film: lvl(), locker: lvl(), academic: lvl(), nutrition: lvl(), recruitingLounge: lvl(), dorms: lvl() };
}

function money(tier: number, prestige: number) {
  return {
    budget: Math.round((tier === 1 ? 40 : tier === 2 ? 8 : 2) * (0.5 + prestige / 100) * 1e6),
    stadiumCapacity: Math.round((tier === 1 ? 25000 + prestige * 800 : tier === 2 ? 6000 + prestige * 150 : 2000 + prestige * 80) / 500) * 500,
  };
}

function buildRoster(lg: League, t: Team, rng: ReturnType<typeof makeRng>) {
  const d = DIVISIONS[t.divisionId - 1];
  // the old players are gone (they leave the league)
  for (const id of t.roster) delete lg.players[id];
  for (const e of lg.portal.entries.filter(e => e.from === t.id)) delete lg.players[e.pid];
  lg.portal.entries = lg.portal.entries.filter(e => e.from !== t.id);
  const mean = d.ratingMean + (t.prestige - 50) * PRESTIGE_RATING_EFFECT;
  const roster: Player[] = [];
  for (const pos of POSITIONS) {
    const count = Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale));
    for (let i = 0; i < count; i++) roster.push(genPlayer(rng, { id: lg.nextIds.player++, teamId: t.id, pos, mean }));
  }
  assignNumbers(rng, roster);
  for (const p of roster) lg.players[p.id] = p;
  t.roster = roster.map(p => p.id);
  delete t.depth;
}

/** Add or replace a school. Returns a message for the player. */
export function createSchool(lg: League, s: SchoolSpec): string {
  const why = createBlocked(lg, !!s.replaceId) || validateSpec(lg, s);
  if (why) return why;
  const rng = makeRng((lg.rngState ^ (lg.teams.length * 7919) ^ Date.now()) >>> 0);
  const identity = {
    school: s.school.trim(), short: (s.short.trim() || s.city.trim() || s.school.trim()).slice(0, 20), mascot: s.mascot.trim(),
    abbr: s.abbr.trim().toUpperCase().slice(0, 4), city: s.city.trim() || 'Unknown', state: s.state, colors: s.colors, logo: { ...s.logo },
  };

  if (s.replaceId) {
    const t = lg.teams[s.replaceId - 1];
    const [lo, hi] = prestigeRange(t.divisionId);
    const was = t.school;
    Object.assign(t, identity);
    const prestige = clamp(Math.round(s.prestige), lo, hi);
    const tier = DIVISIONS[t.divisionId - 1].tier;
    if (prestige !== t.prestige || s.newRoster) {
      t.prestige = prestige;
      t.fanBase = clamp(Math.round(prestige + (rng.next() - 0.5) * 16), 1, 100);
      const m = money(tier, prestige);
      t.stadiumCapacity = m.stadiumCapacity;
      // the user's budget sets their finances: keep it unless the prestige moved
      t.budget = m.budget;
      t.facilities = facilitiesFor(prestige, () => rng.next());
    }
    if (s.newRoster) buildRoster(lg, t, rng);
    lg.news.push({ season: lg.season, week: lg.week, text: `${t.school} ${t.mascot} take the place of ${was}.`, teamIds: [t.id] });
    lg.rngState = rng.state();
    return `${t.school} now takes the place of ${was}.${s.newRoster ? ' A new roster was built.' : ''}`;
  }

  // a brand new school
  const conf = lg.conferences[s.conferenceId - 1];
  const div = DIVISIONS[conf.divisionId - 1];
  const [lo, hi] = div.prestige as [number, number];
  const prestige = clamp(Math.round(s.prestige), lo, hi);
  const t: Team = {
    id: lg.teams.length + 1, ...identity,
    divisionId: conf.divisionId, conferenceId: conf.id, prestige,
    fanBase: clamp(Math.round(prestige + (rng.next() - 0.5) * 16), 1, 100),
    ...money(div.tier, prestige),
    facilities: facilitiesFor(prestige, () => rng.next()),
    rivals: [], offScheme: rng.pick(OFF_SCHEMES), defScheme: rng.pick(DEF_SCHEMES), roster: [],
  };
  lg.teams.push(t);
  conf.teamIds.push(t.id);
  // a conference rival: the closest school in prestige
  const rival = conf.teamIds.map(id => lg.teams[id - 1]).filter(x => x.id !== t.id).sort((a, b) => Math.abs(a.prestige - prestige) - Math.abs(b.prestige - prestige))[0];
  if (rival) { t.rivals.push(rival.id); rival.rivals.push(t.id); ensureRivalries(lg); }
  buildRoster(lg, t, rng);
  // a head coach and coordinators
  lg.coaches.push({
    id: lg.nextIds.coach++, teamId: t.id, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES), age: rng.int(34, 62), hometown: rng.pick(PLACES),
    role: 'HC', level: clamp(Math.round(prestige / 10), 1, 10), xp: 0, prestige: clamp(Math.round(prestige + (rng.next() - 0.5) * 16), 1, 100), isUser: false,
  });
  const q = 30 + (prestige - lo) / Math.max(1, hi - lo) * 40;
  for (const role of CPU_ROLES) for (let i = 0; i < STAFF_ROLES[role].count; i++) lg.staff.push(genStaff(lg, rng, role, t.id, q + rng.normal(0, 6)));
  invalidateStaff();
  lg.news.push({ season: lg.season, week: lg.week, text: `${t.school} ${t.mascot} join the ${conf.name}.`, teamIds: [t.id] });
  lg.rngState = rng.state();
  return `${t.school} joined the ${conf.name}. They play a full schedule next season.`;
}
