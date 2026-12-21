// The game's data model. Everything in a save is plain JSON so it can be
// stored in IndexedDB, exported to a file and synced to the accounts server.

import type { RATING_KEYS, StaffRole } from '../data/balance';

export type Position =
  | 'QB' | 'RB' | 'FB' | 'WR' | 'TE'
  | 'LT' | 'LG' | 'C' | 'RG' | 'RT'
  | 'DE' | 'DT' | 'OLB' | 'MLB' | 'CB' | 'FS' | 'SS'
  | 'K' | 'P';

export type RatingKey = (typeof RATING_KEYS)[number];

/** Player ratings stored as a compact array in RATING_KEYS order (1-99). */
export type RatingArray = number[];

export type ClassYear = 'FR' | 'SO' | 'JR' | 'SR';
export type DevSpeed = 'Slow' | 'Normal' | 'Fast' | 'Elite';
export type Personality = 'Leader' | 'Team player' | 'Diva' | 'Hothead' | 'Grinder';
export type PotentialGrade = 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
export type AbilityTier = 'Perk' | 'Bronze' | 'Silver' | 'Gold' | 'Legendary';

export interface Ability { id: string; tier: AbilityTier }

export interface Player {
  id: number;
  teamId: number;
  first: string;
  last: string;
  pos: Position;
  year: ClassYear;
  redshirt: boolean;
  /** jersey number */
  num: number;
  heightIn: number;
  weightLb: number;
  hometown: string;
  state: string;
  ratings: RatingArray;
  /** hidden ceiling for OVR growth */
  potential: number;
  dev: DevSpeed;
  personality: Personality;
  archetype: string;
  abilities: Ability[];
  level: number;
  xp: number;
  morale: number;
  /** stars as a recruit, 1-5 */
  stars: number;
  /** unspent skill points (milestone 4) */
  sp?: number;
  /** cached overall, recomputed whenever ratings change */
  ovr: number;
  /** finished seasons, newest last (this season's numbers live in League.seasonStats) */
  career: CareerLine[];
}

/** One season of a player's stats, in STAT_KEYS order. */
export interface CareerLine { season: number; teamId: number; year: ClassYear; ovr: number; stats: number[] }

/** A former player of the user's program, kept for the record books. */
export interface Alumnus {
  id: number; first: string; last: string; pos: Position; teamId: number; lastSeason: number; ovr: number; career: CareerLine[];
}

export interface TeamBox {
  q: number[];          // points by quarter (+ OT as a 5th entry when played)
  pts: number;
  yds: number; pyd: number; ryd: number;
  fd: number;           // first downs
  to: number;           // turnovers
  third: [number, number];
  pen: number; penYds: number;
  top: number;          // time of possession, seconds
  plays: number;
}

/** A player's line in one game, in STAT_KEYS order (only kept for the user's games). */
export interface PlayerGameLine { id: number; teamId: number; stats: number[] }

export type GameKind = 'regular' | 'confChamp';

export interface Game {
  id: number;
  season: number;
  week: number;
  divisionId: number;
  kind: GameKind;
  home: number;
  away: number;
  neutral: boolean;
  conf: boolean;
  rivalry: boolean;
  played: boolean;
  seed?: number;
  home_box?: TeamBox;
  away_box?: TeamBox;
  ot?: number;
  lines?: PlayerGameLine[];
  /** play-by-play, kept for the user's games this season */
  log?: PlayLog[];
  /** short headline for the news feed */
  note?: string;
}

export interface TeamRecord { w: number; l: number; cw: number; cl: number; pf: number; pa: number; streak: number }

export interface SeasonSummary {
  season: number;
  /** final #1 in each division's poll */
  divisionNo1: { divisionId: number; teamId: number; record: string }[];
  confChamps: { conferenceId: number; teamId: number }[];
  user: { teamId: number; record: string; confRecord: string; finalRank: number | null; confChamp: boolean };
}

export interface NewsItem { season: number; week: number; text: string; teamIds: number[] }

export interface Facilities {
  stadium: number; practice: number; weightRoom: number; training: number; film: number;
  locker: number; academic: number; nutrition: number; recruitingLounge: number; dorms: number;
}

