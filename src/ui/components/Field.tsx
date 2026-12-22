// Top-down 2D replay of one play. Offense always attacks to the right. Dots
// start in the called formation and defensive call, then run the play: routes,
// the throw, the ball carrier's path and defenders closing on the ball.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CONCEPTS, defCallOf, FORMATIONS, playOf } from '../../data/playbook';
import type { League, PlayLog } from '../../engine/types';

const W = 120, H = 53.3, MID = H / 2;
type Pt = [number, number];
interface Dot { id: string; label: string; side: 'o' | 'd'; path: Pt[]; }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const clampY = (y: number) => Math.max(1, Math.min(H - 1, y));

/** position along a multi-point path at t (0..1), equal time per leg */
function along(path: Pt[], t: number): Pt {
  if (path.length === 1) return path[0];
  const legs = path.length - 1;
  const x = Math.max(0, Math.min(legs - 1e-6, t * legs));
  const i = Math.floor(x), f = ease(x - i);
  return [lerp(path[i][0], path[i + 1][0], f), lerp(path[i][1], path[i + 1][1], f)];
}

const KICK_LABEL: Record<string, string> = { kickoff: 'Kickoff', onside: 'Onside kick', punt: 'Punt', fg: 'Field goal', xp: 'Extra point', kneel: 'Kneel down', penalty: 'Penalty' };

interface Scene { dots: Dot[]; ball: Pt[]; ballTimes: number[]; los: number; first: number | null; label: string }

