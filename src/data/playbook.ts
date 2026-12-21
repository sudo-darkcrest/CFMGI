// Formations, play concepts, scheme playbooks and defensive calls.
// Coordinates: x = yards from the line of scrimmage (negative = backfield),
// y = yards from the middle of the field (negative = left).

export type Role = 'QB' | 'RB' | 'FB' | 'WR1' | 'WR2' | 'WR3' | 'TE' | 'LT' | 'LG' | 'C' | 'RG' | 'RT';
export type PlayType = 'run_in' | 'run_out' | 'option' | 'screen' | 'quick' | 'short' | 'medium' | 'deep' | 'pa_short' | 'pa_deep';

const OL: [Role, number, number][] = [['LT', 0, -4], ['LG', 0, -2], ['C', 0, 0], ['RG', 0, 2], ['RT', 0, 4]];

export const FORMATIONS: Record<string, [Role, number, number][]> = {
  'Shotgun Spread': [['QB', -5, 0], ['RB', -5, 2], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, -15], ['TE', -1, 15], ...OL],
  'Shotgun Trips': [['QB', -5, 0], ['RB', -5, -2], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, 17], ['TE', -1, 12], ...OL],
  Singleback: [['QB', -1, 0], ['RB', -6, 0], ['TE', 0, -6], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, 16], ...OL],
  'I-Form': [['QB', -1, 0], ['FB', -4, 0], ['RB', -7, 0], ['TE', 0, 6], ['WR1', 0, -22], ['WR2', 0, 22], ...OL],
  Pistol: [['QB', -4, 0], ['RB', -7, 0], ['TE', 0, 6], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, -15], ...OL],
  'Pro Set': [['QB', -1, 0], ['RB', -5, -2.5], ['FB', -5, 2.5], ['TE', 0, 6], ['WR1', 0, -22], ['WR2', 0, 22], ...OL],
  Empty: [['QB', -5, 0], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, -15], ['TE', -1, 15], ['RB', -1, 9], ...OL],
  'Goal Line': [['QB', -1, 0], ['FB', -4, 0], ['RB', -7, 0], ['TE', 0, -6], ['WR3', 0, 7], ['WR1', 0, -14], ...OL],
  Flexbone: [['QB', -1, 0], ['FB', -4, 0], ['RB', -2, -5], ['WR3', -2, 5], ['WR1', 0, -20], ['WR2', 0, 20], ...OL],
};

export interface Concept {
  name: string;
  type: PlayType;
  /** who gets the ball (first choice) */
  target: Role;
  /** depth of the throw in yards (0 for runs) */
  depth: number;
  /** run direction: -1 left, 0 middle, 1 right */
  dir?: number;
  desc: string;
}

