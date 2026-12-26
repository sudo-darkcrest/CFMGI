import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { playByPlayGame } from '../src/engine/pbp';
import type { PlayLog } from '../src/engine/types';
import { ballAt, buildScene, holderAt, lookAt, posAt, sceneSeconds } from '../src/ui/components/playScene';
import { skinOf } from '../src/ui/components/fieldCanvas';
import sheet from '../src/data/playerSprites.json';

const lg = newLeague({ seed: 7, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Play caller' as const }, careerMode: 'coach' as const, start: 'pick' as const });
const logs: PlayLog[] = lg.games.filter(g => g.week <= 2 && g.divisionId === 1).slice(0, 60).flatMap((g, i) => playByPlayGame(lg, g, 500 + i).log);
const name = (p: PlayLog) => `${p.kind} ${p.result} yl${p.yl} ${p.yards} ${p.call} ${p.text}`;

describe('live game replay', () => {
  it('puts 22 players on the field and keeps them on it, whatever the play', () => {
    const kinds = new Set<string>();
    for (const p of logs) {
      kinds.add(`${p.kind}/${p.result}`);
      const s = buildScene(p);
      const n = name(p);
      expect(s.actors.filter(a => a.side === 'o').length, n).toBe(11);
      expect(s.actors.filter(a => a.side === 'd').length, n).toBe(11);
      expect(new Set(s.actors.map(a => a.id)).size, n).toBe(22);
      expect(s.dur, n).toBeGreaterThan(1.2); expect(s.dur, n).toBeLessThan(15); expect(sceneSeconds(s)).toBeLessThan(8);
      for (const a of s.actors) for (const k of a.keys) if (!(k.x >= 0 && k.x <= 120 && k.y >= 0 && k.y <= 53.3 && k.t >= 0)) throw new Error(`${a.id} off the field: ${JSON.stringify(k)} ${n}`);
      for (const a of s.actors) for (let i = 1; i < a.keys.length; i++) if (a.keys[i].t < a.keys[i - 1].t) throw new Error(`${a.id} goes back in time: ${n}`);
      for (let i = 1; i < s.ball.length; i++) expect(s.ball[i].t, n).toBeGreaterThanOrEqual(s.ball[i - 1].t);
    }
    for (const k of ['run/gain', 'pass/td', 'pass/int', 'pass/incomplete', 'sack/gain', 'punt/gain', 'fg/good', 'xp/good', 'kickoff/gain', 'penalty/penalty']) expect(kinds, k).toContain(k);
  });

  it('ends the play where the play log says it ended', () => {
    for (const p of logs) {
      if (!['run', 'pass', 'sack', 'scramble'].includes(p.kind) || !['gain', 'first', 'td'].includes(p.result)) continue;
      const s = buildScene(p), who = holderAt(s, s.dur);
      expect(who, name(p)).toBeTruthy();
      const x = posAt(s.actors.find(a => a.id === who)!, s.dur)[0];
      if (p.result === 'td') expect(x, name(p)).toBeGreaterThan(110);
      else expect(Math.abs(x - (10 + p.yl + p.yards)), name(p)).toBeLessThan(1.6);
    }
  });

  it('nobody moves at a silly speed', () => {
    let fast = 0, seen = 0;
    for (const p of logs.filter((_, i) => i % 5 === 0)) {
      const s = buildScene(p);
      for (const a of s.actors) for (let t = 0; t < s.dur; t += 0.1) {
        const [x, y] = posAt(a, t), [u, v] = posAt(a, t + 0.1), sp = Math.hypot(u - x, v - y) / 0.1;
        seen++; if (sp > 15) fast++;
      }
    }
    expect(fast / seen).toBeLessThan(0.004);
  });

  it('has a picture for every pose the script asks for', () => {
    const frames = sheet.frames as unknown as Record<string, Record<string, unknown>>;
    for (const p of logs.filter((_, i) => i % 7 === 0)) {
      const s = buildScene(p);
      for (const a of s.actors) for (let t = 0; t <= s.dur; t += 0.25) {
        const l = lookAt(s, a, t);
        if (!frames[a.big ? 'big' : 'skill'][l.act]) throw new Error(`${a.id} ${a.big} ${l.act} ${name(p)}`);
        if (!Number.isFinite(l.x + l.y + l.step + l.face)) throw new Error('bad number');
      }
      const b = ballAt(s, s.dur); expect(Number.isFinite(b.x + b.y + b.z)).toBe(true);
    }
  });

  it('gives every player on every team a real skin tone', () => {
    const spots = new Set(logs.flatMap(p => buildScene(p).actors.map(a => a.id))), seen = new Set<number>();
    for (let team = 1; team <= 600; team++) for (const s of spots) seen.add(skinOf(team, s));
    expect([...seen].sort()).toEqual([0, 1, 2, 3]);
  });
});