/** Build a scene for a play log entry. */
export function buildScene(p: PlayLog): Scene {
  const los = 10 + p.yl;
  const first = p.down > 0 && p.kind !== 'kickoff' && p.kind !== 'punt' && p.kind !== 'fg' && p.kind !== 'xp' ? Math.min(110, los + p.dist) : null;
  const end = 10 + Math.max(-10, Math.min(110, p.yl + p.yards));
  if (!p.call) {
    // kicks and special plays: the ball flies, everyone else lines up
    const flight = p.kind === 'punt' ? Math.min(118, los + p.yards) : p.kind === 'fg' || p.kind === 'xp' ? 115 : p.kind === 'kickoff' || p.kind === 'onside' ? Math.min(118, 10 + 35 + p.yards) : los;
    const dots: Dot[] = [];
    for (let i = 0; i < 11; i++) dots.push({ id: `o${i}`, label: '', side: 'o', path: [[los - 1, 6 + i * 4.2], [los + (p.kind === 'punt' || p.kind === 'kickoff' ? 25 : 1), 6 + i * 4.2]] });
    for (let i = 0; i < 11; i++) dots.push({ id: `d${i}`, label: '', side: 'd', path: [[los + 2 + (i % 3) * 6, 6 + i * 4.2], [Math.min(118, flight - 5 + (i % 3) * 2), MID + (i - 5) * 2]] });
    const start: Pt = [p.kind === 'fg' || p.kind === 'xp' ? los - 7 : los - (p.kind === 'punt' ? 14 : 0), MID];
    return { dots, ball: [start, [flight, MID]], ballTimes: [0.1, 0.8], los, first: null, label: KICK_LABEL[p.kind] ?? p.kind };
  }
  const play = playOf(p.call);
  const concept = CONCEPTS[play.concept] ?? CONCEPTS['Inside Zone'];
  const formation = FORMATIONS[play.formation] ?? FORMATIONS['Shotgun Spread'];
  const dc = defCallOf(p.defCall ?? 'cover3');
  const isRun = concept.type === 'run_in' || concept.type === 'run_out' || concept.type === 'option' || p.kind === 'run';
  const carrierRole = p.role ?? concept.target;
  const dir = concept.dir ?? 0;
  const dots: Dot[] = [];
  let qbSpot: Pt = [los - 5, MID];
  let catchPt: Pt = [end, MID];
  let carrierEnd: Pt = [end, MID];

  for (const [role, x, y] of formation) {
    const start: Pt = [los + x - 0.6, MID + y];
    let path: Pt[] = [start];
    if (role === 'QB') {
      if (isRun && carrierRole !== 'QB') path = [start, [los - 2, MID + dir * 2]];
      else if (p.kind === 'sack') path = [start, [los - 7, MID], [end, MID + 1]];
      else if (carrierRole === 'QB') path = [start, [los - 1, MID + dir * 4], [end, clampY(MID + dir * 8)]];
      else { qbSpot = [los - (concept.type === 'quick' || concept.type === 'screen' ? 3 : 7), MID + (concept.type === 'pa_short' ? 6 : 0)]; path = [start, qbSpot]; }
    } else if (['LT', 'LG', 'C', 'RG', 'RT'].includes(role)) {
      path = [start, isRun ? [los + 1.5, MID + y + dir] : [los - 2, MID + y]];
    } else if (role === carrierRole) {
      if (isRun) {
        const hole: Pt = [los + 0.5, clampY(MID + dir * (concept.type === 'run_out' ? 12 : 3))];
        carrierEnd = [end, clampY(MID + dir * (concept.type === 'run_out' ? 16 : 5) + (p.yards > 15 ? -dir * 4 : 0))];
        path = [start, [los - 1, hole[1]], hole, carrierEnd];
      } else {
        const air = p.air ?? concept.depth;
        const side = Math.sign(y) || 1;
        const breakIn = ['Slants', 'Dig', 'Post', 'Mesh', 'PA Post', 'PA Deep Cross', 'TE Drag', 'Seam'].includes(play.concept);
        const cy = clampY(MID + y + (breakIn ? -side * Math.min(14, Math.abs(y) * 0.7) : side * 3));
        catchPt = [los + air, cy];
        carrierEnd = p.result === 'incomplete' || p.result === 'int' ? catchPt : [end, clampY(cy + (p.yards - air > 8 ? -side * 4 : 0))];
        path = [start, [los + Math.max(1, air * 0.6), clampY(MID + y)], catchPt, carrierEnd];
      }
    } else if (!isRun) {
      // other receivers run decoy routes
      const depth = role === 'RB' || role === 'FB' ? 3 : 12;
      path = [start, [los + depth, clampY(MID + y * 0.9)], [los + depth + 4, clampY(MID + y * 0.7)]];
    } else {
      path = [start, [los + 3, clampY(MID + y * 0.95)]];
    }
    dots.push({ id: role, label: role.replace(/[0-9]/, ''), side: 'o', path });
  }

  // defense: line, box defenders, corners, safeties
  const target: Pt = p.kind === 'sack' ? [los - 7, MID] : p.result === 'incomplete' ? catchPt : carrierEnd;
  const wr = (r: string) => formation.find(f => f[0] === r);
  const dl: Pt[] = [[los + 1, MID - 5], [los + 1, MID - 1.8], [los + 1, MID + 1.8], [los + 1, MID + 5]];
  const boxExtra = Math.max(0, dc.box - 4);
  const lbs: Pt[] = Array.from({ length: boxExtra }, (_, i) => [los + 4.5, MID + (i - (boxExtra - 1) / 2) * 5] as Pt);
  const corners: Pt[] = [wr('WR1'), wr('WR2'), wr('WR3') ?? wr('TE')].filter(Boolean).map(f => [los + 6, MID + f![2]] as Pt);
  const deep: Pt[] = dc.deep === 0 ? [] : dc.deep === 1 ? [[los + 13, MID]] : dc.deep === 2 ? [[los + 13, MID - 10], [los + 13, MID + 10]] : [[los + 15, MID - 14], [los + 15, MID], [los + 15, MID + 14]];
  const all = [...dl, ...lbs, ...corners, ...deep].slice(0, 11);
  while (all.length < 11) all.push([los + 8, MID + (all.length - 8) * 6]);
  all.forEach((start, i) => {
    const rusher = i < dc.rushers;
    const closeness = 0.55 + ((i * 37) % 10) / 25; // some get there, some are a step slow
    const mid: Pt = rusher ? [qbSpot[0] + 1, lerp(start[1], qbSpot[1], 0.6)] : [start[0] + (isRun ? 1 : 3), start[1]];
    const fin: Pt = [lerp(mid[0], target[0], closeness), lerp(mid[1], target[1], closeness)];
    dots.push({ id: `d${i}`, label: '', side: 'd', path: [start, mid, fin] });
  });

  // the ball: snap, then handoff or throw, then the carrier
  let ball: Pt[], ballTimes: number[];
  if (isRun || p.kind === 'sack' || p.kind === 'scramble' || p.kind === 'kneel') {
    ball = [[los, MID], [los - 3, MID], carrierEnd]; ballTimes = [0, 0.15, 1];
    if (p.kind === 'sack') { ball = [[los, MID], [los - 7, MID]]; ballTimes = [0, 1]; }
  } else {
    ball = [[los, MID], qbSpot, catchPt, carrierEnd]; ballTimes = [0, 0.3, 0.62, 1];
    if (p.result === 'int') { ball = [[los, MID], qbSpot, catchPt, [catchPt[0] - 8, catchPt[1]]]; }
  }
  if (p.kind === 'penalty' || p.kind === 'kneel') { // flag or kneel: everyone stays lined up
    for (const d of dots) d.path = [d.path[0]];
    ball = [[los, MID]]; ballTimes = [0];
  }
  return { dots, ball, ballTimes, los, first, label: p.kind === 'kneel' ? 'Kneel down' : p.kind === 'penalty' ? `Flag · ${play.formation}` : `${play.formation} · ${concept.name} vs ${dc.name}` };
}