export const CONCEPTS: Record<string, Concept> = {
  'Inside Zone': { name: 'Inside Zone', type: 'run_in', target: 'RB', depth: 0, dir: 0, desc: 'Back reads the interior blocks and cuts.' },
  Power: { name: 'Power', type: 'run_in', target: 'RB', depth: 0, dir: 1, desc: 'Pulling guard leads through the hole.' },
  Dive: { name: 'Dive', type: 'run_in', target: 'FB', depth: 0, dir: 0, desc: 'Quick hit straight ahead.' },
  Counter: { name: 'Counter', type: 'run_in', target: 'RB', depth: 0, dir: -1, desc: 'Fake one way, run the other.' },
  Trap: { name: 'Trap', type: 'run_in', target: 'RB', depth: 0, dir: 0, desc: 'Let a lineman in, then trap him.' },
  'Outside Zone': { name: 'Outside Zone', type: 'run_out', target: 'RB', depth: 0, dir: 1, desc: 'Stretch the defense to the edge.' },
  Toss: { name: 'Toss', type: 'run_out', target: 'RB', depth: 0, dir: -1, desc: 'Pitch to the back running wide.' },
  Sweep: { name: 'Sweep', type: 'run_out', target: 'WR3', depth: 0, dir: 1, desc: 'Receiver takes a handoff around the end.' },
  'Read Option': { name: 'Read Option', type: 'option', target: 'RB', depth: 0, dir: 0, desc: 'QB reads the end: hand off or keep.' },
  'Triple Option': { name: 'Triple Option', type: 'option', target: 'FB', depth: 0, dir: 1, desc: 'Dive, keep or pitch.' },
  'QB Keeper': { name: 'QB Keeper', type: 'option', target: 'QB', depth: 0, dir: -1, desc: 'Designed quarterback run.' },
  'RB Screen': { name: 'RB Screen', type: 'screen', target: 'RB', depth: -2, desc: 'Let the rush in, dump it to the back.' },
  'WR Bubble': { name: 'WR Bubble', type: 'screen', target: 'WR3', depth: -1, desc: 'Quick throw to the slot behind blockers.' },
  Slants: { name: 'Slants', type: 'quick', target: 'WR1', depth: 6, desc: 'Fast inside break, ball out quick.' },
  'Quick Out': { name: 'Quick Out', type: 'quick', target: 'WR2', depth: 5, desc: 'Short throw to the sideline.' },
  Hitch: { name: 'Hitch', type: 'quick', target: 'WR1', depth: 6, desc: 'Stop and turn, easy completion.' },
  'Curl Flat': { name: 'Curl Flat', type: 'short', target: 'WR2', depth: 10, desc: 'Curl over the flat route.' },
  Mesh: { name: 'Mesh', type: 'short', target: 'WR3', depth: 6, desc: 'Crossing routes rub off defenders.' },
  Stick: { name: 'Stick', type: 'short', target: 'TE', depth: 7, desc: 'Settle in the hole in the zone.' },
  'TE Drag': { name: 'TE Drag', type: 'short', target: 'TE', depth: 5, desc: 'Tight end crosses underneath.' },
  Dig: { name: 'Dig', type: 'medium', target: 'WR1', depth: 15, desc: 'Deep in-cut behind the linebackers.' },
  Smash: { name: 'Smash', type: 'medium', target: 'WR3', depth: 16, desc: 'Corner route over a hitch.' },
  Comeback: { name: 'Comeback', type: 'medium', target: 'WR2', depth: 15, desc: 'Sell deep, come back to the ball.' },
  Seam: { name: 'Seam', type: 'medium', target: 'TE', depth: 18, desc: 'Up the seam between safeties.' },
  'Four Verticals': { name: 'Four Verticals', type: 'deep', target: 'WR3', depth: 25, desc: 'Everyone goes deep.' },
  Post: { name: 'Post', type: 'deep', target: 'WR1', depth: 28, desc: 'Deep cut to the middle of the field.' },
  'Go Route': { name: 'Go Route', type: 'deep', target: 'WR2', depth: 35, desc: 'Straight down the sideline.' },
  'Post Wheel': { name: 'Post Wheel', type: 'deep', target: 'RB', depth: 24, desc: 'Back wheels up the sideline.' },
  'PA Boot': { name: 'PA Boot', type: 'pa_short', target: 'TE', depth: 8, desc: 'Fake the run, QB rolls out.' },
  'PA Flat': { name: 'PA Flat', type: 'pa_short', target: 'FB', depth: 4, desc: 'Fake the run, fullback leaks to the flat.' },
  'PA Post': { name: 'PA Post', type: 'pa_deep', target: 'WR1', depth: 30, desc: 'Fake the run, shot down the middle.' },
  'PA Deep Cross': { name: 'PA Deep Cross', type: 'pa_deep', target: 'WR2', depth: 22, desc: 'Fake the run, deep crossing route.' },
};

/** Formations and concepts in each offensive scheme's playbook. */
export const SCHEME_BOOKS: Record<string, { formations: string[]; concepts: string[] }> = {
  'Air Raid': { formations: ['Shotgun Spread', 'Shotgun Trips', 'Empty'], concepts: ['Inside Zone', 'Outside Zone', 'RB Screen', 'WR Bubble', 'Slants', 'Quick Out', 'Mesh', 'Stick', 'Curl Flat', 'Smash', 'Dig', 'Four Verticals', 'Post', 'Go Route'] },
  'Spread Option': { formations: ['Shotgun Spread', 'Shotgun Trips', 'Pistol'], concepts: ['Inside Zone', 'Read Option', 'QB Keeper', 'Outside Zone', 'WR Bubble', 'Slants', 'Stick', 'Curl Flat', 'Seam', 'Post', 'PA Post'] },
  'Pro Style': { formations: ['I-Form', 'Singleback', 'Pro Set', 'Shotgun Spread'], concepts: ['Power', 'Inside Zone', 'Toss', 'Counter', 'Slants', 'Curl Flat', 'Dig', 'Comeback', 'Post', 'PA Boot', 'PA Post', 'TE Drag'] },
  'West Coast': { formations: ['Singleback', 'Shotgun Spread', 'Pro Set'], concepts: ['Inside Zone', 'Outside Zone', 'RB Screen', 'Slants', 'Quick Out', 'Mesh', 'TE Drag', 'Curl Flat', 'Dig', 'PA Boot', 'Post'] },
  'Power Run': { formations: ['I-Form', 'Pro Set', 'Singleback'], concepts: ['Power', 'Dive', 'Counter', 'Toss', 'Trap', 'Outside Zone', 'PA Flat', 'PA Post', 'Curl Flat', 'TE Drag', 'Seam'] },
  Pistol: { formations: ['Pistol', 'Shotgun Spread', 'Singleback'], concepts: ['Inside Zone', 'Outside Zone', 'Read Option', 'Counter', 'Slants', 'Stick', 'Dig', 'PA Boot', 'PA Post', 'Go Route'] },
  Flexbone: { formations: ['Flexbone'], concepts: ['Triple Option', 'Dive', 'Toss', 'QB Keeper', 'Counter', 'PA Post', 'PA Deep Cross', 'Seam', 'Curl Flat'] },
  RPO: { formations: ['Shotgun Spread', 'Shotgun Trips', 'Pistol'], concepts: ['Inside Zone', 'Read Option', 'WR Bubble', 'Slants', 'Stick', 'Smash', 'Seam', 'Post', 'PA Post', 'RB Screen'] },
};

