// Every balance number lives here so the game can be tuned in one place.

export const SAVE_VERSION = 14;

import type { GamePlan } from '../engine/types';

/** Rating keys, in the order they are stored in Player.ratings. */
export const RATING_KEYS = [
  // Physical
  'spd', 'acc', 'agi', 'str', 'jmp', 'sta', 'inj',
  // Passing
  'thp', 'sac', 'mac', 'dac', 'tor', 'pkt', 'rls',
  // Ball carrier
  'car', 'vis', 'elu', 'btk', 'trk', 'jkm', 'spm',
  // Receiving
  'cth', 'srr', 'mrr', 'drr', 'rel', 'cit', 'spc',
  // Blocking
  'pbk', 'rbk', 'ibl', 'lbk',
  // Defense
  'tak', 'hpw', 'pur', 'prc', 'bsh', 'pmv', 'fmv', 'mcv', 'zcv', 'prs',
  // Kicking
  'kpw', 'kac', 'ppw', 'pac',
  // Mental
  'iq', 'awr', 'cmp', 'ldr', 'wrk', 'cch',
] as const;

export type RKey = (typeof RATING_KEYS)[number];

export const RATING_NAMES: Record<RKey, string> = {
  spd: 'Speed', acc: 'Acceleration', agi: 'Agility', str: 'Strength', jmp: 'Jumping', sta: 'Stamina', inj: 'Injury resistance',
  thp: 'Throw power', sac: 'Short accuracy', mac: 'Medium accuracy', dac: 'Deep accuracy', tor: 'Throw on the run', pkt: 'Pocket presence', rls: 'Release',
  car: 'Carrying', vis: 'Vision', elu: 'Elusiveness', btk: 'Break tackle', trk: 'Trucking', jkm: 'Juke', spm: 'Spin',
  cth: 'Catching', srr: 'Short routes', mrr: 'Medium routes', drr: 'Deep routes', rel: 'Release off line', cit: 'Catch in traffic', spc: 'Spectacular catch',
  pbk: 'Pass block', rbk: 'Run block', ibl: 'Impact block', lbk: 'Lead block',
  tak: 'Tackle', hpw: 'Hit power', pur: 'Pursuit', prc: 'Play recognition', bsh: 'Block shedding', pmv: 'Power rush', fmv: 'Finesse rush', mcv: 'Man coverage', zcv: 'Zone coverage', prs: 'Press',
  kpw: 'Kick power', kac: 'Kick accuracy', ppw: 'Punt power', pac: 'Punt accuracy',
  iq: 'Football IQ', awr: 'Awareness', cmp: 'Composure', ldr: 'Leadership', wrk: 'Work ethic', cch: 'Coachability',
};

export const RATING_GROUPS: { name: string; keys: RKey[] }[] = [
  { name: 'Physical', keys: ['spd', 'acc', 'agi', 'str', 'jmp', 'sta', 'inj'] },
  { name: 'Passing', keys: ['thp', 'sac', 'mac', 'dac', 'tor', 'pkt', 'rls'] },
  { name: 'Ball carrier', keys: ['car', 'vis', 'elu', 'btk', 'trk', 'jkm', 'spm'] },
  { name: 'Receiving', keys: ['cth', 'srr', 'mrr', 'drr', 'rel', 'cit', 'spc'] },
  { name: 'Blocking', keys: ['pbk', 'rbk', 'ibl', 'lbk'] },
  { name: 'Defense', keys: ['tak', 'hpw', 'pur', 'prc', 'bsh', 'pmv', 'fmv', 'mcv', 'zcv', 'prs'] },
  { name: 'Kicking', keys: ['kpw', 'kac', 'ppw', 'pac'] },
  { name: 'Mental', keys: ['iq', 'awr', 'cmp', 'ldr', 'wrk', 'cch'] },
];

export const POSITIONS = ['QB', 'RB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT', 'DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS', 'K', 'P'] as const;

/**
 * Overall (OVR) weights per position. OVR = weighted average of these ratings.
 * Ratings not listed don't count toward OVR (they still matter in the sim).
 */
export const OVR_WEIGHTS: Record<(typeof POSITIONS)[number], Partial<Record<RKey, number>>> = {
  QB: { thp: 3, sac: 3, mac: 3, dac: 2, tor: 1.5, pkt: 2, rls: 1, awr: 2, iq: 1.5, spd: 0.5, agi: 0.5 },
  RB: { spd: 2.5, acc: 2, agi: 1.5, car: 2, vis: 2, elu: 1.5, btk: 1.5, trk: 1, jkm: 1, cth: 0.5, awr: 0.5 },
  FB: { lbk: 3, rbk: 2, ibl: 1.5, str: 2, car: 1, trk: 1, cth: 0.5, awr: 1 },
  WR: { spd: 2.5, acc: 1, agi: 1, cth: 3, srr: 1.5, mrr: 1.5, drr: 1.5, rel: 1.5, cit: 1, spc: 0.5, jmp: 0.5 },
  TE: { cth: 2.5, rbk: 1.5, pbk: 1, srr: 1.5, mrr: 1, cit: 1.5, str: 1, spd: 1, rel: 0.5 },
  LT: { pbk: 3.5, rbk: 2, str: 2, agi: 1, awr: 1, ibl: 0.5 },
  LG: { rbk: 3, pbk: 2.5, str: 2.5, ibl: 1, awr: 1 },
  C: { rbk: 2.5, pbk: 2.5, str: 2, awr: 2, iq: 1 },
  RG: { rbk: 3, pbk: 2.5, str: 2.5, ibl: 1, awr: 1 },
  RT: { pbk: 3, rbk: 2.5, str: 2, agi: 1, awr: 1 },
  DE: { pmv: 2.5, fmv: 2.5, bsh: 2, spd: 1.5, str: 1.5, tak: 1.5, pur: 1, prc: 0.5 },
  DT: { bsh: 3, str: 3, pmv: 2, tak: 1.5, prc: 1, fmv: 0.5, pur: 0.5 },
  OLB: { tak: 2, pur: 2, spd: 1.5, prc: 1.5, bsh: 1, zcv: 1, mcv: 0.5, pmv: 0.5, fmv: 0.5, hpw: 0.5 },
  MLB: { tak: 3, prc: 2.5, pur: 2, bsh: 1.5, hpw: 1, zcv: 1, awr: 1, spd: 0.5 },
  CB: { mcv: 3, zcv: 2, spd: 2.5, prs: 1.5, agi: 1, acc: 1, prc: 1, cth: 0.5, jmp: 0.5, tak: 0.5 },
  FS: { zcv: 3, spd: 2, prc: 2, mcv: 1, tak: 1.5, pur: 1, cth: 0.5, hpw: 0.5 },
  SS: { zcv: 2, tak: 2, hpw: 1.5, prc: 2, spd: 1.5, mcv: 1, pur: 1, str: 0.5 },
  K: { kpw: 3, kac: 3.5, cmp: 1 },
  P: { ppw: 3, pac: 3, cmp: 0.5 },
};

/** Which rating groups a position is "good at"; used when generating players. */
export const POSITION_STRENGTHS: Record<(typeof POSITIONS)[number], RKey[]> = Object.fromEntries(
  Object.entries(OVR_WEIGHTS).map(([pos, w]) => [pos, Object.keys(w) as RKey[]]),
) as Record<(typeof POSITIONS)[number], RKey[]>;

/** Body size ranges per position: [height min, max (in)], [weight min, max (lb)] */
export const BODY: Record<(typeof POSITIONS)[number], [[number, number], [number, number]]> = {
  QB: [[72, 78], [200, 235]], RB: [[67, 73], [190, 225]], FB: [[71, 75], [235, 260]], WR: [[69, 77], [175, 215]],
  TE: [[75, 79], [235, 265]], LT: [[76, 80], [295, 330]], LG: [[74, 78], [300, 335]], C: [[73, 77], [290, 320]],
  RG: [[74, 78], [300, 335]], RT: [[76, 80], [295, 330]], DE: [[74, 79], [245, 280]], DT: [[73, 77], [285, 330]],
  OLB: [[72, 76], [220, 250]], MLB: [[72, 76], [230, 255]], CB: [[69, 74], [175, 200]], FS: [[70, 75], [190, 210]],
  SS: [[70, 75], [195, 220]], K: [[69, 75], [175, 210]], P: [[71, 76], [185, 220]],
};

/** How many of each position a full roster carries (sums to 85). Lower tiers scale it down. */
export const ROSTER_TEMPLATE: Record<(typeof POSITIONS)[number], number> = {
  QB: 4, RB: 5, FB: 2, WR: 10, TE: 4, LT: 3, LG: 3, C: 3, RG: 3, RT: 3,
  DE: 7, DT: 6, OLB: 7, MLB: 4, CB: 9, FS: 4, SS: 4, K: 2, P: 2,
};

export const DIVISIONS = [
  { tier: 1 as const, name: 'Division I', teams: 130, conferences: 10, rosterScale: 1, prestige: [25, 98], ratingMean: 56 },
  { tier: 2 as const, name: 'Division II', teams: 120, conferences: 10, rosterScale: 0.75, prestige: [10, 60], ratingMean: 52 },
  { tier: 3 as const, name: 'Division III', teams: 150, conferences: 12, rosterScale: 0.65, prestige: [1, 35], ratingMean: 45 },
];

