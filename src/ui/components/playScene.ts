// Turns one play log entry into a little film script: where all 22 players and the
// ball are at every moment, and what each player is doing. No drawing in here.
// x = yards across the field (0-120, end zones included), y = yards from the far
// sideline, z = height. The offense always attacks to the right. Times are seconds.

import { CONCEPTS, defCallOf, FORMATIONS, playOf } from '../../data/playbook';
import type { PlayLog } from '../../engine/types';

export const W = 120, H = 53.3, MID = H / 2;
export type Pt = [number, number];
export type Act = 'ready' | 'stand' | 'stance' | 'split' | 'under' | 'run' | 'block' | 'fall' | 'dive' | 'cele' | 'carry' | 'drop' | 'throw' | 'catch' | 'kick' | 'kneel';
/** pictures in each one-time move, and how long it takes */
const MOVE: Partial<Record<Act, number>> = { throw: 0.55, catch: 0.4, kick: 0.5, fall: 0.38, dive: 0.38 };

interface Key { t: number; x: number; y: number }
interface Cue { t: number; until: number; act: Act; face?: number }
export interface Actor {
  id: string; label: string; side: 'o' | 'd'; big: boolean;
  keys: Key[]; cues: Cue[];
  /** pose while standing still */
  rest: Act;
  /** which way they look while standing still or backing up (degrees, 0 = right, 90 = up the screen) */
  face: number;
  /** backs up facing `face` until this time */
  backUntil?: number;
  /** real player in this spot */
  pid?: number;
}
type BallPart = { t: number; hold: string } | { t: number; end: number; from: [number, number, number]; to: [number, number, number]; arc: number };
export interface Scene {
  actors: Actor[]; ball: BallPart[]; los: number; first: number | null; label: string;
  snap: number; dur: number; flag?: Pt; posts: boolean;
}
export interface Look { x: number; y: number; act: Act; step: number; face: number; moving: boolean }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const inY = (y: number) => clamp(y, 1.5, H - 1.5);
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** linemen stand a little wider apart than in real life so each one can be seen */
const spread = (y: number) => (Math.abs(y) <= 8 ? y * 1.5 : y);
const RUN = 8.2; // yards per second

function rawAt(k: Key[], t: number): Pt {
  if (t <= k[0].t) return [k[0].x, k[0].y];
  for (let i = 1; i < k.length; i++) if (t <= k[i].t) {
    const f = (t - k[i - 1].t) / Math.max(1e-6, k[i].t - k[i - 1].t);
    return [lerp(k[i - 1].x, k[i].x, f), lerp(k[i - 1].y, k[i].y, f)];
  }
  const e = k[k.length - 1];
  return [e.x, e.y];
}
/** where an actor is; corners in the path are rounded off */
export function posAt(a: Actor, t: number): Pt {
  let x = 0, y = 0;
  for (const d of [-0.12, -0.06, 0, 0.06, 0.12]) { const p = rawAt(a.keys, t + d); x += p[0]; y += p[1]; }
  return [x / 5, y / 5];
}

export function lookAt(s: Scene, a: Actor, t: number): Look {
  const [x, y] = posAt(a, t);
  const [x0, y0] = posAt(a, t - 0.05), [x1, y1] = posAt(a, t + 0.05);
  const v = Math.hypot(x1 - x0, y1 - y0) / 0.1, moving = v > 0.9;
  const way = Math.atan2(-(y1 - y0), x1 - x0) * 180 / Math.PI;
  const back = t < (a.backUntil ?? -1);
  let face = moving && !back ? way : a.face;
  const cue = a.cues.find(c => t >= c.t && t < c.until);
  if (cue) {
    const len = MOVE[cue.act];
    face = cue.face ?? (len ? facing(a, cue.t, a.face) : face);
    return { x, y, act: cue.act, step: len ? clamp((t - cue.t) / len, 0, 1) : (t * 1.6 + hash(a.id)) % 1, face, moving };
  }
  const has = holderAt(s, t) === a.id;
  if (!moving) return { x, y, act: has ? 'drop' : a.rest === 'stance' && t > s.snap + 0.1 ? 'ready' : a.rest, step: 0, face, moving };
  // legs turn over with the ground covered, so feet don't slide
  let run = 0;
  for (let u = Math.max(0, t - 6), p = posAt(a, u); u < t; u += 0.1) { const q = posAt(a, Math.min(t, u + 0.1)); run += dist(p, q); p = q; }
  const step = (run / (has && back ? 3 : 4.6) + hash(a.id)) % 1;
  return { x, y, act: has ? (back ? 'drop' : 'carry') : 'run', step: back ? 1 - step - 1e-6 : step, face, moving };
}
function facing(a: Actor, t: number, still: number) {
  const p = posAt(a, t - 0.15), q = posAt(a, t);
  return dist(p, q) > 0.1 ? Math.atan2(-(q[1] - p[1]), q[0] - p[0]) * 180 / Math.PI : still;
}
const hash = (id: string) => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 997; return h / 997; };

function partAt(s: Scene, t: number) { let p = s.ball[0]; for (const b of s.ball) if (b.t <= t) p = b; return p; }
export function holderAt(s: Scene, t: number): string | null { const p = partAt(s, t); return 'hold' in p ? p.hold : null; }
export function ballAt(s: Scene, t: number): { x: number; y: number; z: number; held: boolean; flying: boolean } {
  const p = partAt(s, t);
  if ('hold' in p) { const [x, y] = posAt(s.actors.find(a => a.id === p.hold)!, t); return { x, y, z: 1, held: true, flying: false }; }
  const f = clamp((t - p.t) / Math.max(1e-6, p.end - p.t), 0, 1);
  return { x: lerp(p.from[0], p.to[0], f), y: lerp(p.from[1], p.to[1], f), z: lerp(p.from[2], p.to[2], f) + p.arc * 4 * f * (1 - f), held: false, flying: f < 1 };
}

