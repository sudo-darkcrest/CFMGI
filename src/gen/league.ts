// Builds a brand-new league: three divisions of fictional schools, their
// conferences, full rosters and head coaches. Deterministic for a given seed.

import {
  CPU_ROLES, DEF_SCHEMES, DEFAULT_SETTINGS, STAFF_ORDER, STAFF_ROLES, DIVISIONS, OFF_SCHEMES, POSITIONS, PRESTIGE_RATING_EFFECT, ROSTER_TEMPLATE, SAVE_VERSION,
} from '../data/balance';
import {
  COLOR_PAIRS, CONFERENCE_NAMES, FIRST_NAMES, LAST_NAMES, MASCOTS, MASCOTS_THIRD, PLACES, SCHOOL_PATTERNS_BIG, SCHOOL_PATTERNS_SMALL, STATES, confAbbr } from '../data/names';
import { assignNumbers, genPlayer } from '../engine/player';
import { clamp, makeRng, newSeed, type Rng } from '../engine/rng';
import { startSeason } from '../engine/season';
import { emptyRecruiting } from '../engine/recruiting';
import { fitPayroll, genStaff, generateStaffs, invalidateStaff, staffIn } from '../engine/staff';
import { emptyFinance, emptyJob, seasonStartProgram, setupUserCoach } from '../engine/program';
import { resetNil } from '../engine/portal';
import type { Coach, Conference, Division, Facilities, Job, League, NewGameOptions, Player, Team } from '../engine/types';

function abbrOf(name: string): string {
  const words = name.replace(/University of |&/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length >= 2) return words.slice(0, 3).map(w => w[0]).join('').toUpperCase();
  return words[0].slice(0, 4).toUpperCase();
}

function facilitiesFor(rng: Rng, prestige: number): Facilities {
  const lvl = () => clamp(Math.round(prestige / 12 + rng.normal(0, 1.2)), 1, 10);
  return {
    stadium: lvl(), practice: lvl(), weightRoom: lvl(), training: lvl(), film: lvl(),
    locker: lvl(), academic: lvl(), nutrition: lvl(), recruitingLounge: lvl(), dorms: lvl(),
  };
}

/** Make the size of each conference as even as possible. */
function splitEven(n: number, parts: number): number[] {
  const out = Array(parts).fill(Math.floor(n / parts));
  for (let i = 0; i < n % parts; i++) out[i]++;
  return out;
}