function ballAt(s: Scene, t: number): Pt {
  const { ball, ballTimes } = s;
  if (t <= ballTimes[0]) return ball[0];
  for (let i = 1; i < ball.length; i++) {
    if (t <= ballTimes[i]) {
      const f = (t - ballTimes[i - 1]) / Math.max(1e-6, ballTimes[i] - ballTimes[i - 1]);
      return [lerp(ball[i - 1][0], ball[i][0], ease(f)), lerp(ball[i - 1][1], ball[i][1], ease(f))];
    }
  }
  return ball[ball.length - 1];
}

// The replay draws in screen units: a window of the field around the play is
// stretched to a wide box so the dots stay readable on any screen.
const VW = 1000, VH = 380;
interface View { x0: number; w: number }
const sx = (v: View, x: number) => ((x - v.x0) / v.w) * VW;
const sy = (y: number) => (y / H) * VH;

function viewFor(scene: Scene | null): View {
  if (!scene) return { x0: 0, w: W };
  let lo = scene.los - 18, hi = scene.los + 30;
  for (const d of scene.dots) for (const [x] of d.path) { lo = Math.min(lo, x - 4); hi = Math.max(hi, x + 4); }
  for (const [x] of scene.ball) { lo = Math.min(lo, x - 4); hi = Math.max(hi, x + 4); }
  lo = Math.max(0, lo); hi = Math.min(W, hi);
  if (hi - lo < 56) { const pad = (56 - (hi - lo)) / 2; lo = Math.max(0, lo - pad); hi = Math.min(W, lo + 56); }
  return { x0: lo, w: hi - lo };
}