/* ---------------- building blocks ---------------- */
const actor = (id: string, side: 'o' | 'd', big: boolean, x: number, y: number, rest: Act, label = ''): Actor =>
  ({ id, label, side, big, keys: [{ t: 0, x: clamp(x, 1, W - 1), y: inY(y) }], cues: [], rest, face: side === 'o' ? 0 : 180 });
const last = (a: Actor) => a.keys[a.keys.length - 1];
/** stay put until t, then go to a spot, arriving at `end` (or at running speed) */
function go(a: Actor, t: number, x: number, y: number, end?: number) {
  const k = last(a), to: Pt = [clamp(x, 0.5, W - 0.5), inY(y)];
  if (t > k.t) a.keys.push({ t, x: k.x, y: k.y });
  const at = end ?? Math.max(t, k.t) + dist([k.x, k.y], to) / RUN;
  a.keys.push({ t: Math.max(at, last(a).t + 0.01), x: to[0], y: to[1] });
  return last(a).t;
}
/** head for a spot and stop at `end`, however far they got without running faster than a person can */
function toward(a: Actor, t: number, x: number, y: number, end: number, top = 9) {
  const k = last(a), f = Math.min(1, (top * (end - t)) / Math.max(0.01, dist([k.x, k.y], [x, y])));
  return go(a, t, lerp(k.x, x, f), lerp(k.y, y, f), end);
}
/** forget everything planned after t */
function cut(a: Actor, t: number) { const [x, y] = rawAt(a.keys, t); a.keys = a.keys.filter(k => k.t < t); a.keys.push({ t, x, y }); }
const cue = (a: Actor, t: number, act: Act, len = MOVE[act] ?? 1, face?: number) => { a.cues.push({ t, until: t + len, act, face }); a.cues.sort((p, q) => p.t - q.t); };

/** The chase: `men` run at the ball carrier from their own start times. One or two get there at `end` and tackle. */
function chase(men: { a: Actor; from: number }[], c: Actor, end: number, tackle: boolean, prefer?: Actor, speed = 7.4) {
  const spot = rawAt(c.keys, end);
  const need = (m: { a: Actor; from: number }) => dist(rawAt(m.a.keys, m.from), spot) / Math.max(0.15, end - m.from);
  const order = [...men].sort((p, q) => (q.a === prefer ? 1 : 0) - (p.a === prefer ? 1 : 0) || need(p) - need(q));
  const hit = tackle ? order.slice(0, order.length > 1 && need(order[1]) < 9 ? 2 : 1) : [];
  const from = c.side === 'o' ? 1 : -1; // defenders come from the front
  hit.forEach((m, i) => {
    cut(m.a, m.from);
    const p = last(m.a), aim: Pt = [spot[0] + (p.x >= spot[0] ? 0.7 : -0.7) + i * 0.3 * from, spot[1] + (p.y > spot[1] ? 0.5 : -0.5) * (i ? 1.6 : 1)];
    const gap = dist([p.x, p.y], aim), leave = Math.max(m.from, end + i * 0.12 - gap / RUN);
    go(m.a, leave, aim[0], aim[1], end + i * 0.12);
    cue(m.a, end - 0.16 + i * 0.12, 'dive', 9);
    m.a.backUntil = Math.min(m.a.backUntil ?? 0, leave);
  });
  for (const m of men) {
    if (hit.includes(m)) continue;
    cut(m.a, m.from); m.a.backUntil = Math.min(m.a.backUntil ?? 0, m.from);
    const lag = 2.6 + hash(m.a.id) * 2.2, sp = speed * (0.82 + hash(m.a.id + 'v') * 0.2), side = (hash(m.a.id + 's') - 0.5) * 5;
    for (let t = m.from; t < end + 0.35; t += 0.2) {
      const p = last(m.a), [bx, by] = rawAt(c.keys, Math.min(end, t + 0.35));
      const tx = bx + (p.x > bx ? 1 : -1) * lag * 0.7, ty = inY(by + side), d = dist([p.x, p.y], [tx, ty]);
      if (d < 0.6) { m.a.keys.push({ t: t + 0.2, x: p.x, y: p.y }); continue; }
      const f = Math.min(1, (sp * 0.2) / d);
      m.a.keys.push({ t: t + 0.2, x: lerp(p.x, tx, f), y: lerp(p.y, ty, f) });
    }
  }
}

/** what happens once the carrier gets where they are going */
function finish(c: Actor, end: number, how: 'tackle' | 'score' | 'safe', mates: Actor[] = []) {
  if (how === 'tackle') { cue(c, end, 'fall', 9); return end + 1.0; }
  if (how === 'score') {
    const k = last(c), on = c.side === 'o' ? 1 : -1, stop = go(c, end, clamp(k.x + on * 4, 2.5, W - 2.5), k.y);
    cue(c, stop + 0.1, 'cele', 9, -90);
    mates.slice(0, 2).forEach((m, i) => { cut(m, end - 0.3); toward(m, end - 0.3, last(c).x - on * (1.6 + i), last(c).y + (i ? 1.8 : -1.8), stop + 0.3 + i * 0.2); cue(m, stop + 0.5 + i * 0.2, 'cele', 9, -90); });
    return stop + 1.3;
  }
  return end + 0.8;
}
const fly = (s: Scene, t: number, end: number, from: [number, number, number], to: [number, number, number], arc: number) => { s.ball.push({ t, end, from, to, arc }); return end; };
/** a ball on the grass takes a couple of hops */
function bounce(s: Scene, t: number, x: number, y: number, dx: number, dy: number) {
  fly(s, t, t + 0.32, [x, y, 0.15], [x + dx, inY(y + dy), 0.15], 0.8);
  return fly(s, t + 0.32, t + 0.6, [x + dx, inY(y + dy), 0.15], [x + dx * 1.5, inY(y + dy * 1.5), 0.15], 0.3);
}