export interface Team {
  id: number;
  school: string;
  short: string;
  /** three or four letter code, e.g. "RVT" */
  abbr: string;
  mascot: string;
  city: string;
  state: string;
  colors: [string, string];
  /** logo recipe for the generated logo (shape + mark); custom uploads replace it */
  logo: { shape: number; mark: number; customDataUrl?: string };
  divisionId: number;
  conferenceId: number;
  /** 1-100 */
  prestige: number;
  fanBase: number;
  budget: number;
  stadiumCapacity: number;
  facilities: Facilities;
  rivals: number[];
  /** manual depth chart order by position (player ids); positions left out use the automatic order */
  depth?: Partial<Record<Position, number[]>>;
  offScheme: string;
  defScheme: string;
  /** roster player ids */
  roster: number[];
}

export interface Conference { id: number; name: string; abbr: string; divisionId: number; teamIds: number[]; tvDeal: number }
export interface Division { id: number; name: string; tier: 1 | 2 | 3; conferenceIds: number[] }

export type CoachBackground = 'Recruiter' | 'Play caller' | 'Motivator' | 'Program builder';

export interface Coach {
  id: number;
  teamId: number | null;
  first: string;
  last: string;
  age: number;
  hometown: string;
  role: 'HC' | 'OC' | 'DC' | 'STC';
  background?: CoachBackground;
  level: number;
  xp: number;
  /** head coach perks you've bought (milestone 5) */
  perks?: Record<string, number>;
  perkPts?: number;
  /** seasons as a head coach, wins and losses */
  record?: { w: number; l: number; titles: number };
  /** 1-100 */
  prestige: number;
  isUser: boolean;
}

export type CareerMode = 'coach' | 'program';

export interface LeagueSettings {
  careerMode: CareerMode;
  realism: number;        // 0 arcade .. 100 realistic
  injuries: number;       // 0 off .. 100 realistic
  nil: boolean;
  portal: boolean;
  playoffSize: 4 | 12 | 16 | 24;
  sound: boolean;
  music: boolean;
  /** how the user's games are played (milestone 3) */
  gameMode: 'instant' | 'quick' | 'key' | 'full';
}

export interface League {
  version: number;
  id: string;
  name: string;
  seed: number;
  rngState: number;
  season: number;
  /** the next week to be played: 1-13 regular season, 14 conference championships, 15 = season over */
  week: number;
  phase: 'preseason' | 'regular' | 'postseason' | 'offseason';
  userTeamId: number;
  userCoachId: number;
  settings: LeagueSettings;
  divisions: Division[];
  conferences: Conference[];
  teams: Team[];
  /** active players by id */
  players: Record<number, Player>;
  coaches: Coach[];
  nextIds: { player: number; coach: number; game: number; staff: number };
  created: number;
  /** this season's games, every division */
  games: Game[];
  /** this season's stat totals by player id, STAT_KEYS order */
  seasonStats: Record<number, number[]>;
  /** weekly polls: polls[week][divisionId - 1] = top 25 team ids (week 0 = preseason) */
  polls: number[][][];
  history: SeasonSummary[];
  alumni: Alumnus[];
  news: NewsItem[];
  /** the user's game in progress, if any */
  live?: LiveGame;
  /** the high school class being recruited this season */
  recruiting: RecruitingState;
  practice: { focus: string; auto: boolean; autoSkill: boolean };
  /** assistant and support staff (yours in full, key coordinators for everyone else, plus the hiring market) */
  staff: Staff[];
  staffAuto: boolean;
  /** offers from other schools for your staff, decided at the next offseason step */
  staffOffers: { staffId: number; teamId: number; salary: number; hc: boolean }[];
  finance: Finance;
  /** facility upgrade under construction */
  build?: { fac: string; toLevel: number; weeksLeft: number; cost: number };
  job: Job;
  /** offseason steps done: 0 season over, 1 coaching carousel, 2 departures, 3 signing day, 4 training camp */
  offStep: number;
}

/* ---------------- recruiting (milestone 4) ---------------- */

export interface Prospect {
  /** the player he will become (teamId 0 until he signs) */
  p: Player;
  rank: number;
  posRank: number;
  /** weights for MOTIVES */
  motives: number[];
  /** interest by school id (0-100) */
  interest: Record<number, number>;
  offers: number[];
  /** school he has committed to (0 = none) */
  committed: number;
  signed: boolean;
  /** your scouting hours on him */
  scout: number;
  /** which way your scouts tend to misjudge him (-1 to 1) */
  bias: number;
  hcVisit?: boolean;
  /** the game id of a scheduled campus visit */
  visit?: number;
}