export function generateLeague(opts: NewGameOptions): League {
  const seed = opts.seed ?? newSeed();
  const rng = makeRng(seed);
  const divisions: Division[] = [];
  const conferences: Conference[] = [];
  const teams: Team[] = [];
  // mascot names are dealt like cards: every name twice, plus the ones with a third drawing, so each school can get its own logo
  let deck: string[] = [];
  const nextMascot = () => {
    if (!deck.length) { deck = [...MASCOTS, ...MASCOTS, ...MASCOTS_THIRD]; for (let i = deck.length - 1; i > 0; i--) { const j = rng.int(0, i); [deck[i], deck[j]] = [deck[j], deck[i]]; } }
    return deck.pop()!;
  };
  const players: Record<number, Player> = {};
  const coaches: Coach[] = [];
  let playerId = 1, coachId = 1, teamId = 1, confId = 1;

  // Pick unique school names. Big patterns for Division I, small-school patterns below.
  const usedNames = new Set<string>();
  const usedPlaces = new Map<string, number>();
  const schoolName = (tier: number): { school: string; place: string } => {
    const pats = tier === 1 ? SCHOOL_PATTERNS_BIG : SCHOOL_PATTERNS_SMALL;
    for (;;) {
      const place = rng.pick(PLACES);
      if ((usedPlaces.get(place) ?? 0) >= 3) continue;
      const school = rng.pick(pats).replace('{p}', place);
      if (usedNames.has(school)) continue;
      usedNames.add(school);
      usedPlaces.set(place, (usedPlaces.get(place) ?? 0) + 1);
      return { school, place };
    }
  };
  const usedAbbr = new Set<string>();
  const uniqueAbbr = (name: string) => {
    // try letter combinations before falling back to a number
    const words = name.replace(/University of |&/g, ' ').split(/\s+/).filter(Boolean).map(w => w.toUpperCase().replace(/[^A-Z]/g, ''));
    const first = words[0] ?? 'X', last = words[words.length - 1] ?? 'X';
    const tries = [abbrOf(name), first.slice(0, 4), first.slice(0, 3) + last[0], first.slice(0, 2) + last.slice(0, 2), first[0] + last.slice(0, 3), first.slice(0, 3) + last.slice(-1)];
    let a = tries.find(t => t.length >= 2 && !usedAbbr.has(t));
    for (let n = 2; !a; n++) if (!usedAbbr.has(abbrOf(name).slice(0, 3) + n)) a = abbrOf(name).slice(0, 3) + n;
    usedAbbr.add(a);
    return a;
  };

  const confNames = [...CONFERENCE_NAMES];
  const takenAbbr = new Set<string>();
  DIVISIONS.forEach((d, di) => {
    const div: Division = { id: di + 1, name: d.name, tier: d.tier, conferenceIds: [] };
    divisions.push(div);
    const sizes = splitEven(d.teams, d.conferences);
    sizes.forEach((size, ci) => {
      const name = confNames.splice(rng.int(0, confNames.length - 1), 1)[0] ?? `Conference ${confId}`;
      const conf: Conference = {
        id: confId++, name: `${name} Conference`, abbr: confAbbr(name, takenAbbr),
        divisionId: div.id, teamIds: [], tvDeal: Math.round((d.tier === 1 ? 30 : d.tier === 2 ? 4 : 0.8) * (1 - ci * 0.05) * 1e6),
      };
      div.conferenceIds.push(conf.id);
      conferences.push(conf);
      // the first conferences in Division I are the "power" conferences
      const confStrength = d.tier === 1 ? (ci < 4 ? 18 : ci < 6 ? 5 : -8) : 0;
      for (let t = 0; t < size; t++) {
        const [pLo, pHi] = d.prestige;
        const prestige = Math.round(clamp(rng.normal((pLo + pHi) / 2 + confStrength, (pHi - pLo) / 4), pLo, pHi));
        const { school, place } = schoolName(d.tier);
        const team: Team = {
          id: teamId++,
          school,
          short: place,
          abbr: uniqueAbbr(school),
          mascot: nextMascot(),
          city: place,
          state: rng.pick(STATES),
          colors: rng.pick(COLOR_PAIRS),
          // (no extra rng draws, so leagues from a seed stay the same)
          logo: { shape: (rng.int(0, 5) + (teamId % 4 === 0 ? 4 : 0)) % 10, mark: rng.int(0, 3), ...(teamId % 3 === 0 ? { icon: (teamId * 5) % 17 } : {}) },
          divisionId: div.id,
          conferenceId: conf.id,
          prestige,
          fanBase: Math.round(clamp(prestige + rng.normal(0, 10), 1, 100)),
          budget: Math.round((d.tier === 1 ? 40 : d.tier === 2 ? 8 : 2) * (0.5 + prestige / 100) * 1e6),
          stadiumCapacity: Math.round((d.tier === 1 ? 25000 + prestige * 800 : d.tier === 2 ? 6000 + prestige * 150 : 2000 + prestige * 80) / 500) * 500,
          facilities: facilitiesFor(rng, prestige),
          rivals: [],
          offScheme: rng.pick(OFF_SCHEMES),
          defScheme: rng.pick(DEF_SCHEMES),
          roster: [],
        };
        conf.teamIds.push(team.id);
        teams.push(team);

        // roster: scale the 85-man template for the division, at least 1 per position
        const mean = d.ratingMean + (prestige - 50) * PRESTIGE_RATING_EFFECT;
        const roster: Player[] = [];
        for (const pos of POSITIONS) {
          const count = Math.max(1, Math.round(ROSTER_TEMPLATE[pos] * d.rosterScale));
          for (let i = 0; i < count; i++) roster.push(genPlayer(rng, { id: playerId++, teamId: team.id, pos, mean }));
        }
        assignNumbers(rng, roster);
        team.roster = roster.map(p => p.id);
        for (const p of roster) players[p.id] = p;

        coaches.push({
          id: coachId++, teamId: team.id, first: rng.pick(FIRST_NAMES), last: rng.pick(LAST_NAMES),
          age: rng.int(34, 66), hometown: rng.pick(PLACES), role: 'HC', level: clamp(Math.round(prestige / 10), 1, 10), xp: 0,
          prestige: Math.round(clamp(prestige + rng.normal(0, 8), 1, 100)), isUser: false,
        });
      }
    });
  });

  // rivals: two teams in the same conference, chosen once and shared both ways
  for (const conf of conferences) {
    const ids = [...conf.teamIds];
    while (ids.length >= 2) {
      const a = ids.splice(rng.int(0, ids.length - 1), 1)[0];
      const b = ids.splice(rng.int(0, ids.length - 1), 1)[0];
      teams[a - 1].rivals.push(b);
      teams[b - 1].rivals.push(a);
    }
  }

  // The user's school
  let userTeamId = opts.teamId ?? 0;
  if (opts.start === 'climb' || !userTeamId) {
    // climb: one of the weakest Division III programs
    const d3 = teams.filter(t => t.divisionId === 3).sort((a, b) => a.prestige - b.prestige);
    userTeamId = (opts.start === 'climb' ? rng.pick(d3.slice(0, 15)) : teams[0]).id;
  }

  // The user's coach replaces that school's head coach
  const old = coaches.find(c => c.teamId === userTeamId && c.role === 'HC');
  if (old) old.teamId = null; // becomes a free agent coach
  const userCoach: Coach = {
    id: coachId++, teamId: userTeamId, first: opts.coach.first, last: opts.coach.last, age: opts.coach.age,
    hometown: opts.coach.hometown, role: 'HC', background: opts.coach.background, level: 1, xp: 0, prestige: 20, isUser: true,
  };
  coaches.push(userCoach);

  const lg: League = {
    version: SAVE_VERSION,
    id: `lg-${seed.toString(36)}-${Date.now().toString(36)}`,
    name: `${opts.coach.last} Dynasty`,
    seed,
    rngState: rng.state(),
    season: 2027,
    week: 0,
    phase: 'preseason',
    userTeamId,
    userCoachId: userCoach.id,
    settings: { ...DEFAULT_SETTINGS, careerMode: opts.careerMode },
    divisions, conferences, teams, players, coaches,
    nextIds: { player: playerId, coach: coachId, game: 1, staff: 1 },
    created: Date.now(),
    games: [], seasonStats: {}, polls: [], history: [], alumni: [], news: [],
    recruiting: emptyRecruiting(2028), practice: { focus: 'balanced', auto: true, autoSkill: true }, offStep: 0,
    staff: [], staffAuto: true, staffOffers: [], staffTalks: [],
    post: null, awards: [], drafts: [], portal: { entries: [], met: {}, log: [] }, nil: { budget: 0, spent: 0 }, customPlays: [],
    teamSeasons: {}, h2h: {}, records: { league: { g: {}, s: {}, c: {} }, teams: {} }, legends: [], coachNames: {}, achievements: [], tutorial: 0,
    academy: { teamId: userTeamId, level: 1, players: [], auto: true, log: [] },
    finance: emptyFinance(teams[userTeamId - 1]),
    job: undefined as unknown as Job,
  };
  setupProgram(lg, rng);
  lg.rngState = rng.state();
  return lg;
}

