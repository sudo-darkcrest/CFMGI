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
  /** honors, e.g. "2028 All-American (1st team)" (milestone 6) */
  awards?: string[];
  /** a transfer who joined this season */
  transfer?: { from: number; season: number };
  /** hurt: what and how many more weeks out */
  injury?: { type: string; weeks: number };
  /** seasons spent in the player academy (set while he is there) */
  academy?: number;
}

/** One season of a player's stats, in STAT_KEYS order. */
export interface CareerLine { season: number; teamId: number; year: ClassYear; ovr: number; stats: number[] }

/** A former player of the user's program, kept for the record books. */
export interface Alumnus {
  id: number; first: string; last: string; pos: Position; teamId: number; lastSeason: number; ovr: number; career: CareerLine[];
  awards?: string[];
  /** e.g. "Round 1, pick 7 by the Metro Hawks" */
  drafted?: string;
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

export type GameKind = 'regular' | 'confChamp' | 'bowl' | 'playoff';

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
  /** bowl or playoff round name */
  name?: string;
  /** playoff round, 0 = first */
  round?: number;
  seed?: number;
  home_box?: TeamBox;
  away_box?: TeamBox;
  ot?: number;
  lines?: PlayerGameLine[];
  /** play-by-play, kept for the user's games this season */
  log?: PlayLog[];
  /** short headline for the news feed */
  note?: string;
  /** the game plan you took into it */
  plan?: GamePlan;
}

/** The trophy two rivals play for. */
export interface Rivalry {
  name: string;
  /** picture in public/rivalry */
  art: string;
  /** school that has it (0 = never won), since which season, and its wins in a row */
  holder: number; since: number; streak: number;
  /** series wins: [lower team id, higher team id] */
  w: [number, number];
}

/** What a team prepares for one game. */
export interface GamePlan {
  attack: 'run' | 'balanced' | 'pass';
  /** what the defense gets ready for */
  focus: 'run' | 'balanced' | 'pass' | 'blitz';
  tempo: 'slow' | 'normal' | 'fast';
  fourth: 'safe' | 'normal' | 'bold';
  /** play concepts practiced this week */
  featured: string[];
}

export interface TeamRecord { w: number; l: number; cw: number; cl: number; pf: number; pa: number; streak: number }

export interface SeasonSummary {
  season: number;
  /** final #1 in each division's poll */
  divisionNo1: { divisionId: number; teamId: number; record: string }[];
  confChamps: { conferenceId: number; teamId: number }[];
  user: { teamId: number; record: string; confRecord: string; finalRank: number | null; confChamp: boolean; post?: string; classRank?: number };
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
  logo: { shape: number; mark: number; icon?: number; mascot?: number; customDataUrl?: string };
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
  /** season the school last moved up a division (seasons before it don't count toward the next move) */
  movedUp?: number;
  /** the user's school applied to move up into this conference at the next season start */
  pendingMove?: number;
  /** the user asked the university not to take surplus cash (saving for a move up) */
  savingForMove?: boolean;
  /** season a new head coach took over (players may transfer) */
  newCoach?: number;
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
  /** drawn face the player picked (otherwise picked from the id) */
  face?: number;
  /** the coach's own money (user coach) */
  wallet?: number;
  /** owned personal items: category -> tier index */
  items?: Record<string, number>;
  /** one-season boosts bought, with the season they're for */
  boosts?: { id: string; season: number }[];
  /** let the agent spend the coach's money at the end of each season */
  autoLife?: boolean;
  /** head coach of this pro team (index into PRO_TEAMS); teamId is null then */
  pro?: number;
  /** record as a pro head coach */
  proRecord?: { w: number; l: number; titles: number; from?: string };
  /** each pro season he coached (your coach's pro career) */
  proSeasons?: { season: number; team: number; w: number; l: number; result: string }[];
}

export type CareerMode = 'coach' | 'program';