export interface RecruitingState {
  classOf: number;
  prospects: Record<number, Prospect>;
  board: number[];
  points: number;
  budget: number;
  hours: number;
  hoursBudget: number;
  auto: boolean;
  /** actions you took this week, by prospect id */
  done: Record<number, string[]>;
  /** recent commits, decommits and visits involving your school */
  log: { week: number; text: string }[];
}

export interface NewGameOptions {
  seed?: number;
  coach: { first: string; last: string; age: number; hometown: string; background: CoachBackground };
  careerMode: CareerMode;
  /** 'pick' = the user chooses any school; 'climb' = start at a low-prestige third-division school */
  start: 'pick' | 'climb';
  /** for 'pick': chosen after generation, so optional here */
  teamId?: number;
}

/* ---------------- play-by-play (milestone 3) ---------------- */

export type PlayKind = 'run' | 'pass' | 'sack' | 'scramble' | 'kneel' | 'spike' | 'punt' | 'fg' | 'kickoff' | 'onside' | 'xp' | 'two' | 'penalty';

/** One snap. Enough to rebuild the 2D replay and the play log. */
export interface PlayLog {
  q: number;
  clock: number;
  /** team with the ball */
  off: number;
  down: number;
  dist: number;
  /** ball on, yards from the offense's own goal line */
  yl: number;
  kind: PlayKind;
  /** offensive play id ("Formation|Concept") and defensive call id */
  call?: string;
  defCall?: string;
  yards: number;
  /** pass depth in yards (for the replay) */
  air?: number;
  /** player ids: ball carrier / passer / target, and the defender who made the play */
  carrier?: number;
  passer?: number;
  defender?: number;
  /** replay role of whoever got the ball */
  role?: string;
  result: 'gain' | 'incomplete' | 'td' | 'int' | 'fumble' | 'safety' | 'good' | 'no good' | 'first' | 'downs' | 'touchback' | 'penalty';
  text: string;
  why?: string;
  /** score after the play [home, away] */
  score: [number, number];
  /** a key moment worth highlighting */
  big?: boolean;
}

export interface LiveGame {
  gameId: number;
  rngState: number;
  q: number;
  clock: number;
  /** team with the ball */
  poss: number;
  yl: number;
  down: number;
  dist: number;
  phase: 'kickoff' | 'play' | 'pat' | 'over';
  /** timeouts left [home, away] */
  timeouts: [number, number];
  /** team that kicked off to start the game (receives the second half) */
  openingKicker: number;
  /** overtime: possessions played this period, and which team went first */
  otPoss: number;
  otFirst: number;
  home_box: TeamBox;
  away_box: TeamBox;
  lines: Record<number, number[]>;
  log: PlayLog[];
}

/* ---------------- staff, money and the job (milestone 5) ---------------- */

export interface StaffRatings { call: number; dev: number; rec: number; scout: number; mot: number; loy: number; amb: number }

export interface Staff {
  id: number;
  /** null = on the hiring market */
  teamId: number | null;
  first: string;
  last: string;
  age: number;
  role: StaffRole;
  r: StaffRatings;
  level: number;
  xp: number;
  perkPts: number;
  perks: Record<string, number>;
  salary: number;
  /** contract years left */
  years: number;
  /** where he has worked */
  history: { season: number; teamId: number; role: string }[];
}

export interface Finance {
  cash: number;
  /** this season's money by category */
  rev: Record<string, number>;
  exp: Record<string, number>;
  history: { season: number; rev: number; exp: number; cash: number }[];
  /** let the athletic director pick facility upgrades */
  auto?: boolean;
  booster?: { text: string; kind: 'rival' | 'wins' | 'conf'; target: number; amount: number; done?: boolean };
}

export interface Goal { id: string; text: string; kind: 'wins' | 'conf' | 'champ' | 'rank' | 'class'; target: number }

export interface Job {
  /** 0-100: how safe your job is */
  security: number;
  expectedWins: number;
  goal: Goal | null;
  goalOptions: Goal[];
  contractYears: number;
  salary: number;
  /** offers from other schools (Coach mode, during the offseason) */
  offers: { teamId: number; salary: number }[];
  /** former assistants who became head coaches */
  tree: { name: string; teamId: number; season: number; from: string }[];
  /** last season's verdict */
  review?: string[];
  /** fired this offseason: you must take one of the offers before the new season */
  fired?: boolean;
}