/** Ratings for a position's key skills are drawn around this offset above the division mean. */
export const KEY_SKILL_BONUS = 4;
export const RATING_SD = 9;
/** Each class year adds this much to the mean (FR +0, SO +3, JR +6, SR +9). */
export const YEAR_BONUS = 3;
/** Team prestige shifts a team's player ratings by (prestige - 50) * this. */
export const PRESTIGE_RATING_EFFECT = 0.24;

export const DEV_SPEEDS = ['Slow', 'Normal', 'Fast', 'Elite'] as const;
export const DEV_WEIGHTS = [0.25, 0.5, 0.2, 0.05];
export const PERSONALITIES = ['Leader', 'Team player', 'Diva', 'Hothead', 'Grinder'] as const;
export const PERSONALITY_WEIGHTS = [0.12, 0.5, 0.1, 0.08, 0.2];

export const OFF_SCHEMES = ['Air Raid', 'Spread Option', 'Pro Style', 'West Coast', 'Power Run', 'Pistol', 'Flexbone', 'RPO'] as const;
export const DEF_SCHEMES = ['4-3', '3-4', 'Nickel', '3-3-5', '46', 'Tampa 2'] as const;

export const COACH_BACKGROUNDS = {
  Recruiter: '+15% weekly recruiting points, recruits trust you faster',
  'Play caller': 'Better in-game coordinator suggestions, faster play installs',
  Motivator: 'Higher team morale, better composure in close games',
  'Program builder': 'Cheaper facility upgrades, boosters give more',
} as const;

export const DEFAULT_SETTINGS = {
  careerMode: 'coach' as const,
  realism: 70,
  injuries: 60,
  nil: true,
  portal: true,
  playoffSize: 12 as const,
  sound: true,
  music: true,
  gameMode: 'key' as const,
};

/* ---------------- Milestone 2: season loop ---------------- */


/** Season stat columns, in the order they are stored. */
export const STAT_KEYS = [
  'gp',
  'cmp', 'att', 'pyd', 'ptd', 'int', 'sck',          // passing (sck = sacks taken)
  'ratt', 'ryd', 'rtd', 'fum',                        // rushing
  'tgt', 'rec', 'recyd', 'rectd',                     // receiving
  'tkl', 'tfl', 'dsk', 'dint', 'pbu', 'ff',           // defense
  'fgm', 'fga', 'xpm', 'xpa', 'fglng',                // kicking
  'pnt', 'pntyd',                                     // punting
] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const STAT_NAMES: Record<StatKey, string> = {
  gp: 'Games', cmp: 'Completions', att: 'Pass attempts', pyd: 'Passing yards', ptd: 'Passing TD', int: 'Interceptions thrown', sck: 'Sacks taken',
  ratt: 'Rushes', ryd: 'Rushing yards', rtd: 'Rushing TD', fum: 'Fumbles lost',
  tgt: 'Targets', rec: 'Receptions', recyd: 'Receiving yards', rectd: 'Receiving TD',
  tkl: 'Tackles', tfl: 'Tackles for loss', dsk: 'Sacks', dint: 'Interceptions', pbu: 'Pass breakups', ff: 'Forced fumbles',
  fgm: 'FG made', fga: 'FG attempts', xpm: 'XP made', xpa: 'XP attempts', fglng: 'Longest FG',
  pnt: 'Punts', pntyd: 'Punt yards',
};

export const SEASON = {
  regularWeeks: 13,          // 12 games + 1 bye
  games: 12,
  confGames: 8,
  champWeek: 14,
  pollSize: 25,
};

/** Share of plays that are passes, by offensive scheme. */
export const PASS_RATE: Record<string, number> = {
  'Air Raid': 0.64, 'Spread Option': 0.48, 'Pro Style': 0.52, 'West Coast': 0.56, 'Power Run': 0.4, Pistol: 0.5, Flexbone: 0.28, RPO: 0.5,
};

/**
 * Blowouts: once a team leads by more than `from` points it rests starters and plays it safe, and the
 * trailing team plays loose. Each extra point of lead costs the leader (and gives the trailer) `perPoint`
 * rating points, up to `max`. From the third quarter on, neither side hurries and the clock keeps running.
 */
export const BLOWOUT = { from: 17, perPoint: 0.5, max: 10 };

export const SIM = {
  possessions: 12,          // per team per game, before randomness
  possessionsSd: 1.3,
  homeEdge: 2.5,            // rating points added to the home team
  /** drive outcome base rates for evenly matched teams */
  tdRate: 0.29,
  fgTryRate: 0.16,
  toRate: 0.1,
  /** how strongly a 10-point rating edge shifts drive outcomes (logit units) */
  edge: 0.65,
  /** random swing per game in rating points: realistic setting uses the low end, arcade the high end */
  gameNoise: [3, 5.5] as [number, number],
  /** arcade adds this much to the TD rate (more big plays) */
  arcadeTdBoost: 0.06,
};

/** Rating points gained per offseason by development speed (before the potential cap). */
export const DEV_GAIN = { Slow: 1.5, Normal: 3.5, Fast: 5.5, Elite: 8 } as const;

/** Prestige movement per season: wins above .500, titles, and drift back toward the division average. */
export const PRESTIGE = { perWinAbove500: 0.9, confTitle: 3, no1: 6, drift: 0.06 };

/** How much the preseason opinion (prestige + roster) still counts in the poll, fading by week. */
export const POLL = { preseasonWeight: 1, fadePerWeek: 0.08, marginCap: 21 };

/* ---------------- Milestone 3: play-by-play engine ---------------- */

export const GAME_MODES = {
  instant: 'Instant: results only, no game screen',
  quick: 'Auto play: watch every play while the coordinators call them',
  key: 'Key moments: you call plays on big downs, late in halves and in the red zone',
  full: 'Full control: you call every play on offense and defense',
} as const;
export type GameMode = keyof typeof GAME_MODES;

export const PBP = {
  quarterSecs: 900,
  timeouts: 3,
  /** seconds a running clock loses between snaps (normal, hurry-up, milking) */
  runoff: { normal: 34, hurry: 9, milk: 40 },
  playSecs: [5, 8] as [number, number],
  /** college clock stops briefly after a first down */
  firstDownStop: 6,
  /** share of the quick sim's game-to-game swing used by the play-by-play engine (balance pass) */
  formShare: 1.3,
  /** how strongly the receiver-against-cover-man matchup moves completions */
  matchup: 0.6,
  run: { base: 3.4, perPoint: 0.1, sd: 3.6, boxEffect: 0.75, breakaway: 0.08, fumble: 0.011, rb2Share: 0.33 },
  pass: {
    base: { screen: 0.74, quick: 0.64, short: 0.57, medium: 0.47, deep: 0.32, pa_short: 0.6, pa_deep: 0.35 } as Record<string, number>,
    int: { screen: 0.008, quick: 0.018, short: 0.022, medium: 0.03, deep: 0.045, pa_short: 0.02, pa_deep: 0.04 } as Record<string, number>,
    yac: { screen: 4.5, quick: 2.6, short: 2.8, medium: 2.2, deep: 3, pa_short: 3.2, pa_deep: 3 } as Record<string, number>,
    pressureBase: 0.2, pressurePerRusher: 0.09, sackShare: 0.33, scramble: 0.1,
  },
  penaltyRate: 0.045,
  kick: { touchback: 0.55, returnMean: 22, returnTd: 0.006, onside: 0.12 },
  punt: { returnMean: 7, block: 0.006 },
  twoPoint: 0.45,
  /** points a team must trail by (or less) before it starts hurrying late */
  hurryInside: 1200,
};

/** Rivalry games: fan base change now, job security change at the end of the season. */
export const RIVALRY = { fans: 1, securityWin: 3, securityLoss: 2 };

/* ---------------- weekly game plan ---------------- */

/** A plan that changes nothing. */
export const PLAN_DEFAULT: GamePlan = { attack: 'balanced', focus: 'balanced', tempo: 'normal', fourth: 'normal', featured: [] };

export const GAME_PLAN = {
  /** added to the coordinator's chance of a pass */
  attackPass: { run: -0.12, balanced: 0, pass: 0.1 },
  /** seconds added to the running clock between snaps */
  tempoRunoff: { slow: 5, normal: 0, fast: -10 },
  /** how much more often the defense makes each call */
  focusCalls: {
    balanced: {}, run: { runstop: 2.2, cover1: 1.1, cover4: 0.6, cover2: 0.7 }, pass: { cover2: 1.4, cover4: 1.7, runstop: 0.35 },
    blitz: { firezone: 2.4, cover0: 2.2, cover2: 0.7 },
  } as Record<GamePlan['focus'], Record<string, number>>,
  /** bold 4th downs: go for it with this many yards to go or fewer, from this yard line on */
  boldDist: 3, boldFrom: 45,
  featuredMax: 3,
  /** the coordinator calls a featured play this many times as often */
  featuredWeight: 2.2,
  /** a featured play's practice edge fades to nothing after this many calls in a game */
  featuredFresh: 10,
  /** one step of preparation: yards on a run, completion chance on a pass; a fresh featured play is worth this many steps */
  runStep: 0.35, compStep: 0.025, featuredSteps: 1,
  /** how clear a mismatch has to be before a staff leans on it (standard deviations) */
  staff: { lean: 0.6, focus: 0.45, rateWeight: 4, tempo: 3 },
};

/* ---------------- Milestone 4: program management ---------------- */