/** Yard line markings and end zones. */
function Turf({ v, offColor, defColor, offName, defName }: { v: View; offColor: string; defColor: string; offName?: string; defName?: string }) {
  const lines = [], nums = [], stripes = [], hashes = [];
  for (let x = 11; x < 110; x++) if (x % 5) for (const y of [0.06, 0.4, 0.6, 0.94]) hashes.push(<line key={`${x}-${y}`} x1={sx(v, x)} x2={sx(v, x)} y1={VH * y - 4} y2={VH * y + 4} stroke="rgba(255,255,255,0.35)" strokeWidth={1} />);
  for (let x = 10; x <= 110; x += 5) lines.push(<line key={x} x1={sx(v, x)} x2={sx(v, x)} y1={0} y2={VH} stroke="rgba(255,255,255,0.4)" strokeWidth={x % 10 === 0 ? 2 : 1} />);
  for (let i = 0; i < 10; i++) stripes.push(<rect key={i} x={sx(v, 10 + i * 10)} y={0} width={sx(v, 15) - sx(v, 10)} height={VH} fill="#2c7337" />);
  for (let x = 20; x <= 100; x += 10) {
    const n = x <= 60 ? x - 10 : 110 - x;
    nums.push(<text key={x} x={sx(v, x)} y={30} fontSize={22} fill="rgba(255,255,255,0.5)" textAnchor="middle" fontWeight={700}>{n}</text>);
    nums.push(<text key={`b${x}`} x={sx(v, x)} y={VH - 14} fontSize={22} fill="rgba(255,255,255,0.5)" textAnchor="middle" fontWeight={700}>{n}</text>);
  }
  return (
    <g>
      <rect x={0} y={0} width={VW} height={VH} fill="#2f7a3b" />
      {stripes}
      <rect x={sx(v, 0)} y={0} width={sx(v, 10) - sx(v, 0)} height={VH} fill={offColor} opacity={0.5} />
      <rect x={sx(v, 110)} y={0} width={sx(v, 120) - sx(v, 110)} height={VH} fill={defColor} opacity={0.5} />
      {lines}{hashes}{nums}
      {offName && <text x={(sx(v, 0) + sx(v, 10)) / 2} y={VH / 2} fontSize={30} fill="rgba(255,255,255,0.75)" textAnchor="middle" fontWeight={800} letterSpacing={6} transform={`rotate(-90 ${(sx(v, 0) + sx(v, 10)) / 2} ${VH / 2})`} dominantBaseline="middle">{offName}</text>}
      {defName && <text x={(sx(v, 110) + sx(v, 120)) / 2} y={VH / 2} fontSize={30} fill="rgba(255,255,255,0.75)" textAnchor="middle" fontWeight={800} letterSpacing={6} transform={`rotate(90 ${(sx(v, 110) + sx(v, 120)) / 2} ${VH / 2})`} dominantBaseline="middle">{defName}</text>}
      <rect x={0} y={0} width={VW} height={VH} fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth={5} />
    </g>
  );
}