export interface ProTeamState {
  rating: number;
  w: number; l: number; pf: number; pa: number;
  /** all-time */
  allW: number; allL: number; titles: number;
}
export type ProSlot = 'QB' | 'RB' | 'WR' | 'TE' | 'OL' | 'DL' | 'LB' | 'CB' | 'S' | 'K' | 'P';
export interface ProPlayer {
  id: number; first: string; last: string; pos: ProSlot;
  ovr: number; pot: number; age: number;
  /** dollars a year, and years left (0 = contract ran out: re-sign before the season or he leaves) */
  salary: number; years: number;
  college?: string; drafted?: string;
}
export type ProPlan = 'auto' | 'run' | 'balanced' | 'pass';
export interface ProCareer {
  team: number;
  /** your coach (not lg.userCoachId, which is the caretaker running your old school) */
  coachId: number;
  since: number;
  roster: ProPlayer[];
  /** free agents you can sign (offseason) */
  fa: ProPlayer[];
  nextId: number;
  plan: ProPlan;
  /** the helper re-signs, drafts and signs free agents for you */
  auto: boolean;
  /** college players you want in the draft (player ids) */
  board: number[];
  /** owner's confidence 0-100 */
  security: number;
  salary: number;
  /** lines for the next report */
  log: { text: string; section?: string }[];
  last?: { week: number; opp: number; home: boolean; us: number; them: number; lines: string[]; round?: string };
  fired?: boolean;
  offers?: { teamId: number; salary: number }[];
  retire?: boolean;
  successors?: { first: string; last: string; age: number; level: number; note: string }[];
  /** call your games on the live game screen (set from the game-day mode before each week) */
  callGames?: boolean;
  /** your pro game in progress on the live game screen (h/a are pro team indexes) */
  live?: { week: number; round?: string; h: number; a: number; game: LiveGame };
  /** a playoff game of yours waiting to be played live */
  pending?: { round: string; h: number; a: number };
  /** the score of your game, played live, for the week sim to use */
  forced?: { key: string; h: number; a: number; hs: number; as: number; lines: string[] };
}
export interface ProGame { week: number; h: number; a: number; hs?: number; as?: number }
export interface ProState {
  season: number;
  teams: ProTeamState[];
  games: ProGame[];
  /** this season's playoff results, in order */
  playoffs: { round: string; w: number; l: number; ws: number; ls: number }[];
  champions: { season: number; team: number; runnerUp: number; score: string; coach?: string }[];
}