/** Five recruiting regions; a recruit likes schools close to home. */
export const REGIONS: Record<string, string[]> = {
  West: ['CA', 'OR', 'WA', 'NV', 'ID', 'MT', 'WY', 'UT', 'CO'],
  Southwest: ['AZ', 'NM', 'TX', 'OK', 'KS', 'NE'],
  Midwest: ['ND', 'SD', 'MN', 'IA', 'MO', 'WI', 'IL', 'IN', 'MI', 'OH'],
  Southeast: ['AR', 'LA', 'MS', 'AL', 'GA', 'FL', 'SC', 'NC', 'TN', 'KY', 'VA', 'WV'],
  Northeast: ['PA', 'NY', 'NJ', 'MD', 'DE', 'CT', 'RI', 'MA', 'VT', 'NH', 'ME'],
};

/** What recruits care about (each recruit weights these differently). */
export const MOTIVES = ['Program prestige', 'Close to home', 'Playing time', 'Title contender', 'Facilities', 'Head coach'] as const;

export const RECRUIT = {
  /** prospects in each high school class, by star rating (rank order) */
  stars: [[5, 32], [4, 340], [3, 1250], [2, 1550], [1, 900]] as [number, number][],
  /** rating mean used to generate a class (before talent noise) */
  classMean: 47.5,
  classSd: 6.5,
  /** star value when ranking classes */
  classPoints: { 5: 60, 4: 35, 3: 18, 2: 8, 1: 3 } as Record<number, number>,
  /** each later recruit in a class counts this much of the one before (balance pass) */
  classDecay: 0.9,
  /** schools that show early interest in each prospect */
  suitors: [5, 9] as [number, number],
  /** weekly recruiting points: base + per prestige point; scouting hours: base + per film-room level */
  points: { base: 80, perPrestige: 0.6, recruiterBonus: 0.15 },
  hours: { base: 30, perFilm: 2 },
  boardSize: 40,
  /** user actions: point cost and interest gained (before the recruit's fit with your school) */
  actions: {
    call: { cost: 4, gain: 4, label: 'Phone call' },
    coach: { cost: 12, gain: 10, label: 'Position coach visit' },
    hc: { cost: 25, gain: 15, label: 'Head coach home visit' },
    offer: { cost: 0, gain: 10, label: 'Offer scholarship' },
    visit: { cost: 10, gain: 0, label: 'Campus visit' },
  } as Record<string, { cost: number; gain: number; label: string }>,
  scoutHours: 5,
  /** interest gain from a campus visit at a home game */
  visitWin: 12, visitLoss: 4,
  /** weekly effort by a computer-run school (scaled by prestige and fit) */
  cpuBase: 4, cpuPerPrestige: 1 / 20,
  /** extra early suitors per star above 3 (balance pass: elite programs fight for elite recruits) */
  eliteSuitors: 3,
  /** computer schools keep chasing 4- and 5-star recruits up to this many past their needs */
  cpuOversign: 5,
  /** interest points per point of fit when comparing schools (breaks ties at the 100 cap) */
  fitTiebreak: 6,
  /** each blue-chip commit (4-star 1, 5-star 2) slows interest from the next blue-chip by this share */
  spotlight: 0.2,
  /** each 5-star already on the roster slows interest from a new 5-star by this share */
  spotlightFive: 0.08,
  /** the staff auto-recruiter is solid but not as sharp as doing it yourself: it saves this share of points (balance pass) */
  autoReserve: 0.25,
  /** a recruit commits once a school that offered him leads with this much interest */
  commitAt: 50, commitLead: 7, commitFromWeek: 4,
  decommitGap: 12, decommitChance: 0.2,
  classMin: 12, classMax: 28, rosterMax: 85,
};

export const DEVELOP = {
  /** XP needed for the next level: base + per level */
  xpBase: 100, xpPerLevel: 25,
  skillPerLevel: 4,
  practiceXp: 8,
  gameXp: 12,
  /** multipliers by class year and development speed */
  yearMult: { FR: 1.25, SO: 1.1, JR: 1, SR: 0.8 } as Record<string, number>,
  devMult: { Slow: 0.7, Normal: 1, Fast: 1.3, Elite: 1.6 } as Record<string, number>,
  /** share of the old offseason growth that training camp still gives */
  campShare: 0.75,
  focusXp: 1.3, focusChance: 0.12,
  /** computer schools practice without a focus but still get some of its benefit (balance pass) */
  cpuPracticeXp: 1.15,
  /** a player who plays this many games or fewer keeps his redshirt year */
  redshirtGames: 4,
  /** juniors this good may leave early for the pros */
  draftOvr: 80, draftChance: 0.5,
};