/** Two team colors that can be told apart on the field. */
function hexDist(a: string, b: string) {
  const n = (h: string) => { const x = h.replace('#', ''); const v = parseInt(x.length === 3 ? x.split('').map(c => c + c).join('') : x, 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const [p, q] = [n(a), n(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/** How long a play's replay runs at a given speed (ms). */
export const replayMs = (speed = 1) => 2400 / Math.max(0.25, speed);

/** The big-moment banner for a finished play. */
export function eventFor(p: PlayLog): { art?: string; text: string; tone: 'good' | 'bad' | 'neutral'; small?: boolean } | null {
  if (p.result === 'td') return { art: 'td', text: 'TOUCHDOWN!', tone: 'good' };
  if (p.result === 'int') return { art: 'int', text: 'INTERCEPTED!', tone: 'bad' };
  if (p.result === 'fumble') return { art: 'fumble', text: 'FUMBLE!', tone: 'bad' };
  if (p.result === 'safety') return { art: 'sack', text: 'SAFETY!', tone: 'bad' };
  if (p.kind === 'sack') return { art: 'sack', text: 'SACK!', tone: 'bad' };
  if (p.kind === 'fg' && p.result === 'good') return { art: 'fg', text: "IT'S GOOD!", tone: 'good' };
  if ((p.kind === 'fg' || p.kind === 'xp') && p.result === 'no good') return { art: 'fgmiss', text: 'NO GOOD!', tone: 'bad' };
  if (p.result === 'downs') return { text: 'TURNOVER ON DOWNS', tone: 'bad' };
  if ((p.kind === 'run' || p.kind === 'pass' || p.kind === 'scramble') && p.yards >= 20) return { art: 'big', text: 'BIG PLAY!', tone: 'good' };
  if (p.result === 'first') return { art: 'first', text: 'FIRST DOWN', tone: 'good', small: true };
  return null;
}

const SPRITE = `${import.meta.env.BASE_URL}sprites/player.webp`;
const EVENT = (n: string) => `${import.meta.env.BASE_URL}events/${n}.webp`;
const SW = 46, SH = 37; // sprite size on the field (screen units)

export function FieldReplay({ lg, play, height, speed = 1 }: { lg: League; play: PlayLog | null; height?: number; speed?: number }) {
  const [t, setT] = useState(1);
  const [nonce, setNonce] = useState(0);
  const raf = useRef<number>(0);
  const uid = useId().replace(/:/g, '');
  const key = play ? `${play.q}-${play.clock}-${play.text}` : 'none';
  useEffect(() => {
    if (!play) return;
    const start = performance.now();
    const dur = replayMs(speed);
    const tick = (now: number) => {
      const x = Math.max(0, Math.min(1, (now - start) / dur));
      setT(x);
      if (x < 1) raf.current = requestAnimationFrame(tick);
    };
    setT(0);
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  const offTeam = play ? lg.teams[play.off - 1] : null;
  const g = play ? lg.games.find(x => x.id === lg.live?.gameId && (x.home === play.off || x.away === play.off)) ?? lg.games.find(x => x.log?.includes(play)) : null;
  const defTeam = g && play ? lg.teams[(g.home === play.off ? g.away : g.home) - 1] : null;
  const oc = offTeam?.colors[0] ?? '#f5b301';
  let dcol = defTeam?.colors[0] ?? '#e5e7eb';
  if (hexDist(oc, dcol) < 120) dcol = defTeam && hexDist(oc, defTeam.colors[1]) >= 120 ? defTeam.colors[1] : '#f1f5f9';
  const scene = useMemo(() => (play ? buildScene(play) : null), [play]);
  const v = useMemo(() => viewFor(scene), [scene]);
  const b = scene ? ballAt(scene, t) : null;
  // a pass is in the air between the throw and the catch: the ball rises, its shadow stays on the grass
  const inAir = scene && scene.ball.length >= 4 && t > scene.ballTimes[1] && t < scene.ballTimes[2];
  const lift = inAir && scene ? Math.sin(((t - scene.ballTimes[1]) / (scene.ballTimes[2] - scene.ballTimes[1])) * Math.PI) : 0;
  const ballDir = scene && b ? (() => { const n = ballAt(scene, Math.min(1, t + 0.02)); return Math.atan2(sy(n[1]) - sy(b[1]), sx(v, n[0]) - sx(v, b[0])) * 180 / Math.PI; })() : 0;
  const trail: string = scene ? Array.from({ length: 24 }, (_, i) => ballAt(scene, (t * i) / 23)).map(([x, y]) => `${sx(v, x).toFixed(1)},${sy(y).toFixed(1)}`).join(' ') : '';
  const ev = play && t >= 1 ? eventFor(play) : null;
  const mine = play?.off === lg.userTeamId;
  const tint = (id: string, color: string) => (
    <filter id={id} colorInterpolationFilters="sRGB">
      <feFlood floodColor={color} result="c" />
      <feBlend in="SourceGraphic" in2="c" mode="multiply" result="m" />
      <feComposite in="m" in2="SourceAlpha" operator="in" />
    </filter>
  );
  return (
    <div className="relative rounded-lg overflow-hidden border border-line bg-[#2f7a3b]" style={height ? { height } : { aspectRatio: `${VW} / ${VH}` }}>
      <svg viewBox={`0 0 ${VW} ${VH}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>{tint(`o${uid}`, oc)}{tint(`d${uid}`, dcol)}</defs>
        <Turf v={v} offColor={oc} defColor={dcol} offName={offTeam?.abbr} defName={defTeam?.abbr} />
        {scene && (
          <>
            <line x1={sx(v, scene.los)} x2={sx(v, scene.los)} y1={0} y2={VH} stroke="#60a5fa" strokeWidth={3} />
            {scene.first !== null && <line x1={sx(v, scene.first)} x2={sx(v, scene.first)} y1={0} y2={VH} stroke="#facc15" strokeWidth={3} />}
            {t > 0.05 && <polyline points={trail} fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth={2.5} strokeDasharray="6 6" />}
            {scene.dots.map(d => {
              const [x, y] = along(d.path, t);
              const [nx, ny] = along(d.path, Math.min(1, t + 0.03));
              const moving = Math.hypot(nx - x, ny - y) > 0.02;
              const ang = moving ? Math.atan2(sy(ny) - sy(y), sx(v, nx) - sx(v, x)) * 180 / Math.PI : d.side === 'o' ? 0 : 180;
              const X = sx(v, x), Y = sy(y);
              return (
                <g key={d.id}>
                  <ellipse cx={X + 3} cy={Y + 4} rx={SW / 2.3} ry={SH / 2.6} fill="rgba(0,0,0,0.28)" />
                  <image href={SPRITE} x={X - SW / 2} y={Y - SH / 2} width={SW} height={SH} filter={`url(#${d.side}${uid})`} transform={`rotate(${ang.toFixed(1)} ${X} ${Y})`} />
                  {d.label && <text x={X} y={Y + SH / 2 + 9} fontSize={10} textAnchor="middle" fill="#fff" fontWeight={800} stroke="rgba(0,0,0,0.6)" strokeWidth={2.5} paintOrder="stroke">{d.label}</text>}
                </g>
              );
            })}
            {b && (
              <g>
                {lift > 0 && <ellipse cx={sx(v, b[0])} cy={sy(b[1]) + 4} rx={6} ry={3} fill="rgba(0,0,0,0.3)" />}
                <g transform={`translate(${sx(v, b[0])} ${sy(b[1]) - lift * 26}) rotate(${ballDir.toFixed(1)}) scale(${1 + lift * 0.8})`}>
                  <ellipse rx={8} ry={5} fill="#8b4513" stroke="#3b1d0a" strokeWidth={1.2} />
                  <line x1={-3.5} x2={3.5} y1={0} y2={0} stroke="#fff" strokeWidth={1.2} />
                  {[-2, 0, 2].map(k => <line key={k} x1={k} x2={k} y1={-1.5} y2={1.5} stroke="#fff" strokeWidth={0.9} />)}
                </g>
              </g>
            )}
          </>
        )}
      </svg>
      {scene && <div className="absolute left-2 top-2 text-[11px] bg-black/55 rounded px-2 py-0.5">{scene.label}</div>}
      {ev && (
        <div key={key} className={`gd-pop absolute inset-0 grid place-items-center pointer-events-none ${ev.small ? 'items-end pb-3' : ''}`}>
          <div className={`flex items-center gap-3 rounded-xl px-4 py-2 shadow-2xl ${ev.small ? 'bg-black/75' : 'bg-black/75'}`}>
            {ev.art && <img src={EVENT(ev.art)} alt="" className={ev.small ? 'h-10 w-10 object-contain' : 'h-16 w-16 md:h-24 md:w-24 object-contain'} />}
            <span className={`font-display tracking-wide ${ev.small ? 'text-xl' : 'text-3xl md:text-5xl'} ${ev.tone === 'neutral' ? 'text-white' : (ev.tone === 'good') === mine ? 'text-accent' : 'text-red-400'}`}>{ev.text}</span>
          </div>
        </div>
      )}
      {play && t >= 1 && (
        <button className="absolute right-2 top-2 text-[11px] bg-black/55 rounded px-2 py-0.5 hover:bg-black/75" onClick={() => setNonce(n => n + 1)}>
          ↻ Replay
        </button>
      )}
      {!play && <div className="absolute inset-0 grid place-items-center text-sm text-white/80">Kickoff coming up</div>}
    </div>
  );
}

/** Small static diagram of a formation, for the Playbook screen. */
export function FormationDiagram({ formation, color = '#f5b301' }: { formation: string; color?: string }) {
  const f = FORMATIONS[formation];
  return (
    <svg viewBox="-25 -3 50 12" className="w-full h-20 bg-[#2f7a3b] rounded">
      <line x1={-25} x2={25} y1={-0.9} y2={-0.9} stroke="#60a5fa" strokeWidth={0.3} />
      {f.map(([role, x, y]) => (
        <g key={role}>
          <circle cx={y} cy={-x} r={1.3} fill={color} stroke="#fff" strokeWidth={0.25} />
          <text x={y} y={-x + 0.45} fontSize={1.1} textAnchor="middle" fill="#111" fontWeight={700}>{role.replace(/[0-9]/, '')}</text>
        </g>
      ))}
    </svg>
  );
}