/** a loose ball: pops out, and the nearest player of `men` falls on it */
function fumble(s: Scene, t: number, x: number, y: number, men: Actor[]) {
  const by = y + (y > MID ? -3 : 3);
  const rest = bounce(s, t, x, y, 1.4, (by - y) / 1.5);
  const at: Pt = [x + 2.1, inY(by)];
  const free = men.filter(m => !m.cues.some(c => c.act === 'dive')).sort((p, q) => dist(rawAt(p.keys, t), at) - dist(rawAt(q.keys, t), at));
  const m = free[0];
  if (!m) return rest + 0.6;
  cut(m, t); const got = Math.max(rest, t + dist([last(m).x, last(m).y], at) / 9);
  go(m, t, at[0], at[1], got); cue(m, got - 0.1, 'dive', 9);
  return got + 0.9;
}

/* ---------------- kicks ---------------- */
const KICK_LABEL: Record<string, string> = { kickoff: 'Kickoff', onside: 'Onside kick', punt: 'Punt', fg: 'Field goal', xp: 'Extra point' };

function kickScene(p: PlayLog): Scene {
  const free = p.kind === 'kickoff' || p.kind === 'onside', place = p.kind === 'fg' || p.kind === 'xp';
  const los = free ? 45 : clamp(p.kind === 'xp' ? 107 : 10 + p.yl, 11, 109);
  const s: Scene = { actors: [], ball: [], los, first: null, label: KICK_LABEL[p.kind] ?? p.kind, snap: 0.5, dur: 3, posts: place };
  const O: Actor[] = [], D: Actor[] = [], T = s.snap;
  const add = (l: Actor[], a: Actor) => { l.push(a); s.actors.push(a); return a; };

  if (free) {
    const k = add(O, actor('K', 'o', false, los - 8, MID - 2, 'stand', 'K'));
    for (let i = 0; i < 10; i++) add(O, actor(`o${i}`, 'o', false, los - 1.2, 4.5 + (i + (i > 4 ? 1.1 : 0)) * 4.1, 'ready'));
    const hit = go(k, T, los - 0.6, MID - 0.2, T + 1.0); cue(k, hit - 0.2, 'kick', 0.5, 0);
    s.ball.push({ t: 0, end: 0.01, from: [los, MID, 0.2], to: [los, MID, 0.2], arc: 0 });
    if (p.kind === 'onside') {
      for (let i = 0; i < 11; i++) add(D, actor(`d${i}`, 'd', false, los + 10.5 + (i % 2) * 2.5, 6 + i * 4.1, 'ready'));
      const at: Pt = [los + 10.5, MID + 9], stop = fly(s, hit, hit + 0.55, [los, MID, 0.2], [los + 6, MID + 5, 0.15], 0.7);
      fly(s, stop, stop + 0.5, [los + 6, MID + 5, 0.15], [at[0], at[1], 0.15], 1.6);
      const end = stop + 0.55, ours = /recovered by/.test(p.text);
      const near = (l: Actor[]) => [...l].sort((a, b) => dist(rawAt(a.keys, hit), at) - dist(rawAt(b.keys, hit), at)).slice(0, 4);
      [...near(O.slice(1)), ...near(D)].forEach((a, i) => { const first = a.side === (ours ? 'o' : 'd') && (i % 4) === 0; go(a, hit - (a.side === 'o' ? 0.1 : -0.2), at[0] + (first ? 0 : ((i % 3) - 1) * 1.5), at[1] + (first ? 0 : (i % 2 ? 1.2 : -1.2)), end + (first ? 0 : 0.15 + (i % 4) * 0.08)); cue(a, end - 0.15 + (first ? 0 : 0.15 + (i % 4) * 0.08), 'dive', 9); });
      s.dur = end + 1.2;
      return s;
    }
    for (let i = 0; i < 10; i++) add(D, actor(`d${i}`, 'd', i < 5, i < 5 ? los + 14 : i < 8 ? los + 32 : los + 48, i < 5 ? 8 + i * 9.3 : i < 8 ? 12 + (i - 5) * 14.6 : MID + (i === 8 ? -7 : 7), 'ready'));
    const deep = p.result === 'touchback', catchX = deep ? 117 : 108;
    const ret = add(D, actor('RET', 'd', false, 108, MID, 'ready', 'KR')); ret.pid = p.carrier;
    const down = fly(s, hit, hit + 1.75, [los, MID, 0.2], [catchX, MID + (deep ? 4 : 0), deep ? 0.2 : 1.6], 13);
    O.forEach((a, i) => { if (i) toward(a, hit - 0.45, 96 - hash(a.id) * 9, last(a).y, down + 0.9); });
    D.slice(0, 10).forEach(a => toward(a, hit + 0.3, last(a).x + (a.big ? 16 : 6), lerp(last(a).y, MID, 0.35), down + 0.2));
    if (deep) { ret.face = 180; bounce(s, down, 117, MID + 4, 1.2, 1); s.dur = down + 0.9; return s; }
    cue(ret, down - 0.22, 'catch', 0.4, 180); s.ball.push({ t: down, hold: 'RET' });
    returnRun(s, ret, down, p.result === 'td' ? 10 : 110 - p.yards, p.result === 'td', O, D);
    return s;
  }

  // punts and place kicks: two lines, then the kicker's battery
  const lane = [-6, -4, -2, 0, 2, 4, 6];
  lane.forEach((y, i) => { const a = add(O, actor(`o${i}`, 'o', true, los - 0.8, MID + spread(y), 'stance')); if (place || i % 2) { go(a, T, los - 0.6, last(a).y, T + 0.2); cue(a, T + 0.1, 'block', place ? 9 : 0.9, 0); } });
  lane.concat(place ? [-8, 8] : []).forEach((y, i) => { const a = add(D, actor(`d${i}`, 'd', true, los + 0.9, MID + spread(y) + 0.5, 'stance')); go(a, T, los + 0.5, last(a).y, T + 0.25); cue(a, T + 0.12, 'block', place ? 9 : 1.0, 180); });
  s.ball.push({ t: 0, end: 0.01, from: [los - 0.2, MID, 0.2], to: [los - 0.2, MID, 0.2], arc: 0 });
  if (place) {
    for (const y of [-9, 9]) add(O, actor(`w${y}`, 'o', false, los - 1.5, MID + y, 'ready'));
    const h = add(O, actor('H', 'o', false, los - 7.4, MID + 0.6, 'kneel', 'H')); h.face = 0; cue(h, 0, 'under', T + 0.35, 0);
    const k = add(O, actor('K', 'o', false, los - 10.5, MID - 2, 'stand', 'K'));
    for (const y of [-6, 6]) add(D, actor(`s${y}`, 'd', false, los + 5, MID + y, 'ready'));
    const set = fly(s, T, T + 0.35, [los - 0.2, MID, 0.4], [los - 7, MID, 0.4], 0.3);
    const hit = go(k, set + 0.1, los - 7.6, MID - 0.2, set + 0.65); cue(k, hit - 0.2, 'kick', 0.5, 0);
    const good = p.result === 'good', wide = (hash(p.text) > 0.5 ? 1 : -1), far = 120 - los + 7, t = 0.9 + far / 45;
    const end = fly(s, hit, hit + t, [los - 7, MID, 0.2], [122, MID + (good ? (hash(p.text) - 0.5) * 3 : wide * 5.2), good ? 5 : 5.5], 4 + far / 9);
    cue(k, end, good ? 'cele' : 'stand', 9, good ? -90 : 0);
    if (good) O.slice(0, 7).forEach((a, i) => { if (i % 2) { a.cues = [{ t: T + 0.1, until: end + i * 0.05, act: 'block', face: 0 }]; cue(a, end + i * 0.05, 'cele', 9, -90); } });
    s.dur = end + 0.9;
    return s;
  }
  const k = add(O, actor('P', 'o', false, los - 13, MID, 'ready', 'P'));
  for (const y of [-19, 19]) add(O, actor(`g${y}`, 'o', false, los - 1, MID + y, 'split'));
  add(O, actor('pp', 'o', false, los - 6, MID + 2, 'ready'));
  for (const y of [-17.6, 17.6]) add(D, actor(`j${y}`, 'd', false, los + 1.6, MID + y, 'ready'));
  const blocked = /BLOCKED/.test(p.text), land = clamp(los + p.yards, los + 5, 117);
  add(D, actor('x', 'd', false, los + 8, MID - 4, 'ready'));
  const ret = add(D, actor('RET', 'd', false, Math.min(109, land + 1), MID, 'ready', 'PR')); ret.face = 180;
  const got = fly(s, T, T + 0.45, [los - 0.2, MID, 0.4], [los - 13, MID, 1.2], 0.6); s.ball.push({ t: got, hold: 'P' });
  const hit = go(k, got + 0.1, los - 10.5, MID, got + 0.65); cue(k, hit - 0.2, 'kick', 0.5, 0);
  if (blocked) {
    const r = D[3]; r.cues = []; r.keys.length = 1; go(r, T, los - 9, MID + 0.4, hit + 0.08); cue(r, hit - 0.12, 'dive', 9);
    const f = fly(s, hit, hit + 0.3, [los - 10, MID, 0.8], [los - 9, MID, 1.6], 0.4);
    const g = fly(s, f, f + 0.55, [los - 9, MID, 1.6], [los - 15, MID + 5, 0.15], 1.5); bounce(s, g, los - 15, MID + 5, -1.5, 1);
    const m = D[4]; m.cues = []; go(m, T + 0.4, los - 17, MID + 6, g + 0.6); cue(m, g + 0.5, 'dive', 9);
    s.dur = g + 1.6;
    return s;
  }
  const down = fly(s, hit, hit + 1.2 + p.yards / 55, [los - 10, MID, 0.6], [land, MID, p.result === 'touchback' ? 0.15 : 1.6], 12);
  O.forEach((a, i) => { if (a !== k) toward(a, a.id[0] === 'g' ? T + 0.05 : T + 0.6 + (i % 3) * 0.12, land - 5 - hash(a.id) * 10, lerp(last(a).y, MID, 0.55), down + 0.15); });
  D.slice(0, 7).forEach(a => toward(a, T + 1.1, Math.min(land - 6, los + 12 + hash(a.id) * 8), last(a).y, down + 0.3));
  if (p.result === 'touchback') { bounce(s, down, land, MID, 1.3, 1); s.dur = down + 1; return s; }
  const back = +(/returned (\d+)/.exec(p.text)?.[1] ?? 0);
  cue(ret, down - 0.22, 'catch', 0.4, 180); s.ball.push({ t: down, hold: 'RET' });
  if (!back) { s.dur = down + 0.9; return s; }
  returnRun(s, ret, down, land - back, false, O, D);
  return s;
}