/** one effect of a story choice */
export interface StoryFx {
  k: 'mood' | 'security' | 'recruit' | 'cash' | 'suspend' | 'morale' | 'stake' | 'risk';
  v: number;
  /** weeks (recruit boost, suspension) */
  n?: number;
  pid?: number;
  /** stake: the opponent; the win and loss swings are v and -v */
  team?: number;
  /** risk: what happens if the roll hits, and the news line */
  then?: StoryFx[];
  text?: string;
}
export interface StoryEvent {
  id: number;
  season: number;
  week: number;
  kind: 'press' | 'player';
  title: string;
  text: string;
  options: { label: string; effect: string; fx: StoryFx[] }[];
}
export interface StoryState {
  pending: StoryEvent[];
  mood: number;
  recruit?: { pct: number; until: number };
  stakes?: { team: number; v: number }[];
  /** let the staff answer right away */
  auto?: boolean;
  nextId: number;
  log: { season: number; week: number; text: string }[];
}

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
  /** live game play speed: 0.5, 1, 2 or 4 (default 1) */
  gameSpeed?: number;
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
  /** press conferences and off-field events */
  story?: StoryState;
  /** the professional league */
  pro?: ProState;
  /** Coach mode: your coach is running a pro team (your old school runs itself meanwhile) */
  proCareer?: ProCareer;
  settings: LeagueSettings;
  divisions: Division[];
  conferences: Conference[];
  teams: Team[];
  /** active players by id */
  players: Record<number, Player>;
  coaches: Coach[];
  nextIds: { player: number; coach: number; game: number; staff: number };
  /** players with an id below this were in the save before faces 96-127 were drawn, and keep their old face; missing = everyone uses all faces */
  newFacesFrom?: number;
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
  /** your weekly game plan; missing or auto = your staff picks it for each opponent */
  gamePlan?: { auto: boolean; plan: GamePlan };
  practice: { focus: string; auto: boolean; autoSkill: boolean };
  /** assistant and support staff (yours in full, key coordinators for everyone else, plus the hiring market) */
  staff: Staff[];
  staffAuto: boolean;
  /** offers from other schools for your staff, decided at the next offseason step */
  staffOffers: { staffId: number; teamId: number; salary: number; hc: boolean }[];
  /** open contract talks with your assistants */
  staffTalks: StaffTalk[];
  finance: Finance;
  /** facility upgrade under construction */
  build?: { fac: string; toLevel: number; weeksLeft: number; cost: number };
  job: Job;
  /** this season's playoffs and bowls (milestone 6) */
  post: Postseason | null;
  /** national awards and All-Americans by season (all-conference teams kept for the latest season only) */
  awards: SeasonAwards[];
  drafts: DraftClass[];
  portal: PortalState;
  nil: { budget: number; spent: number };
  /** plays you drew in the play designer */
  customPlays: CustomPlay[];
  /** defensive calls you designed */
  customDefense?: CustomDef[];
  /** milestone 7: every team's season-by-season results */
  teamSeasons: Record<number, TeamSeasonRow[]>;
  /** head-to-head between two teams, key "lowId-highId" */
  h2h: Record<string, H2H>;
  /** rivalry trophies, same keys as h2h */
  rivalries?: Record<string, Rivalry>;
  /** your own rivalry games, oldest first */
  rivalryLog?: { season: number; teamId: number; opp: number; won: boolean; score: string; name: string; art: string }[];
  records: { league: RecordBook; teams: Record<number, RecordBook> };
  /** Hall of Fame (whole league) */
  legends: Legend[];
  /** names of every head coach who has appeared in teamSeasons */
  coachNames: Record<number, string>;
  achievements: { id: string; season: number }[];
  /** the player academy (prospects who develop before joining the team) */
  academy: Academy;
  /** new-coach tutorial step; missing = finished or skipped */
  tutorial?: number;
  /** offseason steps done: 0 season over, 1 coaching carousel, 2 departures and draft, 3 transfer portal, 4 signing day, 5 training camp */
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
  /** NIL money you promised him */
  nil?: number;
  /** the NIL money was given back because he committed elsewhere */
  nilBack?: boolean;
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
  /** each team's game plan, by team id (missing in pro games) */
  plans?: Record<number, GamePlan>;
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
  /** seasons when he last signed with you, last had early contract talks, and last left you over money */
  signed?: number; talked?: number; left?: number;
}

/** Contract talks with one of your assistants. */
export interface StaffTalk {
  staffId: number;
  /** his contract ran out, you want to extend it early, or another school made an offer (also in staffOffers) */
  kind: 'expiring' | 'extension' | 'poach';
  /** what he asks for now */
  salary: number; years: number;
  /** the contract length he likes best */
  want: number;
  /** the least he takes for that length (hidden from the player) */
  floor: number;
  /** counteroffers he will still listen to; at 0 his ask is final */
  patience: number;
  log: string[];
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
  /** gifts that came in this season (newest last) */
  gifts?: { week: number; text: string; amount: number }[];
}

export interface Goal { id: string; text: string; kind: 'wins' | 'conf' | 'champ' | 'rank' | 'class'; target: number }
/** extra goals each season: a reward when met, nothing lost when missed */
export interface BonusGoal { id: string; text: string; kind: 'confWins' | 'points' | 'defense' | 'passer' | 'rusher' | 'receiver' | 'sacker' | 'rank' | 'class'; target: number; reward: number; met?: boolean }

export interface ContractTalks {
  /** the school's current offer */
  salary: number; years: number;
  /** the most it will pay (hidden from the player) */
  max: number;
  /** counteroffers it will still listen to; at 0 the offer is final */
  patience: number;
  /** your contract has run out (walking away means leaving); otherwise it's an extension (walking away keeps the old deal) */
  expiring: boolean;
  log: string[];
}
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
  /** the player asked to retire at the end of this season */
  retire?: boolean;
  /** retiring this offseason: pick one (the first is taken if you don't) */
  successors?: Successor[];
  /** this season's bonus goals */
  bonusGoals?: BonusGoal[];
  /** the school wants to keep you: contract talks this offseason */
  talks?: ContractTalks;
  /** a pro team wants your coach this offseason */
  proOffer?: { team: number; salary: number };
  /** every coach who has led your career, oldest first */
  lineage?: { name: string; from: number; to: number; w: number; l: number; titles: number; pro?: number; coachId?: number }[];
}