/** Staff, money and the job for a new league (or an old save being upgraded). */
export function setupProgram(lg: League, rng: Rng) {
  lg.nextIds.staff ??= 1;
  lg.staffAuto ??= true;
  lg.staffOffers ??= [];
  lg.staffTalks ??= [];
  lg.finance = emptyFinance(lg.teams[lg.userTeamId - 1]);
  lg.finance.auto = true;
  lg.job = emptyJob(lg);
  setupUserCoach(lg);
  generateStaffs(lg, rng);
}

/** Generate a league and set up its first season (schedule and preseason poll). */
export function newLeague(opts: NewGameOptions): League {
  const lg = generateLeague(opts);
  startSeason(lg);
  return lg;
}

/** Move the user's coach to a different school (used by the "pick any school" start screen). */
export function setUserTeam(lg: League, teamId: number): void {
  const me = lg.coaches.find(c => c.id === lg.userCoachId)!;
  const prevTeam = me.teamId;
  // put back a generic head coach at the school being left
  if (prevTeam != null) {
    const free = lg.coaches.find(c => c.teamId == null && c.role === 'HC' && !c.isUser);
    if (free) free.teamId = prevTeam;
  }
  const displaced = lg.coaches.find(c => c.teamId === teamId && c.role === 'HC' && !c.isUser);
  if (displaced) displaced.teamId = null;
  me.teamId = teamId;
  lg.userTeamId = teamId;
  // the old school keeps only its coordinators; the new one gets a full staff
  if (prevTeam != null && prevTeam !== teamId && lg.staff) {
    const rng = makeRng(lg.rngState ^ teamId);
    lg.staff = lg.staff.filter(s => s.teamId !== prevTeam || CPU_ROLES.includes(s.role));
    invalidateStaff();
    const t = lg.teams[teamId - 1], d = DIVISIONS[t.divisionId - 1];
    const q = 30 + (t.prestige - d.prestige[0]) / Math.max(1, d.prestige[1] - d.prestige[0]) * 40;
    for (const role of STAFF_ORDER) {
      for (let i = staffIn(lg, teamId, role).length; i < STAFF_ROLES[role].count; i++) lg.staff.push(genStaff(lg, rng, role, teamId, q + rng.normal(0, 6)));
    }
    invalidateStaff();
    fitPayroll(lg, teamId);
    lg.finance = emptyFinance(t);
    lg.finance.auto = true;
    lg.job = { ...emptyJob(lg), tree: lg.job?.tree ?? [] };
    if (lg.phase === 'preseason') seasonStartProgram(lg, rng);
    if (lg.nil) resetNil(lg);
    lg.rngState = rng.state();
  }
}