/** a kick or interception going the other way (to the left) */
function returnRun(s: Scene, c: Actor, t: number, toX: number, score: boolean, O: Actor[], D: Actor[]) {
  cut(c, t); c.backUntil = undefined;
  const k = last(c), len = Math.abs(k.x - toX), y = inY(k.y + (k.y > MID ? -1 : 1) * Math.min(13, len * 0.35));
  const time = len / RUN * (len > 40 ? 0.72 : 1);
  if (len > 6) go(c, t, lerp(k.x, toX, 0.4), lerp(k.y, y, 0.9), t + time * 0.42);
  const end = go(c, t, toX, y, t + Math.max(0.35, time));
  chase(O.filter(a => a.id !== 'K' && a.id !== 'P' && a.id !== 'QB').map(a => ({ a, from: t + hash(a.id) * 0.3 })), c, end, !score);
  // the rest of the return team runs along
  for (const a of D) if (a !== c && t < end - 0.5) { cut(a, t + 0.2); a.backUntil = undefined; const m = last(a); toward(a, t + 0.2 + hash(a.id) * 0.3, lerp(m.x, Math.min(m.x, toX + 3), 0.8), lerp(m.y, y, 0.3), end, 6.5); }
  s.dur = finish(c, end, score ? 'score' : 'tackle', D.filter(d => d !== c && !d.big));
}