export interface Successor {
  kind: 'coordinator' | 'tree' | 'young';
  /** where he comes from (staff id or coach id) */
  staffId?: number;
  coachId?: number;
  first: string;
  last: string;
  age: number;
  level: number;
  background: CoachBackground;
  /** one-line pitch for the pick list */
  note: string;
}

/* ---------------- postseason, awards, draft, portal, plays (milestone 6) ---------------- */

export interface Bracket {
  divisionId: number;
  /** team ids in seed order (seed 1 first) */
  seeds: number[];
  /** rounds[r] = team ids in bracket order (0 = bye or not decided yet); the last round holds the champion */
  rounds: number[][];
  champion?: number;
}

export interface Postseason {
  brackets: Bracket[];
  /** first week of the postseason (bowls and the first playoff round) */
  startWeek: number;
}

export interface AwardEntry {
  /** award id: poy, coy, froy, pos:QB, aa1, aa2, aa3, ac (all-conference) */
  k: string;
  d: number;
  c?: number;
  pid: number;
  name: string;
  pos: string;
  teamId: number;
  note?: string;
}
export interface SeasonAwards { season: number; list: AwardEntry[]; finalists?: { d: number; pid: number; name: string; pos: string; teamId: number; note: string }[] }

/** [round, pick, player name, position, college team id, ovr, pro team index] */
export type DraftPick = [number, number, string, string, number, number, number];
export interface DraftClass { season: number; picks: DraftPick[] }

export interface PortalEntry {
  pid: number;
  from: number;
  /** your scouts have seen him: true ratings shown */
  scouted?: boolean;
  /** you offered him a spot */
  offered?: boolean;
  /** NIL money you offered */
  nil?: number;
  /** where he signed (filled when the portal closes) */
  to?: number;
}
export interface PortalState {
  entries: PortalEntry[];
  /** retention meetings held this season (player id -> result) */
  met: Record<number, 'stayed' | 'leaving' | 'nil'>;
  /** last window's moves, for the report */
  log: string[];
}

/** A defensive call drawn in the defense designer. */
export interface CustomDef {
  id: string;
  name: string;
  front: '4-3' | '3-4' | 'Nickel' | 'Dime';
  /** linebackers and defensive backs sent after the quarterback (spot ids from FRONTS) */
  blitz: string[];
  coverage: 'man' | 'zone';
  /** safeties (and corners) playing deep */
  deep: 0 | 1 | 2 | 3;
}

export interface CustomPlay {
  id: string;
  name: string;
  /** player spots: role, yards off the ball (negative = backfield), yards from the middle */
  spots: [string, number, number][];
  /** route (or block / run) per role */
  routes: Record<string, string>;
  /** QB reads in order */
  reads: string[];
  kind: 'pass' | 'run' | 'screen';
  playAction: boolean;
  /** run plays: ball carrier and direction */
  carrier?: string;
  dir?: number;
}

/** [season, wins, losses, conf wins, conf losses, points for, points against, final rank (0 = unranked), conference champ (0/1), head coach id, postseason text] */
export type TeamSeasonRow = [number, number, number, number, number, number, number, number, number, number, string];
/** [wins by the lower id, wins by the higher id, last season played, lower id's points, higher id's points] */
export type H2H = [number, number, number, number, number];
/** [value, player id, player name, team id, season, opponent id (single games), week (single games)] */
export type RecEntry = [number, number, string, number, number, number, number];
/** stat key -> best entries; g = single game, s = season, c = career */
export interface RecordBook { g: Record<string, RecEntry[]>; s: Record<string, RecEntry[]>; c: Record<string, RecEntry[]> }
export interface Legend {
  id: number; name: string; pos: string; teamId: number; first: number; last: number;
  awards: string[]; drafted?: string; score: number; line: string; inducted: number;
}

export interface Academy {
  /** the school it belongs to (resets if the coach changes jobs) */
  teamId: number;
  level: number;
  players: number[];
  auto: boolean;
  log: string[];
}