/** Weekly practice focus options for your team. */
export const PRACTICE: Record<string, { name: string; desc: string; positions: string[]; ratings: RKey[] }> = {
  balanced: { name: 'Balanced', desc: 'A bit of everything. Normal XP for the whole roster.', positions: [], ratings: [] },
  passing: { name: 'Passing game', desc: 'Quarterbacks, receivers and tight ends work on accuracy and routes.', positions: ['QB', 'WR', 'TE'], ratings: ['sac', 'mac', 'dac', 'srr', 'mrr', 'drr', 'cth'] },
  running: { name: 'Run game', desc: 'Backs and linemen work on run blocking, vision and breaking tackles.', positions: ['RB', 'FB', 'LT', 'LG', 'C', 'RG', 'RT'], ratings: ['rbk', 'lbk', 'vis', 'btk', 'car'] },
  protection: { name: 'Pass protection', desc: 'Linemen and the quarterback work on keeping the pocket clean.', positions: ['LT', 'LG', 'C', 'RG', 'RT', 'QB'], ratings: ['pbk', 'pkt', 'str'] },
  passrush: { name: 'Pass rush', desc: 'Defensive line and outside linebackers work on rush moves.', positions: ['DE', 'DT', 'OLB'], ratings: ['pmv', 'fmv', 'bsh'] },
  coverage: { name: 'Coverage', desc: 'Defensive backs and linebackers work on man and zone coverage.', positions: ['CB', 'FS', 'SS', 'MLB', 'OLB'], ratings: ['mcv', 'zcv', 'prs', 'prc'] },
  tackling: { name: 'Tackling', desc: 'The whole defense works on tackling and pursuit.', positions: ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'], ratings: ['tak', 'pur', 'hpw'] },
  ballsecurity: { name: 'Ball security', desc: 'Ball carriers and receivers work on holding on to the ball.', positions: ['RB', 'FB', 'WR', 'TE', 'QB'], ratings: ['car', 'cth', 'cit'] },
  kicking: { name: 'Special teams', desc: 'Kickers and punters get extra reps.', positions: ['K', 'P'], ratings: ['kpw', 'kac', 'ppw', 'pac'] },
};

/* ---------------- Milestone 5: staff, facilities, money and job security ---------------- */

export type StaffRole = 'OC' | 'DC' | 'STC' | 'RC' | 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'DB' | 'GA' | 'STR' | 'NUT' | 'ACA' | 'PER' | 'VID' | 'NIL';

export interface PerkDef { id: string; name: string; desc: string }
export interface RoleDef {
  name: string;
  group: 'coord' | 'position' | 'support';
  /** how many of this role a staff can have */
  count: number;
  /** the ratings that matter for the role (shown first) */
  keys: ('call' | 'dev' | 'rec' | 'scout' | 'mot')[];
  effect: string;
  /** positions a position coach develops and recruits */
  positions?: string[];
  /** yearly salary range at a top-division school */
  salary: [number, number];
  perks: PerkDef[];
}

const recruitPitch = { id: 'pitch', name: 'Recruiting Pitch', desc: '+8% recruiting interest at his positions per rank' };
const devFactory = { id: 'factory', name: 'Development Factory', desc: '+8% XP for his position group per rank' };

export const STAFF_ROLES: Record<StaffRole, RoleDef> = {
  OC: { name: 'Offensive coordinator', group: 'coord', count: 1, keys: ['call', 'dev'], effect: 'Calls the offense and lifts offensive play. Helps offensive players develop.', salary: [600_000, 2_500_000],
    perks: [{ id: 'tempo', name: 'Tempo Master', desc: '+0.6 offense rating in games per rank' }, { id: 'guru', name: 'Offensive Guru', desc: '+5% XP for every offensive player per rank' }, recruitPitch], positions: ['QB', 'RB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'] },
  DC: { name: 'Defensive coordinator', group: 'coord', count: 1, keys: ['call', 'dev'], effect: 'Calls the defense and lifts defensive play. Helps defensive players develop.', salary: [600_000, 2_500_000],
    perks: [{ id: 'blitz', name: 'Blitz Package', desc: '+0.6 defense rating in games per rank' }, { id: 'guru', name: 'Defensive Guru', desc: '+5% XP for every defensive player per rank' }, recruitPitch], positions: ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'] },
  STC: { name: 'Special teams coordinator', group: 'coord', count: 1, keys: ['call', 'dev'], effect: 'Field goals, punts and kickoffs.', salary: [250_000, 900_000],
    perks: [{ id: 'leg', name: 'Leg Day', desc: '+2% field goal accuracy per rank' }, devFactory], positions: ['K', 'P'] },
  RC: { name: 'Recruiting coordinator', group: 'coord', count: 1, keys: ['rec', 'scout'], effect: 'Extra weekly recruiting points.', salary: [200_000, 800_000],
    perks: [{ id: 'pipeline', name: 'Pipeline', desc: '+5% weekly recruiting points per rank' }, { id: 'closer', name: 'Closer', desc: '+5% recruiting interest for every target per rank' }] },
  QB: { name: 'Quarterbacks coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits quarterbacks.', positions: ['QB'], salary: [150_000, 700_000], perks: [devFactory, recruitPitch] },
  RB: { name: 'Running backs coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits running backs and fullbacks.', positions: ['RB', 'FB'], salary: [120_000, 500_000], perks: [devFactory, recruitPitch] },
  WR: { name: 'Receivers coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits wide receivers.', positions: ['WR'], salary: [120_000, 550_000], perks: [devFactory, recruitPitch] },
  TE: { name: 'Tight ends coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits tight ends.', positions: ['TE'], salary: [100_000, 450_000], perks: [devFactory, recruitPitch] },
  OL: { name: 'Offensive line coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits offensive linemen.', positions: ['LT', 'LG', 'C', 'RG', 'RT'], salary: [150_000, 700_000], perks: [devFactory, recruitPitch] },
  DL: { name: 'Defensive line coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits defensive linemen.', positions: ['DE', 'DT'], salary: [150_000, 650_000], perks: [devFactory, recruitPitch] },
  LB: { name: 'Linebackers coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits linebackers.', positions: ['OLB', 'MLB'], salary: [120_000, 550_000], perks: [devFactory, recruitPitch] },
  DB: { name: 'Defensive backs coach', group: 'position', count: 1, keys: ['dev', 'rec'], effect: 'Develops and recruits cornerbacks and safeties.', positions: ['CB', 'FS', 'SS'], salary: [150_000, 650_000], perks: [devFactory, recruitPitch] },
  GA: { name: 'Graduate assistant / analyst', group: 'support', count: 2, keys: ['scout', 'call'], effect: 'Film work: extra scouting hours. Future coaches.', salary: [30_000, 90_000], perks: [{ id: 'film', name: 'Film Grinder', desc: '+2 scouting hours a week per rank' }] },
  STR: { name: 'Strength and conditioning coach', group: 'support', count: 1, keys: ['dev', 'mot'], effect: 'Bigger gains at training camp.', salary: [150_000, 700_000], perks: [{ id: 'camp', name: 'Speed Camp', desc: '+6% training camp gains per rank' }] },
  NUT: { name: 'Nutritionist', group: 'support', count: 1, keys: ['dev', 'mot'], effect: 'Better camp gains and recovery (more XP).', salary: [70_000, 250_000], perks: [{ id: 'meal', name: 'Meal Plan', desc: '+4% XP and camp gains per rank' }] },
  ACA: { name: 'Academic advisor', group: 'support', count: 1, keys: ['mot', 'dev'], effect: 'Graduation rate: a little program prestige every year.', salary: [60_000, 180_000], perks: [{ id: 'honor', name: 'Honor Roll', desc: '+0.3 program prestige a year per rank' }] },
  PER: { name: 'Director of player personnel', group: 'support', count: 1, keys: ['scout', 'rec'], effect: 'Extra scouting hours.', salary: [90_000, 350_000], perks: [{ id: 'eye', name: 'Eye for Talent', desc: '+3 scouting hours a week per rank' }] },
  VID: { name: 'Video and analytics director', group: 'support', count: 1, keys: ['scout', 'call'], effect: 'Opponent tendency reports: small edge on both sides of the ball.', salary: [70_000, 300_000], perks: [{ id: 'tendency', name: 'Tendency Reports', desc: '+0.4 offense and defense rating in games per rank' }] },
  NIL: { name: 'NIL / collective director', group: 'support', count: 1, keys: ['rec', 'mot'], effect: 'A bigger NIL budget from your collective each year.', salary: [80_000, 300_000], perks: [{ id: 'collective', name: 'Deep Pockets', desc: '+5% NIL budget per rank' }] },
};
export const STAFF_ORDER = Object.keys(STAFF_ROLES) as StaffRole[];
/** roles every computer-run school fills (the rest count as average for them) */
export const CPU_ROLES: StaffRole[] = ['OC', 'DC', 'STC', 'RC'];

/** Parity: keeps a long-running dynasty (yours or the computer's) from winning nearly every title on autopilot. */
export const PARITY = {
  /** computer coordinators earn this share of the season XP your staff would earn with the same record */
  cpuStaffXp: 1,
  /** computer head coaches get Tactician-like game-day help: rank = level / this, capped */
  cpuTacticianPerLevel: 3, cpuTacticianMax: 3,
  /** everyone's best shot: opponents play harder against the defending national champion and the No. 1 team,
   *  shown as this many rating points off the target team */
  targetDefending: 2, targetNo1: 1.5,
  /** computer schools have no position coaches, so their recruiting gets this stand-in boost at 100 prestige (long-run checkup: your full staff recruits about 1.7x, theirs about 1.2x) */
  cpuPositionStaff: 0.6,
  /** computer head coaches earn this share of the season XP a user coach would (they level up and buy perks; long-run checkup) */
  cpuCoachXp: 1,
};

export const STAFF = {
  /** staff XP for the next level: base + per level */
  xpBase: 120, xpPerLevel: 60,
  xpWin: 25, xpLoss: 8, xpCommit: 15, xpWeek: 6, xpTitle: 80,
  maxPerkRank: 3,
  /** division salary scale */
  salaryScale: [1, 0.17, 0.03],
  marketPerRole: 5,
  retireAge: 68,
  /** a coordinator this good may be hired away as a head coach */
  poachLevel: 5,
  /** share of the remaining contract paid when you fire someone */
  buyout: 0.5,
};

/** Facility effects and costs. Costs are a share of the school's yearly budget. */
export const FACILITY_INFO: Record<string, { name: string; effect: string }> = {
  stadium: { name: 'Stadium', effect: 'Home-field edge, ticket revenue, recruit appeal' },
  practice: { name: 'Practice facility', effect: 'Practice XP for the whole roster' },
  weightRoom: { name: 'Weight room', effect: 'Training camp gains' },
  training: { name: 'Training room', effect: 'Player recovery: injured players heal faster, and more XP from practice' },
  film: { name: 'Film room', effect: 'Scouting hours each week' },
  locker: { name: 'Locker room', effect: 'Recruit appeal' },
  academic: { name: 'Academic center', effect: 'Program prestige each year (graduation rate)' },
  nutrition: { name: 'Nutrition center', effect: 'Training camp gains' },
  recruitingLounge: { name: 'Recruiting lounge', effect: 'Campus visit boost and recruit appeal' },
  dorms: { name: 'Dorms', effect: 'Recruit appeal' },
};
export const FACILITY = { costShare: 0.02, costExp: 1.2, weeksBase: 2, programBuilderDiscount: 0.08, maxLevel: 10, cpuDriftChance: 0.9, cpuDriftPicks: 2 };

/** Money, all as shares of the school's yearly athletic budget so every division balances. */
export const FINANCE = {
  /** a full season of home ticket sales at a sold-out stadium */
  tickets: 0.36,
  /** conference TV payout for the season, scaled by the conference's deal */
  tv: 0.3,
  merch: 0.08,
  /** donors give at the end of the season, more after winning */
  donors: 0.2,
  confTitleBonus: 0.05, top10Bonus: 0.05, no1Bonus: 0.08,
  /** yearly expenses */
  scholarships: 0.09, upkeepPerLevel: 0.001, operations: 0.46,
  /** the university covers part of the athletic department's costs, more for smaller programs (share of budget x (1 - prestige/100)), paid weekly in season */
  universitySupport: 0.2,
  /** losing more than this share of the budget in a season counts against job security (when the program is also in the red) */
  deficitLossShare: 0.03,
  /** the university takes most of any cash above this share of the budget at season's end (balance pass) */
  cashCapShare: 0.5, sweepShare: 0.75,
  /** recruiting travel per recruiting point spent */
  recruitingPerPoint: 0.00002,
  hcSalaryShare: 0.06,
  startingCashShare: 0.15,
  /** the staff salary pool */
  staffPool: 0.2,
};

/** Head coach perks: earned with coach levels (one point per level). */
export const HC_PERKS: Record<string, { name: string; desc: string }> = {
  recruiter: { name: 'Silver Tongue', desc: '+5% weekly recruiting points per rank' },
  motivator: { name: 'Players\' Coach', desc: '+5% XP for every player per rank' },
  tactician: { name: 'Game Planner', desc: '+0.5 offense and defense rating in games per rank' },
  programBuilder: { name: 'Fundraiser', desc: '8% cheaper facility upgrades and +5% donations per rank' },
  closer: { name: 'Closer', desc: '+4% interest from every recruiting action per rank' },
  scout: { name: 'Talent Eye', desc: '+3 scouting hours a week per rank' },
  portalPro: { name: 'Portal Pro', desc: 'Transfers like your school more (+3 appeal per rank)' },
  culture: { name: 'Culture Builder', desc: '8% less chance your players transfer and +4% retention meetings per rank' },
  negotiator: { name: 'Negotiator', desc: 'NIL deals cost 6% less per rank' },
  mentor: { name: 'Mentor', desc: 'Your assistants earn 10% more XP per rank' },
  media: { name: 'Media Darling', desc: '+1 job security every season per rank' },
};
export const HC_BACKGROUND_PERK: Record<string, string> = { Recruiter: 'recruiter', Motivator: 'motivator', 'Play caller': 'tactician', 'Program builder': 'programBuilder' };
export const COACH = {
  xpWin: 30, xpLoss: 10, xpSeason: 60, xpGoal: 80, xpTitle: 120, xpBase: 150, xpPerLevel: 50, maxPerkRank: 5,
  /** perk points for each coach level, and a bonus point for each conference title */
  pointsPerLevel: 2, pointsPerTitle: 1,
  /** points it costs to reach each rank (rank 1 first) and the coach level each rank needs */
  rankCost: [1, 1, 2, 2, 3], rankLevel: [1, 1, 5, 10, 18],
};

/** Extra money: rewards for meeting the season goal, yearly booster club dues and grants, and random gifts during the season.
 *  All amounts are shares of the school's yearly budget. */
export const DONATIONS = {
  /** paid by the booster club when the season goal is met, by goal type */
  goalReward: { wins: 0.03, class: 0.03, conf: 0.05, rank: 0.05, champ: 0.08 } as Record<string, number>,
  /** booster club dues each year, scaled by fan base (0-100) and fan confidence (0-100) */
  boosterClub: 0.025,
  /** academic grant each year for each academic center level */
  grantPerAcademicLevel: 0.002,
  /** sports medicine research grant each year once the training room reaches this level */
  medGrantLevel: 6, medGrant: 0.008,
  /** chance of a random gift each regular-season week, plus extra after a win and after beating a rival */
  eventChance: 0.1, winBonus: 0.05, rivalBonus: 0.35,
};

/** Random gifts. {a} is replaced by the amount. lo/hi: share of budget. when: only after a win / a rival win. */
export const DONATION_EVENTS: { text: string; cat: string; lo: number; hi: number; weight: number; when?: 'win' | 'rival'; minPrestige?: number }[] = [
  { text: 'An alum who played here years ago sent a {a} gift.', cat: 'Donors', lo: 0.004, hi: 0.012, weight: 5 },
  { text: 'An anonymous donor gave the program {a}.', cat: 'Donors', lo: 0.003, hi: 0.015, weight: 4 },
  { text: 'A longtime season-ticket holder left the program {a} in their will.', cat: 'Donors', lo: 0.008, hi: 0.025, weight: 2 },
  { text: 'A former player now in the pros donated {a}.', cat: 'Donors', lo: 0.01, hi: 0.03, weight: 1, minPrestige: 50 },
  { text: 'A local car dealership signed a {a} sponsorship.', cat: 'Sponsors', lo: 0.004, hi: 0.01, weight: 4 },
  { text: 'A tech company paid {a} to put its name on the scoreboard.', cat: 'Sponsors', lo: 0.015, hi: 0.035, weight: 1, minPrestige: 40 },
  { text: 'A naming-rights deal for the practice field brought in {a}.', cat: 'Sponsors', lo: 0.025, hi: 0.05, weight: 1, minPrestige: 55 },
  { text: 'The booster club golf outing raised {a}.', cat: 'Booster club', lo: 0.003, hi: 0.008, weight: 4 },
  { text: 'A booster club auction raised {a}.', cat: 'Booster club', lo: 0.004, hi: 0.01, weight: 3 },
  { text: 'A state grant for student-athlete tutoring: {a}.', cat: 'Grants', lo: 0.003, hi: 0.01, weight: 3 },
  { text: 'A community foundation grant for youth football camps: {a}.', cat: 'Grants', lo: 0.002, hi: 0.006, weight: 3 },
  { text: 'Students raised {a} online after the big win.', cat: 'Donors', lo: 0.002, hi: 0.006, weight: 4, when: 'win' },
  { text: 'Happy fans sent {a} in gifts after the rivalry win.', cat: 'Donors', lo: 0.008, hi: 0.02, weight: 6, when: 'rival' },
];

/** The head coach's own money: part of each paycheck goes into a personal wallet. */
export const COACH_LIFE = { saveShare: 0.4, autoCushion: 0.1, tradeIn: 0.3, donatePrestigePer10Pct: 1, donateSecurityPer10Pct: 1 };

/** Things the coach can buy. Cost is a share of his yearly salary, so it fits every division.
 *  prestige: coaching prestige gained when bought (upgrading pays only the difference).
 *  While owned: recruit (+share of weekly recruiting points), donors (+share of donations), security (+job security each review), xp (+share of coach XP). */
export interface LifeTier { name: string; cost: number; prestige: number; recruit?: number; donors?: number; security?: number; xp?: number }
export const COACH_ITEMS: Record<string, { name: string; desc: string; tiers: LifeTier[] }> = {
  car: { name: 'Car', desc: 'Pulling up to a recruit\'s house in style helps a little.', tiers: [
    { name: 'Pickup truck', cost: 0.1, prestige: 1, recruit: 0.01 },
    { name: 'Luxury sedan', cost: 0.3, prestige: 2, recruit: 0.02 },
    { name: 'Sports car', cost: 0.7, prestige: 3, recruit: 0.03 },
    { name: 'Supercar', cost: 1.5, prestige: 5, recruit: 0.04 } ] },
  house: { name: 'House', desc: 'Putting down roots shows the school you\'re staying.', tiers: [
    { name: 'Condo', cost: 0.4, prestige: 1, security: 1 },
    { name: 'Family home', cost: 1, prestige: 3, security: 2 },
    { name: 'Lake house', cost: 2.2, prestige: 5, security: 3 },
    { name: 'Mansion', cost: 4.5, prestige: 8, security: 4 } ] },
  watch: { name: 'Watch', desc: 'Pure status.', tiers: [
    { name: 'Steel watch', cost: 0.05, prestige: 1 },
    { name: 'Gold watch', cost: 0.2, prestige: 2 },
    { name: 'Diamond watch', cost: 0.6, prestige: 4 } ] },
  wardrobe: { name: 'Wardrobe', desc: 'Looking sharp at press conferences keeps the boss happy.', tiers: [
    { name: 'Nice suits', cost: 0.05, prestige: 1, security: 1 },
    { name: 'Tailored suits', cost: 0.15, prestige: 2, security: 1 },
    { name: 'Designer closet', cost: 0.4, prestige: 3, security: 2 } ] },
  club: { name: 'Country club', desc: 'Golf with boosters means bigger donations.', tiers: [
    { name: 'Golf membership', cost: 0.15, prestige: 1, donors: 0.03 },
    { name: 'Country club', cost: 0.45, prestige: 2, donors: 0.06 },
    { name: 'Private club', cost: 1.1, prestige: 3, donors: 0.1 } ] },
  charity: { name: 'Charity foundation', desc: 'Giving back raises your name and recruits notice.', tiers: [
    { name: 'Youth football camp', cost: 0.2, prestige: 2, recruit: 0.02 },
    { name: 'Community foundation', cost: 0.6, prestige: 4, recruit: 0.03 },
    { name: 'Statewide foundation', cost: 1.5, prestige: 7, recruit: 0.05 } ] },
  plane: { name: 'Private plane', desc: 'More time on the recruiting trail.', tiers: [
    { name: 'Plane share', cost: 1.2, prestige: 2, recruit: 0.04 },
    { name: 'Private jet', cost: 3.5, prestige: 4, recruit: 0.08 } ] },
  library: { name: 'Coaching library', desc: 'Film, books and clinics make you a better coach.', tiers: [
    { name: 'Film and books', cost: 0.05, prestige: 0, xp: 0.05 },
    { name: 'Analytics software', cost: 0.2, prestige: 1, xp: 0.1 },
    { name: 'Personal analyst', cost: 0.5, prestige: 1, xp: 0.15 } ] },
};

/** One-season boosts, bought again each season. */
export const COACH_BOOSTS: Record<string, { name: string; desc: string; cost: number; recruit?: number; security?: number; xp?: number }> = {
  clinic: { name: 'Coaching clinic tour', desc: '+25% coach XP this season', cost: 0.08, xp: 0.25 },
  media: { name: 'Media training', desc: '+3 job security at the end of the season', cost: 0.06, security: 3 },
  dinners: { name: 'Recruiting dinners', desc: '+6% recruiting points this season', cost: 0.12, recruit: 0.06 },
};

/** Moving up a division. Index = the division you are moving INTO (0 = Division I, 1 = Division II).
 *  years: seasons in your current division that count; winPct: combined record needed over them;
 *  titles: conference titles needed in those seasons; prestige / stadium / facilities: minimum school prestige,
 *  stadium level and average facility level; divisionFee / conferenceFee: share of your CURRENT budget paid up front. */
export const MOVE_UP = {
  rules: [
    { years: 4, winPct: 0.7, titles: 2, prestige: 40, stadium: 6, facilities: 5, divisionFee: 0.5, conferenceFee: 0.25 },
    { years: 4, winPct: 0.7, titles: 1, prestige: 25, stadium: 4, facilities: 3, divisionFee: 0.5, conferenceFee: 0.25 },
  ],
  /** the most teams a conference can grow to */
  maxConference: 16,
  /** computer schools: at most this many move up into each division a season, and the chance an eligible one applies */
  cpuPerSeason: 1, cpuChance: 0.3,
  /** a newcomer's budget starts at this share of a normal budget for its new division */
  newcomerBudget: 0.8,
  /** stadium seats grow to at least this share of a normal stadium for the new division */
  newcomerStadium: 0.7,
  /** prestige boost from the buzz of moving up */
  prestigeBoost: 3,
};

/** Dropping down a division (Jay: only as a trade with a school that earned a move up). A school is "in danger" when it won
 *  under winPct over the last `years` seasons in its division and its prestige is under the division's lowest normal
 *  prestige + prestigeMargin. A riser picking its conference takes its place, and it takes the riser's. Your school too. */
export const MOVE_DOWN = { years: 4, winPct: 0.25, prestigeMargin: 15, prestigeLoss: 3 };

/** Injuries. perGame: expected injuries per team per game with the Settings slider at 100 (it scales down to 0).
 *  Weeks out are rolled from `lengths` (weight, min, max); the training room facility shortens them. */
export const INJURY = {
  perGame: 0.55,
  lengths: [[55, 1, 2], [27, 3, 5], [13, 6, 9], [5, 20, 20]] as [number, number, number][],
  types: { short: ['Sprained ankle', 'Hamstring strain', 'Bruised ribs', 'Stinger', 'Hip pointer', 'Turf toe'], mid: ['Concussion', 'High ankle sprain', 'Knee sprain', 'Broken hand', 'Shoulder sprain'], long: ['Broken collarbone', 'Fractured foot', 'Torn meniscus'], season: ['Torn ACL', 'Broken leg', 'Torn Achilles'] },
  /** each training room level cuts recovery by this share */
  trainingPerLevel: 0.04,
};

/** Coach retirement. The player can retire from minAge; at forcedAge the coach must retire.
 *  A successor takes over the same school: one of your coordinators, a former assistant now coaching elsewhere, or a young up-and-comer. */
export const RETIRE = {
  minAge: 50,
  forcedAge: 72,
  /** job security / fan confidence the successor starts with */
  successorSecurity: 60,
  /** a coordinator's staff level becomes this many coach levels */
  staffLevelToCoach: 1.5,
};

/** Story events: press conferences after your games and off-field player events, each with choices.
 *  An unanswered event is answered with its first (recommended) choice when you advance. */
export const STORY = {
  pressChance: 0.45,
  playerChance: 0.2,
  /** team mood runs -4..4 and gives this many rating points per step on game day; it fades 1 step a week */
  moodPoints: 0.5,
  maxMood: 4,
  /** tutoring cost and booster gift as shares of the yearly budget */
  tutorCost: 0.002,
  boosterGift: 0.01,
};

/** Game-day weather. Chances per game by climate; late season (week 10+) brings snow up north.
 *  Effects: td/to are added to the drive odds (log-odds), acc to pass completion, kick to field goal odds,
 *  pass shifts the run/pass mix, fumble multiplies fumble odds, calm shrinks the gap between teams (upsets). */
export const WEATHER = {
  cold: ['ND', 'SD', 'MN', 'WI', 'MI', 'IA', 'IL', 'IN', 'OH', 'PA', 'NY', 'NJ', 'CT', 'RI', 'MA', 'VT', 'NH', 'ME', 'MT', 'WY', 'ID', 'CO', 'NE', 'UT', 'WA'],
  hot: ['FL', 'LA', 'MS', 'AL', 'GA', 'TX', 'AZ', 'SC'],
  rain: 0.14, wind: 0.1, snowLate: 0.28, heatEarly: 0.35,
  effects: {
    clear: { td: 0, to: 0, acc: 0, kick: 0, pass: 0, fumble: 1, calm: 1 },
    rain: { td: -0.12, to: 0.18, acc: 0.05, kick: 0.05, pass: -0.06, fumble: 1.6, calm: 0.92 },
    snow: { td: -0.25, to: 0.22, acc: 0.07, kick: 0.09, pass: -0.12, fumble: 1.8, calm: 0.85 },
    wind: { td: -0.08, to: 0.08, acc: 0.05, kick: 0.14, pass: -0.08, fumble: 1, calm: 0.95 },
    heat: { td: 0.04, to: 0.03, acc: 0, kick: 0, pass: 0, fumble: 1.1, calm: 0.97 },
  },
};

export const JOB = {
  start: 60, perWin: 4, goalMet: 10, goalMissed: 8, confTitle: 8, deficit: 8,
  fireBelow: 20, extendAbove: 80,
  contractYears: 5,
  /** a winning record lets other schools come calling (Coach mode) */
  offerAbove: 65,
  /** CPU schools fire their head coach after a season this bad (wins at most) with this chance */
  cpuFireWins: 3, cpuFireChance: 0.35, cpuRetireAge: 70,
};
/** Bonus goals: extra targets each season. Met = booster cash (share of budget), coach XP and a little security. Missed = nothing. */
export const BONUS_GOALS = { perSeason: 3, rewardShare: 0.015, xp: 60, security: 2 };

/** Contract talks when the school wants to keep you (Coach mode). */
export const TALKS = {
  /** the school wants to keep you at this job security or better when the contract runs out */
  keepAbove: 45,
  /** first offer: a raise of base + (security - 50) x perSecurity */
  raiseBase: 0.05, raisePerSecurity: 0.002,
  /** the most it will pay over your salary: maxBase + security x maxPerSecurity + per offer from another school + per title */
  maxBase: 0.04, maxPerSecurity: 0.0018, maxPerOffer: 0.06, maxPerTitle: 0.04,
  /** long deals cost the school more risk: it pays this much less a year per year past 4 */
  longDealCut: 0.03,
  patience: 3, minYears: 1, maxYears: 6,
  /** no school pays more than this times the going rate for its job (stops raises snowballing over decades) */
  marketCap: 1.6,
};

/** Contract talks with your assistants. */
export const STAFF_TALKS = {
  /** nobody is paid more than this times the going rate for his job, level and ratings (stops raises snowballing) */
  marketCap: 1.25,
  /** an underpaid assistant wants a raise of up to this share per deal, until he reaches the going rate */
  maxRaise: 0.15,
  /** he opens this much above what's fair, plus up to `ambition` more for the most ambitious */
  markup: 0.04, ambition: 0.1,
  /** he'd take this much less if fully loyal / your job is fully safe (and the same amount more at the other end) */
  loyalty: 0.08, security: 0.05,
  /** discount for signing before the contract runs out */
  early: 0.03,
  /** the most a loyal assistant gives up to turn down another school */
  poachDiscount: 0.15,
  /** each year longer or shorter than he wants costs this much more a year */
  yearCost: 0.02,
  /** an offer under this share of what he needs is an insult (costs 2 counters) */
  lowball: 0.85,
  patience: 3, minYears: 1, maxYears: 5,
};

/* ---------------- Milestone 6: postseason, awards, draft, abilities, portal, NIL ---------------- */

export const POSTSEASON = {
  /** teams need this many wins for a bowl */
  bowlWins: 6,
  /** payouts as a share of the school's budget */
  bowlPayout: [0.06, 0.02], // top bowl .. smallest bowl
  playoffPayout: 0.05, // per playoff game played
  bowlWinPrestige: 1, playoffPrestige: 2, titlePrestige: 4,
};

/** Bowl games (Division I), richest first. The first six also host the later playoff rounds. */
export const BOWLS: { name: string; site: string }[] = [
  { name: 'Sunburst Bowl', site: 'Palm Harbor' }, { name: 'Magnolia Bowl', site: 'New Avalon' }, { name: 'Golden Plains Bowl', site: 'Prairie City' },
  { name: 'Evergreen Bowl', site: 'Cascade Falls' }, { name: 'Desert Star Bowl', site: 'Mesa Verde' }, { name: 'Bayou Lights Bowl', site: 'Port Sabine' },
  { name: 'Seashell Bowl', site: 'Orange Bluff' }, { name: 'Lantern Harbor Bowl', site: 'Bay Haven' }, { name: 'Frontier Bowl', site: 'Big Sky' },
  { name: 'Gulf Coast Bowl', site: 'Shell Point' }, { name: 'Blue Ridge Bowl', site: 'Ashford' }, { name: 'Canyon Bowl', site: 'Red Rock' },
  { name: 'Lakeshore Bowl', site: 'North Harbor' }, { name: 'Orchard Bowl', site: 'Maple Grove' }, { name: 'Silver State Bowl', site: 'Silver City' },
  { name: 'Heartland Bowl', site: 'Cedar Plains' }, { name: 'Crown Bowl', site: 'Westbrook' }, { name: 'Riverboat Bowl', site: 'Delta Point' },
  { name: 'Mesa Ridge Bowl', site: 'San Ramos' }, { name: 'Pine Coast Bowl', site: 'Pine Bluff' }, { name: 'Northern Lights Bowl', site: 'Glacier Bay' },
  { name: 'Ironworks Bowl', site: 'Steel City' }, { name: 'Harvest Bowl', site: 'Amber Fields' }, { name: 'Golden Valley Bowl', site: 'Golden Valley' },
  { name: 'Prairie Star Bowl', site: 'Fort Bravo' }, { name: 'Bluegrass Bowl', site: 'Horse Creek' }, { name: 'Capital City Bowl', site: 'Federal Hill' },
  { name: 'Island Bowl', site: 'Coral Key' }, { name: 'Gateway Bowl', site: 'Arch City' }, { name: 'High Summit Bowl', site: 'Summit Peak' },
  { name: 'Tidewater Bowl', site: 'Harbor Point' }, { name: 'Copper Canyon Bowl', site: 'Copper Ridge' }, { name: 'Redwood Bowl', site: 'Grand Timber' },
  { name: 'Prairie Fire Bowl', site: 'Wichita Flats' }, { name: 'Pier Lights Bowl', site: 'Seaside' }, { name: 'Masquerade Bowl', site: 'Crescent City' },
  { name: 'Lighthouse Bowl', site: 'Cape Haven' }, { name: 'Cottonwood Bowl', site: 'Dallas Fork' }, { name: 'Snowcap Bowl', site: 'Alpine' },
  { name: 'Hometown Bowl', site: 'Middletown' },
];

/** Fictional pro teams that draft college players (index = saved id, never reorder; logos in public/pro/pro-NN.webp). */
export const PRO_TEAMS = [
  'Metro Ospreys',
  'Bay City Navigators',
  'Capital Sentinels',
  'Lakeside Squall',
  'Desert Sidewinders',
  'Harbor Monarchs',
  'Mountain Bighorns',
  'River City Barons',
  'Prairie Wolves',
  'Steel Town Forge',
  'Coastal Hammerheads',
  'Northern Moose',
  'Sun Coast Blaze',
  'Gold Rush Miners',
  'Twin Rivers Bison',
  'Southern Marshals',
  'Empire Colossus',
  'Frontier Rustlers',
  'Great Lakes Lumberjacks',
  'Bluegrass Thoroughbreds',
  'Delta Gators',
  'Pacific Orcas',
  'Midland Comets',
  'Iron Range Hammers',
  'Atlantic Admirals',
  'Canyon Roadrunners',
  'Heartland Harvesters',
  'Gulf Herons',
  'Rocky Ridge Condors',
  'Tidewater Colonials',
  'Lone Star Armadillos',
  'Evergreen Sasquatch',
  'Copper Valley Scorpions',
  'Silver Lake Loons',
  'Granite Peak Mammoths',
  'Magnolia Mockingbirds',
  'High Plains Twisters',
  'Cascade Glaciers',
  'Ozark Hounds',
  'Seaboard Schooners',
];
/** abbreviation and colors for each pro team (same order) */
export const PRO_TEAM_INFO: [string, string, string][] = [
  ['MOS', '#1e3a8a', '#f97316'],
  ['BCN', '#0f766e', '#f8fafc'],
  ['CAP', '#b91c1c', '#cbd5e1'],
  ['LKS', '#475569', '#e0f2fe'],
  ['DSW', '#65a30d', '#111827'],
  ['HMN', '#6b21a8', '#eab308'],
  ['MBH', '#78350f', '#d6b98c'],
  ['RCB', '#7f1d1d', '#d4a017'],
  ['PRW', '#6b7280', '#ca8a04'],
  ['STF', '#111827', '#f97316'],
  ['CHH', '#1d4ed8', '#cbd5e1'],
  ['NMS', '#14532d', '#92400e'],
  ['SCB', '#dc2626', '#facc15'],
  ['GRM', '#1f2937', '#d4a017'],
  ['TRB', '#451a03', '#ea580c'],
  ['SMA', '#1e3a8a', '#eab308'],
  ['EMP', '#57534e', '#d4a017'],
  ['FRR', '#7c2d12', '#dc2626'],
  ['GLL', '#b91c1c', '#111827'],
  ['BGT', '#2563eb', '#f8fafc'],
  ['DGT', '#166534', '#f97316'],
  ['PAO', '#0f172a', '#22d3ee'],
  ['MDC', '#6d28d9', '#cbd5e1'],
  ['IRH', '#64748b', '#be123c'],
  ['ATA', '#172554', '#d4a017'],
  ['CRR', '#ea580c', '#0d9488'],
  ['HHV', '#ca8a04', '#15803d'],
  ['GHR', '#0ea5e9', '#f8fafc'],
  ['RRC', '#0a0a0a', '#dc2626'],
  ['TWC', '#1e3a8a', '#b91c1c'],
  ['LSA', '#a16207', '#7f1d1d'],
  ['EVS', '#3f2a14', '#166534'],
  ['CVS', '#b45309', '#111827'],
  ['SLL', '#111827', '#e5e7eb'],
  ['GPM', '#78350f', '#7dd3fc'],
  ['MAG', '#6b7280', '#ec4899'],
  ['HPT', '#4c1d95', '#9ca3af'],
  ['CSG', '#38bdf8', '#f8fafc'],
  ['OZH', '#9a3412', '#fb923c'],
  ['SBS', '#1e3a8a', '#fef3c7'],
];
/** The pro league: two conferences of 20, each with four divisions of 5. */
export const PRO_CONFERENCES = ['Vanguard Conference', 'Crown Conference'];
export const PRO_DIVISIONS: { conf: number; name: string; teams: number[] }[] = [
  { conf: 0, name: 'Vanguard North', teams: [11, 18, 23, 33, 9] },
  { conf: 0, name: 'Vanguard East', teams: [2, 16, 24, 29, 39] },
  { conf: 0, name: 'Vanguard South', teams: [15, 20, 27, 35, 12] },
  { conf: 0, name: 'Vanguard Central', teams: [0, 7, 19, 38, 3] },
  { conf: 1, name: 'Crown North', teams: [31, 37, 21, 1, 5] },
  { conf: 1, name: 'Crown West', teams: [13, 4, 32, 10, 25] },
  { conf: 1, name: 'Crown Mountain', teams: [6, 28, 34, 17, 14] },
  { conf: 1, name: 'Crown South', teams: [30, 36, 8, 26, 22] },
];
export const PRO = {
  /** team strength (a rating like team OVR): starting spread, where it drifts back to each year, yearly change */
  ratingMean: 82, ratingSd: 5, regress: 0.25, yearlySd: 2.5, ratingRange: [62, 96] as [number, number],
  /** each drafted player adds (ovr - 70) x this to his new team */
  draftPerOvr: 0.04,
  /** a head coach's level moves his team (rating points per level above 8) */
  coachPerLevel: 0.15,
  /** rating points of home edge, game-to-game swing and average total points */
  homeEdge: 2, gameSd: 12, avgTotal: 44,
  weeks: 14,
  /** coaches: retire at this age; fired after this many wins or fewer (chance) */
  retireAge: 69, fireWins: 4, fireChance: 0.55,
  /** chance a pro opening goes to a college head coach (otherwise a pro assistant), and the bar he must clear */
  collegeHireChance: 0.6, collegeMinLevel: 7,
  /** your coach gets a pro offer when a job opens and he is at least this level with this win share over 3 seasons */
  userMinLevel: 8, userMinWinPct: 0.72, userOfferChance: 0.5,
  /** pro head coach salary, as a multiple of a top college salary */
  salary: 1.6,
};
/** Running a pro team (Coach mode, after your coach takes a pro job). Money in dollars. */
/** Live pro games: each player's pro rating becomes center + (rating - league mean) x spread on the game engine's college scale.
 *  Defenders get a boost so scores look like the pros (about 44 points a game) instead of college shootouts. */
export const PRO_LIVE = { center: 78, spread: 0.7, defense: 10 };

export const PRO_CAREER = {
  cap: 200_000_000, rosterMax: 53,
  /** starters at each spot, and how much each counts toward team strength */
  slots: { QB: 1, RB: 1, WR: 3, TE: 1, OL: 5, DL: 4, LB: 3, CB: 3, S: 2, K: 1, P: 1 } as Record<string, number>,
  weight: { QB: 3, K: 0.4, P: 0.4 } as Record<string, number>,
  /** salary = minSalary + (ovr - 68)^1.8 x salaryPerPoint (dollars) */
  minSalary: 750_000, salaryPerPoint: 90_000,
  /** game plan: rating points for attacking the opponent's weak side, and per point your run/pass strength differs */
  weakEdge: 2, styleEdge: 0.3,
  /** owner: start, fired below, first-season floor, points per win above expectations, playoffs, title */
  security: 60, fireBelow: 25, firstSeasonFloor: 35, perWin: 5, playoffs: 5, missPlayoffs: -3, title: 15,
  /** college stars start a few points lower against grown men */
  rookieStep: 4,
  freeAgents: 50, startAgeMin: 23, startAgeMax: 32, retireFrom: 33, forcedRetire: 38,
};
export const DRAFT = { rounds: 7, perRound: 40, prestigePerPick: 0.1, prestigeFirstRound: 0.35, prestigeCap: 2.5 };

/** Award names (fictional). */
export const AWARD_NAMES: Record<string, string> = {
  poy: 'Gridiron Trophy (Player of the Year)', coy: 'Coach of the Year', froy: 'Freshman of the Year',
  'pos:QB': 'Golden Arm Award (best QB)', 'pos:RB': 'Workhorse Award (best RB)', 'pos:WR': 'Sure Hands Award (best WR)', 'pos:TE': 'Iron Mike Award (best TE)',
  'pos:OL': 'Trench Award (best offensive lineman)', 'pos:DL': 'Sack King Award (best defensive lineman)', 'pos:LB': 'Thumper Award (best linebacker)',
  'pos:DB': 'Ballhawk Award (best defensive back)', 'pos:K': 'Straight Arrow Award (best kicker)', 'pos:P': 'Big Boot Award (best punter)',
  aa1: 'All-American (1st team)', aa2: 'All-American (2nd team)', aa3: 'All-American (3rd team)', ac: 'All-Conference (1st team)',
};
/** All-American and all-conference team slots. */
export const ALL_TEAM_SLOTS: [string, string[], number][] = [
  ['QB', ['QB'], 1], ['RB', ['RB'], 2], ['WR', ['WR'], 3], ['TE', ['TE'], 1], ['OL', ['LT', 'LG', 'C', 'RG', 'RT'], 5],
  ['DL', ['DE', 'DT'], 4], ['LB', ['OLB', 'MLB'], 3], ['DB', ['CB', 'FS', 'SS'], 4], ['K', ['K'], 1], ['P', ['P'], 1],
];

/** Special abilities. req = ratings (and level) needed to unlock; Legendary ones also need luck. */
export interface AbilityDef { name: string; tier: 'Perk' | 'Bronze' | 'Silver' | 'Gold' | 'Legendary'; desc: string; pos: string[]; req: [RKey, number][]; level?: number; ovr?: number }
export const ABILITIES: Record<string, AbilityDef> = {
  gymrat: { name: 'Gym Rat', tier: 'Perk', desc: '+10% XP from practice and games', pos: ['*'], req: [['wrk', 85]] },
  captain: { name: 'Team Captain', tier: 'Perk', desc: 'Small lift for his unit in games', pos: ['*'], req: [['ldr', 88]], level: 4 },
  quickfeet: { name: 'Quick Feet', tier: 'Perk', desc: 'A little extra on every carry', pos: ['RB', 'QB', 'WR'], req: [['elu', 82], ['agi', 80]] },
  bigleg: { name: 'Big Leg', tier: 'Perk', desc: 'Better from 45+ yards', pos: ['K'], req: [['kpw', 86]] },
  coffin: { name: 'Coffin Corner', tier: 'Perk', desc: 'Longer, better-placed punts', pos: ['P'], req: [['pac', 84]] },
  surehands: { name: 'Sure Hands', tier: 'Bronze', desc: 'Fewer drops, especially in traffic', pos: ['WR', 'TE', 'RB'], req: [['cth', 82], ['cit', 78]] },
  filmjunkie: { name: 'Film Junkie', tier: 'Bronze', desc: 'Reads plays early: better against the run and pass', pos: ['MLB', 'OLB', 'FS', 'SS', 'CB'], req: [['prc', 82], ['iq', 78]] },
  roadgrader: { name: 'Road Grader', tier: 'Bronze', desc: 'Opens bigger running lanes', pos: ['LT', 'LG', 'C', 'RG', 'RT', 'FB', 'TE'], req: [['rbk', 84], ['str', 80]] },
  wall: { name: 'Brick Wall', tier: 'Bronze', desc: 'Fewer sacks allowed', pos: ['LT', 'LG', 'C', 'RG', 'RT'], req: [['pbk', 84]] },
  pocketescape: { name: 'Pocket Escape', tier: 'Silver', desc: 'Breaks pressure on dropbacks', pos: ['QB'], req: [['pkt', 84], ['agi', 70]], level: 4 },
  lockdown: { name: 'Lockdown', tier: 'Silver', desc: 'Smothers receivers in man coverage', pos: ['CB'], req: [['mcv', 86], ['prs', 80]], level: 4 },
  yac: { name: 'YAC Monster', tier: 'Silver', desc: 'Extra yards after the catch', pos: ['WR', 'TE', 'RB'], req: [['btk', 80], ['elu', 82]], level: 4 },
  clutch: { name: 'Clutch Gene', tier: 'Gold', desc: 'Sharper in the 4th quarter of close games', pos: ['QB', 'WR', 'K'], req: [['cmp', 90]], level: 7 },
  edgeterror: { name: 'Edge Terror', tier: 'Gold', desc: 'Pass rush wins much more often on 3rd down', pos: ['DE', 'OLB'], req: [['fmv', 86], ['pmv', 84]], level: 6 },
  ballhawk: { name: 'Ballhawk', tier: 'Gold', desc: 'Turns tipped balls and bad throws into interceptions', pos: ['CB', 'FS', 'SS'], req: [['zcv', 86], ['cth', 70]], level: 6 },
  franchisearm: { name: 'Franchise Arm', tier: 'Legendary', desc: 'Deadly deep ball, and every receiver catches more', pos: ['QB'], req: [['dac', 90], ['thp', 90]], level: 8, ovr: 90 },
  highlight: { name: 'Human Highlight', tier: 'Legendary', desc: 'Big-play chance up on every touch', pos: ['RB', 'WR'], req: [['spd', 94]], level: 8, ovr: 88 },
};
export const ABILITY_TIER_ORDER = ['Perk', 'Bronze', 'Silver', 'Gold', 'Legendary'] as const;
/** OVR-point value of each tier in the quick sim */
export const ABILITY_SIM_VALUE: Record<string, number> = { Perk: 0.3, Bronze: 0.6, Silver: 1, Gold: 1.5, Legendary: 2.5 };
export const MAX_ABILITIES = 3;
/** chance a Legendary unlocks when a player first qualifies (checked at each camp and level-up) */
export const LEGENDARY_CHANCE = 0.12;

export const PORTAL = {
  /** base chance a player enters the portal each offseason */
  base: 0.025,
  /** extra when he barely played but is good enough to start somewhere */
  benchWant: 0.12,
  coachChange: 0.08,
  divaHothead: 0.05,
  maxOffers: 10,
  /** a retention meeting talks him out of it this often (more with a high-prestige or Motivator coach) */
  retainBase: 0.45,
  cpuPerTeam: 5,
};
export const NIL = {
  /** yearly NIL budget as a share of the athletic budget, before prestige and fan base */
  budgetShare: 0.03,
  /** recruit NIL deal cost by stars (share of athletic budget) */
  recruitCost: [0, 0.001, 0.002, 0.004, 0.008, 0.015],
  recruitGain: 16,
  /** spending over budget costs team chemistry (rating points in games per 10% over) and comes out of the bank */
  overLimit: 1.5, chemistryPer10: 0.8,
  /** the auto helper never goes over budget: it spends up to this share on recruits (the rest is kept for the
   *  transfer portal), at most this many deals a week, on warm targets (interest at least autoInterest) */
  autoRecruitShare: 0.75, autoPerWeek: 2, autoInterest: 30, autoMinStars: 3,
};

/* ---------------- milestone 7: history, records and achievements ---------------- */

/** Stats tracked in the record books (single game, season, career). */
export const RECORD_STATS = ['pyd', 'ptd', 'ryd', 'rtd', 'rec', 'recyd', 'rectd', 'tkl', 'dsk', 'dint', 'fgm'] as const;
export const RECORDS = { teamKeep: 3, leagueKeep: 10 };

/** Hall of Fame: points for each honor in a career; players at or above `min` get in. */
export const HOF = {
  min: 46,
  poy: 30, aa1: 12, aa2: 7, aa3: 4, posAward: 10, froy: 4, ac: 1.5, firstRound: 8, otherRound: 2,
  /** career production points (see awards.production) per Hall of Fame point */
  perProduction: 120,
  keep: 3000,
};

export interface AchievementDef { id: string; name: string; desc: string; xp: number }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first', name: 'In the books', desc: 'Finish your first season', xp: 50 },
  { id: 'winning', name: 'Above .500', desc: 'Have a winning season', xp: 75 },
  { id: 'ten', name: 'Double digits', desc: 'Win 10 or more games in a season', xp: 150 },
  { id: 'unbeaten', name: 'Perfect season', desc: 'Finish a season without a loss', xp: 400 },
  { id: 'conf', name: 'Conference kings', desc: 'Win a conference championship', xp: 150 },
  { id: 'bowl', name: 'Bowl winner', desc: 'Win a bowl game', xp: 100 },
  { id: 'playoff', name: 'Dancing', desc: 'Make the playoff', xp: 150 },
  { id: 'natl', name: 'National champions', desc: 'Win a national title', xp: 500 },
  { id: 'dynasty', name: 'Dynasty', desc: 'Win 3 national titles', xp: 1000 },
  { id: 'top10', name: 'Top 10', desc: 'Finish a season ranked in the top 10', xp: 120 },
  { id: 'no1', name: 'Number one', desc: 'Finish a season ranked #1', xp: 300 },
  { id: 'w50', name: '50 wins', desc: 'Win 50 games in your career', xp: 200 },
  { id: 'w100', name: '100 wins', desc: 'Win 100 games in your career', xp: 400 },
  { id: 'w250', name: '250 wins', desc: 'Win 250 games in your career', xp: 800 },
  { id: 's10', name: 'A decade in', desc: 'Coach 10 seasons', xp: 200 },
  { id: 's25', name: 'Lifer', desc: 'Coach 25 seasons', xp: 400 },
  { id: 's100', name: 'A century of football', desc: 'Play 100 seasons in one league', xp: 1000 },
  { id: 'class', name: 'Recruiting ace', desc: 'Sign a top-10 recruiting class', xp: 150 },
  { id: 'poy', name: 'Trophy case', desc: 'Coach the Player of the Year', xp: 250 },
  { id: 'aa', name: 'All-American', desc: 'Coach a first-team All-American', xp: 120 },
  { id: 'r1', name: 'First-rounder', desc: 'Have a player picked in round 1 of the pro draft', xp: 150 },
  { id: 'hof', name: 'Hall of Famer', desc: 'A former player of yours enters the Hall of Fame', xp: 250 },
  { id: 'climb', name: 'The climb', desc: 'Coach in Division I after starting in a lower division', xp: 300 },
  { id: 'rival', name: 'Rivalry week', desc: 'Beat a rival', xp: 60 },
];

/* ---------------- player academy (after milestone 7) ---------------- */

export const ACADEMY = {
  /** academy spots: base + per level */
  slotsBase: 2, slotsPerLevel: 2, maxLevel: 5,
  /** weekly practice XP compared with a normal roster player, plus per level */
  xpMult: 1.5, xpPerLevel: 0.1,
  /** training camp gains compared with a normal player, plus per level */
  campMult: 1.2, campPerLevel: 0.05,
  /** seasons a player can spend in the academy before he must join the team or leave */
  maxYears: 2,
  /** home-grown prospects the academy finds each year: one per this many levels (rounded up) */
  findsPerLevel: 2,
  /** upgrade cost (share of the athletic budget, times the new level) and yearly upkeep per level */
  upgradeShare: 0.01, upkeepShare: 0.002,
  /** auto helper promotes a player once he's within this many OVR points of the starter at his position */
  promoteGap: 4,
};
