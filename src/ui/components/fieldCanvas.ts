// Draws one moment of a play (see playScene.ts) on a canvas: the turf, the players
// in their school colors, and the ball, through a camera that follows the ball.

import sheet from '../../data/playerSprites.json';
import { ballAt, H, holderAt, lookAt, MID, posAt, W, type Look, type Scene } from './playScene';

/* ---------------- uniforms ---------------- */
export interface Uniform { jersey: string; pants: string; helmet: string; trim: string }
type Rgb = [number, number, number];
const rgb = (h: string): Rgb => { const x = h.replace('#', ''), v = parseInt(x.length === 3 ? [...x].map(c => c + c).join('') : x, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const bright = (h: string) => { const [r, g, b] = rgb(h); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
const gap = (a: string, b: string) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const WHITE = '#f4f6fa';

/** Home teams wear their color, visitors wear white, like a real Saturday. */
export function uniformsFor(home: [string, string], away: [string, string]): { home: Uniform; away: Uniform } {
  const dark = (c: [string, string]) => (bright(c[0]) < 0.62 ? c[0] : bright(c[1]) < 0.62 ? c[1] : '#27324a');
  const hj = dark(home), second = home.find(c => gap(c, hj) > 110) ?? WHITE;
  const aj = dark(away), aSecond = away.find(c => gap(c, aj) > 110 && bright(c) < 0.8) ?? aj;
  return {
    home: { jersey: hj, pants: second, helmet: gap(second, WHITE) < 60 ? hj : second, trim: bright(second) > 0.5 ? second : WHITE },
    away: { jersey: WHITE, pants: aj, helmet: aj, trim: aSecond },
  };
}

/* ---------------- pictures of players ---------------- */
type Frame = [number, number, number, number, number, number]; // x, y, w, h, feet x, feet y
const FRAMES = sheet.frames as unknown as Record<'skill' | 'big', Record<string, Record<string, Frame[]>>>;
const PX = 46; // sprite pixels per yard
const SKIN = ['#e3b08a', '#c68a5e', '#8d5a3a', '#5f3b26'].map(rgb);
/** which skin tone (always 0-3) the player in this spot has: fixed for a team, so it doesn't change between plays */
export function skinOf(teamId: number, spot: string): number {
  let h = teamId >>> 0;
  for (const c of spot) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return ((h ^ (h >>> 5)) >>> 0) % SKIN.length; // >>> 0: ^ can give a negative number
}
let layers: Uint8ClampedArray | null = null, loading: Promise<void> | null = null;

/** load the picture sheet once */
export function loadPlayers(): Promise<void> {
  return (loading ??= new Promise<void>((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = sheet.w; c.height = sheet.h * 3;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      layers = g.getImageData(0, 0, c.width, c.height).data;
      c.width = c.height = 0; done();
    };
    img.onerror = () => { loading = null; fail(new Error('player pictures did not load')); };
    img.src = `${import.meta.env.BASE_URL}sprites/players.webp`;
  }));
}

/** painted pictures, made the first time each one is needed */
const painted = new Map<string, HTMLCanvasElement>();
function paint(f: Frame, u: Uniform, skin: number): HTMLCanvasElement {
  const key = `${f[0]},${f[1]},${u.jersey}${u.pants}${u.helmet}${u.trim}${skin}`, had = painted.get(key);
  if (had) return had;
  if (painted.size > 1500) painted.clear(); // keep phones happy over a long session
  const [x, y, w, h] = f, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!, out = g.createImageData(w, h), L = layers!, step = sheet.w * sheet.h * 4;
  const J = rgb(u.jersey), P = rgb(u.pants), M = rgb(u.helmet), T = rgb(u.trim), S = SKIN[skin], B: Rgb = [138, 74, 34];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const a = ((y + j) * sheet.w + x + i) * 4, b = a + step, d = b + step, al = L[d + 1], o = (j * w + i) * 4;
    if (!al) continue;
    for (let k = 0; k < 3; k++) out.data[o + k] = (L[a] * J[k] + L[a + 1] * P[k] + L[a + 2] * M[k] + L[b] * T[k] + L[b + 1] * S[k] + L[b + 2] * 255 + L[d] * B[k]) / al;
    out.data[o + 3] = al;
  }
  g.putImageData(out, 0, 0); painted.set(key, c);
  return c;
}

function frameOf(big: boolean, l: Look): { f: Frame; flip: boolean } {
  const a = ((l.face % 360) + 360) % 360, k = Math.round(a / 45) % 8; // 0 right, 2 up, 4 left, 6 down
  const [dir, flip] = ([['e', 0], ['ne', 0], ['n', 0], ['ne', 1], ['e', 1], ['se', 1], ['s', 0], ['se', 0]] as const)[k];
  const list = FRAMES[big ? 'big' : 'skill'][l.act][dir];
  const once = l.act === 'fall' || l.act === 'dive' || l.act === 'throw' || l.act === 'catch' || l.act === 'kick';
  return { f: list[Math.min(list.length - 1, Math.floor(l.step * (once ? list.length - 0.01 : list.length)))], flip: !!flip };
}

/* ---------------- camera ---------------- */
const SQUASH = 0.53; // we look down at an angle, so the field's depth is pressed together
export interface Camera { x: number; y: number; k: number } // middle of the picture (yards) and pixels per yard

/** follows the ball a touch ahead of time, and pulls back for long balls */
export function cameraAt(s: Scene, t: number, w: number, h: number): Camera {
  let x = 0, y = 0, far = 0;
  const N = 9;
  for (let i = 0; i < N; i++) {
    const u = Math.max(0, Math.min(s.dur, t + (i / (N - 1) - 0.4) * 1.1)), b = ballAt(s, u);
    x += b.x; y += b.y; if (b.flying) far += Math.min(1, b.z / 7);
  }
  x /= N; y /= N; far /= N;
  const early = Math.max(0, Math.min(1, (s.snap + 0.9 - t) / 0.9)); // before the snap: show the whole formation
  x += early * 3; y += (MID - y) * (0.3 + early * 0.5);
  const base = w < 520 ? 31 : 42, wide = base * (1 + 0.28 * far), k = Math.max(w / wide, h / ((H + 7) * SQUASH));
  const hw = w / 2 / k, hh = h / 2 / k / SQUASH;
  return { x: Math.max(hw - 2, Math.min(W + 6 - hw, x)), y: hh * 2 >= H + 7 ? MID - 1 : Math.max(hh - 5, Math.min(H + 2.5 - hh, y - 1)), k };
}

/* ---------------- turf ---------------- */
export interface Paint { offColor: string; defColor: string; offName: string; defName: string }

function turf(g: CanvasRenderingContext2D, s: Scene, c: Camera, w: number, h: number, p: Paint) {
  const X = (x: number) => (x - c.x) * c.k + w / 2, Y = (y: number) => (y - c.y) * c.k * SQUASH + h / 2;
  const box = (x: number, y: number, x2: number, y2: number, fill: string) => { g.fillStyle = fill; g.fillRect(X(x), Y(y), X(x2) - X(x), Y(y2) - Y(y)); };
  const x0 = Math.floor(c.x - w / 2 / c.k) - 1, x1 = Math.ceil(c.x + w / 2 / c.k) + 1;
  g.fillStyle = '#245c30'; g.fillRect(0, 0, w, h);
  for (let x = 0; x < W; x += 5) box(x, 0, x + 5.02, H, (x / 5) % 2 ? '#2f7d3d' : '#358545');
  g.globalAlpha = 0.72; box(0, 0, 10, H, p.offColor); box(110, 0, 120, H, p.defColor); g.globalAlpha = 1;
  // far sideline: the wall and the white border
  box(-9, -9, W + 9, -4.2, '#141d30'); box(-9, -4.2, W + 9, -3.7, p.offColor);
  g.fillStyle = '#f1f5f9';
  const lw = Math.max(1.2, c.k * 0.13);
  g.fillRect(X(-0.9), Y(-1.3), X(W + 0.9) - X(-0.9), Y(0) - Y(-1.3)); g.fillRect(X(-0.9), Y(H), X(W + 0.9) - X(-0.9), Y(H + 1.3) - Y(H));
  g.fillRect(X(-0.9), Y(0), 0.9 * c.k, Y(H) - Y(0)); g.fillRect(X(W), Y(0), 0.9 * c.k, Y(H) - Y(0));
  for (let x = 10; x <= 110; x += 5) if (x >= x0 && x <= x1) { const b = x === 10 || x === 110 ? lw * 2 : lw; g.globalAlpha = x === 10 || x === 110 ? 1 : 0.72; g.fillRect(X(x) - b / 2, Y(0), b, Y(H) - Y(0)); }
  g.globalAlpha = 0.6;
  for (let x = Math.max(11, x0); x < Math.min(110, x1); x++) if (x % 5) for (const y of [0.6, 19.6, 33, 52]) g.fillRect(X(x) - lw / 2, Y(y), lw, 0.75 * c.k * SQUASH);
  g.globalAlpha = 0.8; g.textAlign = 'center'; g.textBaseline = 'middle';
  const word = (t: string, x: number, y: number, size: number, turn: number, col = '#f1f5f9') => { g.save(); g.translate(X(x), Y(y)); g.scale(1, SQUASH * 1.15); g.rotate(turn); g.font = `700 ${size * c.k}px Oswald, "Arial Narrow", sans-serif`; g.fillStyle = col; g.fillText(t, 0, 0); g.restore(); };
  for (let x = 20; x <= 100; x += 10) if (x > x0 - 3 && x < x1 + 3) { const n = String(x <= 60 ? x - 10 : 110 - x), a = n[0], b = n[1] ?? ''; for (const y of [8, H - 8]) { word(a, x - 1.05, y, 3, 0); word(b, x + 1.05, y, 3, 0); } }
  word(p.offName, 5, MID, 6.5, -Math.PI / 2, 'rgba(255,255,255,0.92)'); word(p.defName, 115, MID, 6.5, Math.PI / 2, 'rgba(255,255,255,0.92)');
  g.globalAlpha = 0.85;
  if (s.label !== 'Kickoff' && s.label !== 'Onside kick') box(s.los - 0.12, 0, s.los + 0.12, H, '#5aa9ff');
  if (s.first !== null && s.first < 110) box(s.first - 0.12, 0, s.first + 0.12, H, '#facc15');
  g.globalAlpha = 1;
}

function posts(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, k: number) {
  const up = k * 0.85, x = X(120);
  g.strokeStyle = '#ffd23f'; g.lineWidth = Math.max(2, k * 0.22); g.lineCap = 'round';
  g.beginPath(); g.moveTo(X(121.6), Y(MID)); g.lineTo(X(121.6), Y(MID) - 2.6 * up); g.lineTo(x, Y(MID) - 3.3 * up);
  // the near and far uprights lean apart a little so both can be seen
  const a = X(120.8), b = X(119.2);
  g.moveTo(a, Y(MID - 3.6) - 10.3 * up); g.lineTo(a, Y(MID - 3.6) - 3.3 * up); g.lineTo(b, Y(MID + 3.6) - 3.3 * up); g.lineTo(b, Y(MID + 3.6) - 10.3 * up);
  g.stroke();
}

/* ---------------- the whole picture ---------------- */
export interface Cast { off: Uniform; def: Uniform; skin(id: string): number; tag(id: string): string | null }

export function drawPlay(g: CanvasRenderingContext2D, s: Scene | null, t: number, w: number, h: number, p: Paint, cast: Cast) {
  if (!s) {
    const empty: Scene = { actors: [], ball: [{ t: 0, end: 1, from: [60, MID, 0], to: [60, MID, 0], arc: 0 }], los: 60, first: null, label: 'Kickoff', snap: 0, dur: 1, posts: false };
    turf(g, empty, cameraAt(empty, 1, w, h), w, h, p); return;
  }
  const c = cameraAt(s, t, w, h), k = c.k;
  const X = (x: number) => (x - c.x) * k + w / 2, Y = (y: number) => (y - c.y) * k * SQUASH + h / 2;
  turf(g, s, c, w, h, p);
  // small screens get slightly bigger players
  const size = (k / PX) * (w < 520 ? 1.6 : 1.5);
  const who = holderAt(s, t), ball = ballAt(s, t);
  const men = s.actors.map(a => ({ a, l: lookAt(s, a, t) })).sort((m, n) => m.l.y - n.l.y);
  g.fillStyle = 'rgba(0,0,0,0.3)';
  for (const { l } of men) { const flat = (l.act === 'fall' || l.act === 'dive') && l.step > 0.5; g.beginPath(); g.ellipse(X(l.x) + size * 3, Y(l.y), size * (flat ? 44 : 24), size * (flat ? 14 : 11), 0, 0, 7); g.fill(); }
  if (who) { const { l } = men.find(m => m.a.id === who)!; g.strokeStyle = '#ffd23f'; g.lineWidth = Math.max(1.5, k * 0.12); g.beginPath(); g.ellipse(X(l.x), Y(l.y), size * 34, size * 17, 0, 0, 7); g.stroke(); }

  const drawBall = () => {
    if (ball.held) return;
    const bx = X(ball.x), gy = Y(ball.y), by = gy - ball.z * k * 0.85, r = Math.max(3.2, size * 9.5);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(bx, gy, r, r * 0.45, 0, 0, 7); g.fill();
    const n = ballAt(s, t + 0.04), turn = ball.flying ? Math.atan2(Y(n.y) - n.z * k * 0.85 - by, X(n.x) - bx) : 0.2;
    if (ball.flying && ball.z > 1.2) { // a faint streak behind a thrown or kicked ball
      g.lineCap = 'round';
      for (let i = 1; i <= 7; i++) { const q = ballAt(s, t - i * 0.025), q2 = ballAt(s, t - (i - 1) * 0.025); if (q.held || !q.flying) break; g.strokeStyle = `rgba(255,255,255,${0.4 - i * 0.05})`; g.lineWidth = r * 0.7 * (1 - i / 9); g.beginPath(); g.moveTo(X(q.x), Y(q.y) - q.z * k * 0.85); g.lineTo(X(q2.x), Y(q2.y) - q2.z * k * 0.85); g.stroke(); }
    }
    g.save(); g.translate(bx, by); g.rotate(turn);
    g.fillStyle = '#8a4a22'; g.strokeStyle = '#1a0d05'; g.lineWidth = Math.max(1, r * 0.16);
    g.beginPath(); g.moveTo(-r, 0); g.quadraticCurveTo(0, -r * 1.15, r, 0); g.quadraticCurveTo(0, r * 1.15, -r, 0); g.fill(); g.stroke();
    g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(-r * 0.35, -r * 0.1); g.lineTo(r * 0.35, -r * 0.1); g.stroke(); g.restore();
  };

  let ballDone = false;
  for (const { a, l } of men) {
    if (!ballDone && ball.y < l.y && ball.z < 2.5) { drawBall(); ballDone = true; }
    const x = X(l.x), y = Y(l.y);
    if (x < -80 || x > w + 80 || y < -60 || y > h + 120) continue;
    const u = a.side === 'o' ? cast.off : cast.def;
    if (!layers) { g.fillStyle = u.jersey; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.arc(x, y - size * 25, size * 22, 0, 7); g.fill(); g.stroke(); continue; }
    const { f, flip } = frameOf(a.big, l), pic = paint(f, u, cast.skin(a.id));
    if (flip) { g.save(); g.translate(x, 0); g.scale(-1, 1); g.drawImage(pic, -f[4] * size, y - f[5] * size, f[2] * size, f[3] * size); g.restore(); }
    else g.drawImage(pic, x - f[4] * size, y - f[5] * size, f[2] * size, f[3] * size);
  }
  if (s.posts || s.los > 75) posts(g, X, Y, k);
  if (!ballDone) drawBall();

  if (s.flag && t > s.snap + 0.3) {
    const f = Math.min(1, (t - s.snap - 0.3) / 0.6), z = 4 * (1 - f) + 3 * f * (1 - f);
    g.save(); g.translate(X(s.flag[0] - 4 * (1 - f)), Y(s.flag[1]) - z * k); g.rotate(f * 5); g.fillStyle = '#ffd800'; g.strokeStyle = '#6b5600'; g.lineWidth = 1; g.beginPath(); g.rect(-k * 0.4, -k * 0.3, k * 0.8, k * 0.6); g.fill(); g.stroke(); g.restore();
  }

  // names: positions before the snap, then whoever has the ball or made the stop
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const letters = (txt: string, x: number, y: number, px: number, col: string) => { g.font = `700 ${px}px Inter, system-ui, sans-serif`; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.strokeText(txt, x, y); g.fillStyle = col; g.fillText(txt, x, y); };
  const fade = Math.max(0, Math.min(1, (s.snap + 0.2 - t) / 0.3));
  if (fade > 0) { g.globalAlpha = fade; for (const { a, l } of men) if (a.label && !['LT', 'LG', 'C', 'RG', 'RT'].includes(a.id)) letters(a.label, X(l.x), Y(l.y) + size * 20, w < 520 ? 9 : 11, '#fff'); g.globalAlpha = 1; }
  const tag = (id: string, col: string) => {
    const txt = cast.tag(id); if (!txt || fade > 0) return;
    const m = s.actors.find(a => a.id === id)!, [x, y] = posAt(m, t), l = men.find(n => n.a === m)!.l, down = l.act === 'fall' || l.act === 'dive';
    letters(txt, Math.max(50, Math.min(w - 50, X(x))), Math.max(9, Y(y) - size * (down ? 62 : 108)), w < 520 ? 11 : 13, col);
  };
  const stop = s.actors.find(a => a.side !== s.actors.find(b => b.id === who)?.side && a.pid && a.cues.some(q => q.act === 'dive' && t > q.t));
  if (stop && !who) tag(stop.id, '#fff');
  if (who) tag(who, '#ffe27a');
}
