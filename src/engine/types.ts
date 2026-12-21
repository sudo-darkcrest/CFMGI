// The game's data model. Everything in a save is plain JSON so it can be
// stored in IndexedDB, exported to a file and synced to the accounts server.

import type { RATING_KEYS } from '../data/balance';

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
  /** cached overall, recomputed whenever ratings change */
  ovr: number;
}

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
}

export interface League {
  version: number;
  id: string;
  name: string;
  seed: number;
  rngState: number;
  season: number;
  week: number;
  phase: 'preseason' | 'regular' | 'postseason' | 'offseason';
  userTeamId: number;
  userCoachId: number;
  settings: LeagueSettings;
  divisions: Division[];
  conferences: Conference[];
  teams: Team[];
  players: Player[];
  coaches: Coach[];
  nextIds: { player: number; coach: number };
  created: number;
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