/* ---------------- plays from scrimmage ---------------- */
const THROW: Record<string, number> = { screen: 0.95, quick: 0.95, short: 1.35, medium: 1.75, deep: 2.1, pa_short: 1.6, pa_deep: 2.2 };
const IN_BREAK = ['Slants', 'Dig', 'Post', 'Mesh', 'PA Post', 'PA Deep Cross', 'TE Drag', 'Seam'];
const LINE = ['LT', 'LG', 'C', 'RG', 'RT'];

/** The film script for one play. */
export function buildScene(p: PlayLog): Scene {
  const s = p.call ? snapScene(p) : kickScene(p);
  for (const a of s.actors) for (const k of a.keys) { k.x = clamp(k.x, 0.5, W - 0.5); k.y = inY(k.y); }
  return s;
}

function snapScene(p: PlayLog): Scene {
  const los = 10 + p.yl, play = playOf(p.call!), concept = CONCEPTS[play.concept] ?? CONCEPTS['Inside Zone'];
  const formation = FORMATIONS[play.formation] ?? FORMATIONS['Shotgun Spread'], dc = defCallOf(p.defCall ?? 'cover3');
  const T = 0.55, run = ['run_in', 'run_out', 'option'].includes(concept.type) || p.kind === 'run';
  const two = p.kind === 'two', score = p.result === 'td' || (two && p.result === 'good');
  const incomplete = p.result === 'incomplete' || (!run && two && p.result === 'no good' && p.yards <= 0);
  const downs = p.result === 'downs' && p.kind === 'pass' && p.yards === 0 && /incomplete/.test(p.text);
  const dead = incomplete || downs;
  const s: Scene = {
    actors: [], ball: [], los, snap: T, dur: 3, posts: los > 88,
    first: p.down > 0 ? Math.min(110, los + p.dist) : null,
    label: p.kind === 'kneel' ? 'Kneel down' : p.kind === 'penalty' ? `Flag · ${play.formation}` : `${play.formation} · ${concept.name} vs ${dc.name}`,
  };
  let endX = score ? 110.5 : clamp(10 + p.yl + p.yards, 1.5, two ? 109 : 118);
  const air = p.air ?? concept.depth;
  const role = p.kind === 'sack' || p.kind === 'scramble' || p.kind === 'kneel' ? 'QB' : p.role ?? concept.target;
  const dir = concept.dir || (hash(p.text) > 0.5 ? 0.6 : -0.6);

  // offense
  const O: Record<string, Actor> = {};
  let gun = true;
  for (const [r, x, y] of formation) {
    const big = LINE.includes(r) || r === 'TE';
    const a = actor(r, 'o', LINE.includes(r), los + x - (big ? 0.8 : 1), MID + spread(y), LINE.includes(r) ? 'stance' : r[0] === 'W' || Math.abs(y) > 8 ? 'split' : 'ready', r.replace(/[0-9]/, ''));
    if (r === 'QB') { gun = x < -2; a.rest = gun ? 'ready' : 'under'; if (!gun) a.keys[0].x = los - 2; a.pid = p.passer ?? (role === 'QB' ? p.carrier : undefined); }
    else if (r === role) a.pid = p.carrier;
    O[r] = a; s.actors.push(a);
  }
  const qb = O.QB, c = O[role] ?? O.RB ?? qb, line = LINE.map(r => O[r]).filter(Boolean);

  // defense: line, linebackers, corners over the receivers, safeties
  const D: Actor[] = [];
  const def = (id: string, big: boolean, x: number, y: number) => { const a = actor(id, 'd', big, los + x, y, big ? 'stance' : 'ready'); D.push(a); s.actors.push(a); return a; };
  const front = dc.rushers < 4 ? 3 : 4;
  for (let i = 0; i < front; i++) def(`dl${i}`, true, 0.9, MID + (i - (front - 1) / 2) * (front === 4 ? 4 : 4.8) + 0.4);
  const wide = Object.values(O).filter(a => a.label === 'WR' || (Math.abs(a.keys[0].y - MID) > 8 && a !== qb)).sort((a, b) => Math.abs(b.keys[0].y - MID) - Math.abs(a.keys[0].y - MID));
  const nDeep = dc.deep, nLb = clamp(dc.box - front, 1, 4), nCb = Math.min(wide.length, 11 - front - nDeep - nLb);
  const mark = new Map<Actor, Actor>();
  for (let i = 0; i < nCb; i++) mark.set(def(`cb${i}`, false, dc.coverage === 'man' ? 3 : 6.5, wide[i].keys[0].y + (wide[i].keys[0].y > MID ? -0.6 : 0.6)), wide[i]);
  const lb = 11 - front - nDeep - nCb;
  for (let i = 0; i < lb; i++) def(`lb${i}`, false, 4.6 + (i % 2) * 0.8, MID + (i - (lb - 1) / 2) * 4.4);
  for (let i = 0; i < nDeep; i++) def(`s${i}`, false, 13 + (nDeep === 3 ? 2 : 0), MID + (i - (nDeep - 1) / 2) * 17);
  for (const a of D) if (a.keys[0].x > 118) a.keys[0].x = 116 + hash(a.id) * 2;
  const DL = D.slice(0, front), LB = D.filter(a => a.id[0] === 'l'), back = D.filter(a => !DL.includes(a) && !LB.includes(a));
  const mainMan = D.length ? [...D] : [];

  s.ball.push({ t: 0, end: 0.01, from: [los - 0.3, MID, 0.2], to: [los - 0.3, MID, 0.2], arc: 0 });
  if (p.kind === 'penalty') {
    const j = p.yards < 0 ? O.LT ?? line[0] : DL[0];
    go(j, T, last(j).x + (j.side === 'o' ? 1.2 : -1.6), last(j).y, T + 0.25);
    s.actors.forEach(a => cue(a, T + 0.45 + hash(a.id) * 0.4, 'stand', 9));
    s.flag = [last(j).x - 3, last(j).y + 3]; s.dur = 2;
    return s;
  }

  // the snap
  const got = fly(s, T, T + (gun ? 0.3 : 0.08), [los - 0.3, MID, 0.5], [last(qb).x, last(qb).y, 1], gun ? 0.3 : 0);
  s.ball.push({ t: got, hold: 'QB' });
  if (p.kind === 'kneel') {
    go(qb, got, los - 2.6, MID, got + 0.3); cue(qb, got + 0.35, 'kneel', 9, 0);
    [...line, ...DL].forEach(a => cue(a, T + 0.1, 'block', 0.8)); s.actors.forEach(a => { if (a !== qb) a.rest = LINE.includes(a.id) || a.big ? 'ready' : 'stand'; });
    s.dur = got + 1.3;
    return s;
  }

  // up front: each lineman takes the nearest rusher. Passes give ground, runs push ahead.
  const engaged = (until: number, push: number) => {
    const pairs = new Map<Actor, Actor>();
    for (const d of DL) { const o = line.filter(l => ![...pairs.values()].includes(l)).sort((a, b) => Math.abs(last(a).y - last(d).y) - Math.abs(last(b).y - last(d).y))[0]; if (o) pairs.set(d, o); }
    for (const [d, o] of pairs) {
      const x = los + push * (0.6 + hash(d.id) * 0.8), y = (last(d).y + last(o).y) / 2 + (run ? dir * 0.8 : 0);
      go(o, T, los - 0.3, y, T + 0.25); go(o, T + 0.25, x - 0.75, y, until); cue(o, T + 0.15, 'block', until - T + 0.3, 0);
      go(d, T, los + 0.75, y, T + 0.25); go(d, T + 0.25, x + 0.75, y, until); cue(d, T + 0.15, 'block', until - T - 0.15, 180);
    }
    for (const o of line) if (![...pairs.values()].includes(o)) { // the spare lineman helps, or leads the way on a run
      if (run) { go(o, T, los + 3, last(o).y + dir * 1.5, T + 0.8); cue(o, T + 0.8, 'block', until - T - 0.6, 0); }
      else { go(o, T, los - 2, last(o).y, T + 0.5); cue(o, T + 0.5, 'block', until - T - 0.3, 0); }
    }
    return pairs;
  };
  /** other blockers find someone to hit */
  const lead = (men: Actor[], from: number, until: number, foes: Actor[]) => {
    const open = [...foes];
    for (const m of men) {
      const f = open.sort((a, b) => dist(rawAt(a.keys, from), [last(m).x, last(m).y]) - dist(rawAt(b.keys, from), [last(m).x, last(m).y])).shift();
      if (!f) continue;
      const a: Pt = [last(m).x, last(m).y], b = rawAt(f.keys, from), g = dist(a, b), meet = from + clamp(g / 13, 0.25, 1.1);
      if (meet > until - 0.2) { go(m, from, lerp(a[0], b[0], 0.7), lerp(a[1], b[1], 0.7), until); continue; }
      const mx = lerp(a[0], b[0], 0.6), my = lerp(a[1], b[1], 0.6);
      cut(f, from); go(m, from, mx - 0.7, my, meet); go(f, from, mx + 0.7, my, meet);
      go(m, meet, mx + 0.3, my, until); go(f, meet, mx + 1.6, my, until);
      cue(m, meet, 'block', until - meet, 0); cue(f, meet, 'block', until - meet, 180);
      f.backUntil = undefined; stuck.add(f);
    }
  };
  const stuck = new Set<Actor>();
  const others = Object.values(O).filter(a => a !== qb && a !== c && !line.includes(a));

  // --- runs, options, scrambles
  if (run || p.kind === 'scramble') {
    let t = got;
    if (c !== qb) {
      const wideRun = concept.type === 'run_out', meet: Pt = wideRun && concept.name === 'Toss' ? [los - 5, MID + dir * 5] : [los - (gun ? 4.2 : 3.6), MID + dir * 0.9];
      t = got + Math.max(0.3, dist([last(c).x, last(c).y], meet) / 9);
      go(c, got - 0.1, meet[0], meet[1], t);
      if (concept.name === 'Toss') { fly(s, Math.max(got + 0.02, t - 0.3), t, [last(qb).x - 0.5, last(qb).y, 1], [meet[0], meet[1], 1.1], 0.6); go(qb, got, los - 3, MID + dir * 0.8, t); }
      else go(qb, got, meet[0] + 0.7, meet[1] - dir * 0.9, t);
      s.ball.push({ t, hold: c.id });
      go(qb, t, last(qb).x - 1.5, last(qb).y - dir * 3, t + 0.9); qb.rest = 'stand';
    } else if (p.kind === 'scramble') { go(qb, got, los - 6, MID, got + 0.6); qb.backUntil = got + 0.55; go(qb, got + 0.6, los - 4, MID + dir * 5, got + 1.1); t = got + 1.1; }
    const out = concept.type === 'run_out' ? 11 : p.kind === 'scramble' ? 8 : concept.type === 'option' ? 5 : 2.4;
    const hole: Pt = [los + 0.4, inY(MID + dir * out)], start = last(c);
    const endY = inY(hole[1] + clamp((endX - los) * 0.22, -2, 9) * Math.sign(dir));
    if (endX > los + 1) { t = go(c, t, hole[0], hole[1], t + dist([start.x, start.y], hole) / RUN); }
    const len = dist([last(c).x, last(c).y], [endX, endY]), cap = len > 35 ? 35 + (len - 35) * 0.5 : len;
    const end = go(c, t, endX, endX > los + 1 ? endY : hole[1], t + Math.max(0.3, cap / RUN));
    engaged(Math.min(end, t + 0.5), p.yards >= 4 ? 1.6 : p.yards < 1 ? -0.8 : 0.7);
    back.forEach(a => { go(a, T + 0.2, last(a).x - 0.8, last(a).y, T + 0.8); });
    const hero = p.yards < 3 ? DL[dir > 0 ? DL.length - 1 : 0] : undefined;
    lead(others.filter(a => a.label !== 'WR'), T + 0.05, Math.min(end, t + 0.6), LB.slice(0, Math.max(0, LB.length - 1)));
    lead(others.filter(a => a.label === 'WR'), T + 0.1, Math.min(end, t + 0.7), back.filter(a => a.id[0] === 'c'));
    if (hero) hero.cues = [];
    const free = (a: Actor) => (stuck.has(a) ? Math.min(end - 0.3, t + 0.75) : DL.includes(a) ? (a === hero ? T + 0.5 : Math.min(end - 0.2, t + 0.6)) : T + 0.35 + hash(a.id) * 0.25);
    chase(mainMan.map(a => ({ a, from: Math.max(T, free(a)) })), c, end, !score);
    const hitter = D.find(a => a.cues.some(q => q.act === 'dive')); if (hitter) hitter.pid = p.defender;
    trail([...others, ...line], c, Math.min(end, t + 1), end);
    if (p.result === 'fumble') { cue(c, end, 'fall', 9); s.dur = fumble(s, end, endX, last(c).y, D); }
    else s.dur = finish(c, end, score ? 'score' : 'tackle', others);
    return s;
  }

  // --- drop back
  const release = T + (THROW[concept.type] ?? 1.4) + (gun ? 0 : 0.2), fake = concept.type.startsWith('pa');
  const deep = concept.type === 'quick' || concept.type === 'screen' ? 4.5 : 7.5;
  const spot: Pt = [los - deep, MID + (concept.name === 'PA Boot' ? 6 : 0)];
  if (p.kind === 'sack') {
    const at: Pt = [endX, MID + dir * 2], end = Math.max(release + 0.3, T + 1.7);
    go(qb, got, Math.max(endX + 0.5, los - 7), MID, got + 0.8); qb.backUntil = 9; go(qb, end - 0.6, at[0], at[1], end);
    engaged(end - 0.35, -2.2);
    others.forEach((a, i) => route(a, a.label === 'RB' || a.label === 'FB' ? 3 : 11 + i * 2, false, end));
    cover(end);
    const rush = dc.rushers > front && LB.length ? LB[0] : DL[dir > 0 ? DL.length - 1 : 0];
    rush.cues = []; rush.keys.length = 1; go(rush, T, los - 1, last(rush).y + (last(rush).y > MID ? 3.5 : -3.5), T + 0.7);
    chase([rush, ...DL.filter(d => d !== rush)].map(a => ({ a, from: a === rush ? T + 0.7 : end - 0.45 })), qb, end, true, rush);
    rush.pid = p.defender;
    if (p.result === 'fumble') { cue(qb, end, 'fall', 9); s.dur = fumble(s, end, at[0], at[1], D); }
    else s.dur = finish(qb, end, 'tackle');
    return s;
  }

  go(qb, got, spot[0], spot[1], Math.min(release - 0.35, got + 0.95)); qb.backUntil = 99; qb.rest = 'stand';
  cue(qb, release - 0.28, 'throw', 0.55);
  if (fake && O.RB && c !== O.RB) go(O.RB, got, los - 1, MID + dir * 2, got + 0.7);
  engaged(release + 0.35, -1.8);

  // the target's route, timed to meet the ball
  const y0 = last(c).y, side = Math.sign(y0 - MID) || (hash(p.text) > 0.5 ? 1 : -1);
  const spotX = clamp(los + air, 3, 118), breakIn = IN_BREAK.includes(play.concept);
  const spotY = inY(concept.type === 'screen' ? y0 + (c.label === 'WR' ? side * 1 : side * 9) : breakIn ? y0 - side * Math.min(14, Math.abs(y0 - MID) * 0.7) : Math.abs(y0 - MID) < 6 ? y0 + side * 9 : y0 + side * 2.5);
  const from: [number, number, number] = [spot[0] + 0.5, spot[1], 2.1], far = dist([spot[0], spot[1]], [spotX, spotY]);
  const caught = release + 0.3 + far / 34;
  if (air > 4) go(c, T, los + air * 0.62, lerp(y0, spotY, breakIn ? 0.05 : 0.15), T + (caught - T) * 0.6);
  go(c, T, spotX, spotY, caught);
  others.forEach((a, i) => { if (a === O.RB && fake) return; if ((a.label === 'RB' || a.label === 'FB') && i % 2) { go(a, T, los - 4, last(a).y + 1.5, T + 0.6); a.face = 0; cue(a, T + 0.7, 'block', caught - T); } else route(a, a.label === 'RB' || a.label === 'FB' ? 3 : 9 + ((i * 5) % 11), i % 2 === 0, caught); });
  cover(caught);
  const near = D.filter(a => !DL.includes(a)).sort((a, b) => dist(rawAt(a.keys, caught), [spotX, spotY]) - dist(rawAt(b.keys, caught), [spotX, spotY]))[0];
  const arc = 0.6 + far / 9, target: [number, number, number] = [spotX, spotY, 1.9];
  fly(s, release, caught, from, target, arc);

  if (p.result === 'int') {
    const thief = near, k = Math.max(T, caught - 1); thief.pid = p.defender;
    cut(c, caught - 0.15); go(c, caught - 0.15, spotX - 1.5, spotY + 1.2, caught + 0.1);
    cut(thief, k); go(thief, k, spotX, spotY, caught); thief.backUntil = undefined; cue(thief, caught - 0.22, 'catch', 0.4, 180);
    s.ball.push({ t: caught, hold: thief.id });
    const td = /returned for a TOUCHDOWN/.test(p.text), kneel = /Touchback/.test(p.text), n = +(/returned (-?\d+)/.exec(p.text)?.[1] ?? 0);
    if (kneel) { cut(thief, caught); cue(thief, caught + 0.35, 'kneel', 9, 180); s.dur = caught + 1.4; return s; }
    D.forEach(a => { if (a !== thief) { cut(a, Math.max(caught, 0)); } });
    returnRun(s, thief, caught, td ? 9.5 : clamp(spotX - n, 3, 118), td, Object.values(O), D);
    return s;
  }
  if (dead) {
    cue(c, caught - 0.22, 'catch', 0.26); go(c, caught, spotX + 1.6, spotY + 0.5, caught + 0.45); c.rest = 'stand';
    if (p.defender) { near.pid = p.defender; const k = Math.max(T, caught - 0.7); cut(near, k); go(near, k, spotX + 0.6, spotY - 0.7, caught); near.backUntil = undefined; cue(near, caught - 0.12, 'dive', 9); }
    // knocked down: the grabbing picture with the ball in hand must not show
    c.cues = c.cues.filter(q => q.act !== 'catch'); cue(c, caught - 0.22, 'catch', 0.2);
    fly(s, caught, caught + 0.4, target, [clamp(spotX + 2.2, 1, 119), inY(spotY + 1.6), 0.15], 0.2); bounce(s, caught + 0.4, clamp(spotX + 2.2, 1, 118), inY(spotY + 1.6), 0.8, 0.6);
    s.dur = caught + 1.3;
    return s;
  }
  cue(c, caught - 0.22, 'catch', 0.4); s.ball.push({ t: caught, hold: c.id });
  if (score) endX = Math.max(endX, spotX + 0.5); // caught in the end zone
  const more = endX - spotX, endY = inY(spotY + (Math.abs(more) > 6 ? -side * Math.min(7, more * 0.3) : -side * 0.5));
  const len = dist([spotX, spotY], [endX, endY]), cap = len > 35 ? 35 + (len - 35) * 0.5 : len, end = go(c, caught, endX, endY, caught + Math.max(0.25, cap / RUN));
  chase(D.filter(a => !DL.includes(a)).map(a => ({ a, from: Math.min(end - 0.15, caught - 0.3 + hash(a.id) * 0.35) })), c, end, !score);
  const hitter = D.find(a => a.cues.some(q => q.act === 'dive')); if (hitter) hitter.pid = p.defender;
  trail(others.concat(line), c, caught + 0.4, end);
  if (p.result === 'fumble') { cue(c, end, 'fall', 9); s.dur = fumble(s, end, endX, endY, D); }
  else s.dur = finish(c, end, score ? 'score' : 'tackle', others);
  return s;

  /** a receiver without the ball still runs a route */
  function route(a: Actor, depth: number, inside: boolean, until: number) {
    const y = last(a).y, sd = Math.sign(y - MID) || 1, bend = T + (until - T) * 0.62, x = Math.min(117, los + depth);
    go(a, T + 0.03, x, inY(y + sd * 0.6), Math.max(bend, T + (x - last(a).x) / 9));
    if (last(a).t < until) go(a, last(a).t, Math.min(118, x + (inside ? 1 : 3)), inY(y + (inside ? -sd : sd) * 5), Math.max(until, last(a).t + 0.5));
  }
  /** corners stay on their man, linebackers sink, safeties back up */
  function cover(until: number) {
    for (const a of D) {
      if (DL.includes(a)) continue;
      const m = mark.get(a);
      if (m) {
        a.backUntil = T + 0.45;
        for (let t = T + 0.2; t < until + 0.2; t += 0.2) {
          const [x, y] = rawAt(m.keys, t - 0.18), want: Pt = [Math.max(x + (dc.coverage === 'man' ? 0.8 : 2), Math.min(last(a).x, x + 3)), y + (y > MID ? -1.3 : 1.3)], k = last(a), d = dist([k.x, k.y], want), f = Math.min(1, 1.75 / Math.max(0.01, d));
          a.keys.push({ t: t + 0.01, x: clamp(lerp(k.x, want[0], f), 0.5, 119.5), y: inY(lerp(k.y, want[1], f)) });
        }
      } else if (a.id[0] === 'l') {
        const i = +a.id.slice(2);
        if (i < dc.rushers - front) { // a blitz
          go(a, T, los - 0.5, last(a).y, T + 0.65); go(a, T + 0.65, lerp(los - 0.5, spot[0], 0.55), lerp(last(a).y, spot[1], 0.4), until);
        } else { go(a, T + 0.25, Math.min(118, los + 8.5), lerp(last(a).y, MID, -0.35), T + 1.3); a.backUntil = until; }
      } else { go(a, T + 0.1, Math.min(118, last(a).x + clamp(air * 0.35, 2, 9)), last(a).y, Math.max(until - 0.3, T + 0.9)); a.backUntil = until; }
    }
  }
  /** teammates jog after the play */
  function trail(men: Actor[], who: Actor, from: number, until: number) {
    if (until - from < 0.4) return;
    for (const m of men) {
      if (m === who) continue;
      const start = Math.max(from, m.cues.reduce((t, q) => (q.act === 'block' ? Math.max(t, q.until) : t), 0)) + hash(m.id) * 0.3;
      if (start > until - 0.3) continue;
      cut(m, start); const [x, y] = rawAt(who.keys, until), k = last(m), g = Math.max(0.01, dist([k.x, k.y], [x, y])), f = clamp(((until - start) * 6.5) / g, 0, 1) * Math.max(0, 1 - 4.5 / g);
      go(m, start, lerp(k.x, x, f), lerp(k.y, y, f) + (hash(m.id) - 0.5) * 3, until + 0.2);
    }
  }
}

/** Seconds a play's film runs (long ones play a bit faster). */
export const sceneSeconds = (s: Scene) => (s.dur <= 5 ? s.dur : 5 + (s.dur - 5) * 0.3);