export interface OffPlay { id: string; formation: string; concept: string }

/** Every formation x concept pair in a scheme (a concept that needs a missing role falls back to the closest one). */
export function playbookFor(scheme: string): OffPlay[] {
  const book = SCHEME_BOOKS[scheme] ?? SCHEME_BOOKS['Pro Style'];
  const out: OffPlay[] = [];
  for (const f of book.formations) for (const c of book.concepts) out.push({ id: `${f}|${c}`, formation: f, concept: c });
  // everyone can pound it in from the goal line
  for (const c of ['Dive', 'Power', 'PA Flat']) out.push({ id: `Goal Line|${c}`, formation: 'Goal Line', concept: c });
  return out;
}

export const playOf = (id: string): OffPlay => { const [formation, concept] = id.split('|'); return { id, formation, concept }; };

/** The player role who actually gets the ball for a concept in a formation. */
export function targetRole(formation: string, concept: string): Role {
  const roles = new Set(FORMATIONS[formation].map(r => r[0]));
  const want = CONCEPTS[concept].target;
  if (roles.has(want)) return want;
  const fallback: Record<Role, Role[]> = {
    FB: ['RB', 'TE'], WR3: ['TE', 'WR1'], TE: ['WR3', 'RB'], RB: ['FB', 'WR3'], WR1: ['WR2'], WR2: ['WR1'], QB: ['QB'],
    LT: ['LT'], LG: ['LG'], C: ['C'], RG: ['RG'], RT: ['RT'],
  };
  return fallback[want].find(r => roles.has(r)) ?? 'RB';
}

/* ---------------- defense ---------------- */

export interface DefCall {
  id: string;
  name: string;
  /** defenders near the line */
  box: number;
  rushers: number;
  coverage: 'man' | 'zone';
  /** deep safeties */
  deep: 0 | 1 | 2 | 3;
  desc: string;
}

export const DEF_CALLS: DefCall[] = [
  { id: 'cover3', name: 'Cover 3', box: 7, rushers: 4, coverage: 'zone', deep: 1, desc: 'Three deep, four under. Solid against everything.' },
  { id: 'cover2', name: 'Cover 2', box: 6, rushers: 4, coverage: 'zone', deep: 2, desc: 'Two deep safeties. Takes away the deep ball, soft in the middle.' },
  { id: 'cover4', name: 'Cover 4', box: 6, rushers: 4, coverage: 'zone', deep: 2, desc: 'Quarters coverage. Strong against deep passes.' },
  { id: 'cover1', name: 'Cover 1 Man', box: 7, rushers: 4, coverage: 'man', deep: 1, desc: 'Man coverage with one deep safety.' },
  { id: 'firezone', name: 'Fire Zone Blitz', box: 7, rushers: 5, coverage: 'zone', deep: 1, desc: 'Five rushers, zone behind. Pressure with some safety.' },
  { id: 'cover0', name: 'Cover 0 Blitz', box: 8, rushers: 6, coverage: 'man', deep: 0, desc: 'All-out blitz, nobody deep. Boom or bust.' },
  { id: 'runstop', name: 'Run Stop', box: 8, rushers: 4, coverage: 'man', deep: 1, desc: 'Eight in the box to stuff the run.' },
  { id: 'prevent', name: 'Prevent', box: 5, rushers: 3, coverage: 'zone', deep: 3, desc: 'Give up short stuff, never the big play.' },
];
export const defCallOf = (id: string) => DEF_CALLS.find(d => d.id === id) ?? DEF_CALLS[0];

/** How often each defensive scheme blitzes or plays two-deep (multipliers on the coordinator's choices). */
export const DEF_STYLE: Record<string, Partial<Record<string, number>>> = {
  '4-3': { cover3: 1.3, cover1: 1.1 },
  '3-4': { firezone: 1.6, cover0: 1.3 },
  Nickel: { cover1: 1.4, cover4: 1.3, runstop: 0.7 },
  '3-3-5': { firezone: 1.8, cover0: 1.4, cover3: 1.1 },
  '46': { runstop: 1.8, cover0: 1.4, cover1: 1.2 },
  'Tampa 2': { cover2: 2, cover4: 1.2, cover0: 0.6 },
};
