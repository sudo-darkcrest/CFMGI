// Plays drawn in the play designer. Each custom play becomes a formation and
// a concept the game engine understands: the first read decides the throw
// type and depth, run plays use the chosen ball carrier and direction.

import { CONCEPTS, FORMATIONS, playbookFor, type Concept, type OffPlay, type PlayType, type Role } from '../data/playbook';
import type { CustomPlay, League, Team } from './types';

export interface RouteDef { name: string; depth: number; desc: string; for: 'wr' | 'back' | 'all'; path: [number, number][] }

/** The route tree. path = [yards downfield, yards toward the middle] from where the player lines up. */
export const ROUTES: Record<string, RouteDef> = {
  hitch: { name: 'Hitch', depth: 6, desc: 'Six yards and turn around', for: 'all', path: [[6, 0], [5, 0.5]] },
  slant: { name: 'Slant', depth: 6, desc: 'Two steps and break inside', for: 'all', path: [[2, 0], [7, 5]] },
  flat: { name: 'Flat', depth: 3, desc: 'Out to the sideline, short', for: 'all', path: [[1, 0], [3, -7]] },
  out: { name: 'Out', depth: 8, desc: 'Eight yards, break to the sideline', for: 'all', path: [[8, 0], [8, -6]] },
  drag: { name: 'Drag', depth: 5, desc: 'Shallow cross underneath', for: 'all', path: [[2, 0], [5, 12]] },
  curl: { name: 'Curl', depth: 11, desc: 'Twelve yards and settle back', for: 'all', path: [[12, 0], [10, 2]] },
  dig: { name: 'Dig', depth: 15, desc: 'Deep in-cut behind the linebackers', for: 'all', path: [[15, 0], [15, 10]] },
  comeback: { name: 'Comeback', depth: 15, desc: 'Sell deep, come back to the sideline', for: 'wr', path: [[17, 0], [14, -3]] },
  corner: { name: 'Corner', depth: 18, desc: 'Up and out to the pylon', for: 'all', path: [[12, 0], [20, -7]] },
  seam: { name: 'Seam', depth: 18, desc: 'Straight up between the safeties', for: 'all', path: [[20, 1]] },
  post: { name: 'Post', depth: 28, desc: 'Deep cut toward the goal posts', for: 'all', path: [[12, 0], [28, 9]] },
  go: { name: 'Go', depth: 35, desc: 'Run straight past everybody', for: 'all', path: [[35, 0]] },
  wheel: { name: 'Wheel', depth: 24, desc: 'Out to the flat, then turn upfield', for: 'back', path: [[2, -5], [24, -7]] },
  screen: { name: 'Screen', depth: -2, desc: 'Slip behind the line for a quick throw', for: 'all', path: [[-1, -3]] },
  block: { name: 'Stay in and block', depth: 0, desc: 'Helps pass protection', for: 'all', path: [[-1, 0]] },
};

export const SKILL_ROLES: Role[] = ['RB', 'FB', 'WR1', 'WR2', 'WR3', 'TE'];
export const cid = (p: CustomPlay) => `custom:${p.id}`;

/** Work out the concept a custom play stands for. */
export function conceptOf(p: CustomPlay): Concept {
  if (p.kind === 'run') {
    const outside = p.routes[p.carrier ?? 'RB'] === 'outside';
    return { name: p.name, type: p.carrier === 'QB' ? 'option' : outside ? 'run_out' : 'run_in', target: (p.carrier ?? 'RB') as Role, depth: 0, dir: p.dir ?? 0, desc: 'Your own design.' };
  }
  const first = (p.reads[0] ?? 'WR1') as Role;
  const route = ROUTES[p.routes[first] ?? 'hitch'] ?? ROUTES.hitch;
  const d = route.depth;
  let type: PlayType = p.kind === 'screen' || d < 0 ? 'screen' : d <= 6 ? 'quick' : d <= 11 ? 'short' : d <= 18 ? 'medium' : 'deep';
  if (p.playAction && type !== 'screen') type = d <= 11 ? 'pa_short' : 'pa_deep';
  return { name: p.name, type, target: first, depth: Math.max(d, -2), desc: 'Your own design.' };
}

/** Make the engine aware of the user's custom plays. Cheap; call whenever plays may have changed. */
export function registerCustomPlays(lg: League) {
  for (const p of lg.customPlays ?? []) {
    FORMATIONS[cid(p)] = p.spots as [Role, number, number][];
    CONCEPTS[cid(p)] = conceptOf(p);
  }
}

/** A team's whole playbook: its scheme's plays plus (for you) the plays you designed. */
export function teamBook(lg: League, t: Team): OffPlay[] {
  const book = playbookFor(t.offScheme);
  if (t.id !== lg.userTeamId || !lg.customPlays?.length) return book;
  registerCustomPlays(lg);
  return [...book, ...lg.customPlays.map(p => ({ id: `${cid(p)}|${cid(p)}`, formation: cid(p), concept: cid(p) }))];
}

/** Legal formation: seven on the line, QB behind the center, nobody on top of anybody. Returns problems ('' = legal). */
export function formationProblem(spots: CustomPlay['spots']): string {
  const onLine = spots.filter(([, x]) => x >= -1.2).length;
  if (onLine < 7) return `Only ${onLine} players on the line of scrimmage. You need at least 7.`;
  const qb = spots.find(s => s[0] === 'QB');
  if (!qb || qb[1] > -0.5 || Math.abs(qb[2]) > 3) return 'The quarterback must line up behind the center.';
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) {
    if (Math.hypot(spots[i][1] - spots[j][1], spots[i][2] - spots[j][2]) < 1.5) return `${spots[i][0]} and ${spots[j][0]} are standing on top of each other.`;
  }
  return '';
}
