// The replay of one play: players in school uniforms act it out on a canvas.
// playScene.ts decides who does what, fieldCanvas.ts draws it.

import { useEffect, useMemo, useRef, useState } from 'react';
import { FORMATIONS } from '../../data/playbook';
import type { League, PlayLog } from '../../engine/types';
import { drawPlay, loadPlayers, skinOf, uniformsFor, type Cast, type Paint } from './fieldCanvas';
import { buildScene, sceneSeconds } from './playScene';

/** How long a play's replay runs at a given speed (ms). */
export const replayMs = (play: PlayLog, speed = 1) => (sceneSeconds(buildScene(play)) * 1000) / Math.max(0.25, speed);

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

const EVENT = (n: string) => `${import.meta.env.BASE_URL}events/${n}.webp`;

export function FieldReplay({ lg, play, height, speed = 1 }: { lg: League; play: PlayLog | null; height?: number; speed?: number }) {
  const [done, setDone] = useState(true);
  const [nonce, setNonce] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0); // seconds into the film, so a new speed or screen size carries on from here
  const pace = useRef(speed);
  pace.current = speed;
  const key = play ? `${play.q}-${play.clock}-${play.text}` : 'none';
  const scene = useMemo(() => (play ? buildScene(play) : null), [play]);
  const offTeam = play ? lg.teams[play.off - 1] : null;
  const g = play ? lg.games.find(x => x.id === lg.live?.gameId && (x.home === play.off || x.away === play.off)) ?? lg.games.find(x => x.log?.includes(play)) : null;
  const defTeam = g && play ? lg.teams[(g.home === play.off ? g.away : g.home) - 1] : null;

  const look = useMemo(() => {
    const oc: [string, string] = offTeam?.colors ?? ['#1d4ed8', '#f5b301'], dc: [string, string] = defTeam?.colors ?? ['#b91c1c', '#e5e7eb'];
    const offHome = !!g && g.home === play?.off, kit = offHome ? uniformsFor(oc, dc) : uniformsFor(dc, oc);
    const paint: Paint = { offColor: oc[0], defColor: dc[0], offName: offTeam?.abbr ?? '', defName: defTeam?.abbr ?? '' };
    const cast: Cast = {
      off: offHome ? kit.home : kit.away, def: offHome ? kit.away : kit.home,
      skin: id => skinOf((scene?.actors.find(a => a.id === id)?.side === 'd' ? defTeam?.id : offTeam?.id) ?? 1, id),
      tag: id => { const pid = scene?.actors.find(a => a.id === id)?.pid, p = pid !== undefined ? lg.players[pid] : undefined; return p ? `#${p.num} ${p.last}` : null; },
    };
    return { paint, cast };
  }, [lg, play, scene, offTeam, defTeam, g]);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let raf = 0, before = performance.now(), live = true;
    const film = scene ? scene.dur / sceneSeconds(scene) : 1;
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight, r = Math.min(2.5, window.devicePixelRatio || 1);
      if (!w || !h) return;
      const pw = Math.round(w * r), ph = Math.round(h * r);
      if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph; }
      const c = el.getContext('2d');
      if (!c) return; // phones low on memory can refuse a canvas
      c.setTransform(r, 0, 0, r, 0, 0); c.imageSmoothingQuality = 'high';
      // a drawing problem must never take the whole game down with it
      try { drawPlay(c, scene, clock.current, w, h, look.paint, look.cast); } catch (e) { console.error('replay drawing failed', e); }
    };
    const tick = (now: number) => {
      if (!live) return;
      clock.current = Math.min(scene!.dur, clock.current + (Math.max(0, now - before) / 1000) * pace.current * film);
      before = now; draw();
      if (clock.current < scene!.dur) raf = requestAnimationFrame(tick); else setDone(true);
    };
    clock.current = 0;
    if (scene) { setDone(false); raf = requestAnimationFrame(tick); }
    draw();
    loadPlayers().then(() => { if (live) draw(); }, () => { /* offline without the pictures: plain dots still show the play */ });
    const size = new ResizeObserver(draw); size.observe(el);
    return () => { live = false; cancelAnimationFrame(raf); size.disconnect(); };
    // the play's key, not its object: the same play must not start over when the league saves
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, nonce]);

  const ev = play && done ? eventFor(play) : null;
  const mine = play?.off === lg.userTeamId;
  return (
    <div className={`relative rounded-lg overflow-hidden border border-line bg-[#245c30] ${height ? '' : 'aspect-[4/3] sm:aspect-[21/10]'}`} style={height ? { height } : undefined}>
      <canvas ref={canvas} className="absolute inset-0 w-full h-full" role="img" aria-label={play ? `Replay: ${play.text}` : 'The field before kickoff'} />
      {scene && <div className="absolute left-2 top-2 text-[11px] bg-black/55 rounded px-2 py-0.5">{scene.label}</div>}
      {ev && (
        <div key={key} className={`gd-pop absolute inset-0 grid place-items-center pointer-events-none ${ev.small ? 'items-end pb-3' : ''}`}>
          <div className={`flex items-center gap-3 rounded-xl px-4 py-2 shadow-2xl ${ev.small ? 'bg-black/75' : 'bg-black/75'}`}>
            {ev.art && <img src={EVENT(ev.art)} alt="" className={ev.small ? 'h-10 w-10 object-contain' : 'h-16 w-16 md:h-24 md:w-24 object-contain'} />}
            <span className={`font-display tracking-wide ${ev.small ? 'text-xl' : 'text-3xl md:text-5xl'} ${ev.tone === 'neutral' ? 'text-white' : (ev.tone === 'good') === mine ? 'text-accent' : 'text-red-400'}`}>{ev.text}</span>
          </div>
        </div>
      )}
      {play && done && (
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
