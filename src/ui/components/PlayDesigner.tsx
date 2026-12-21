import { useRef, useState } from 'react';
import { DEF_CALLS, FORMATIONS } from '../../data/playbook';
import { cid, conceptOf, formationProblem, registerCustomPlays, ROUTES, SKILL_ROLES } from '../../engine/customPlays';
import { CONCEPTS } from '../../data/playbook';
import { sandbox, type SandboxResult } from '../../engine/pbp';
import type { CustomPlay, League } from '../../engine/types';
import { Section, Tip } from './common';
import { useGame } from '../store';

const BASES = Object.keys(FORMATIONS).filter(f => !f.startsWith('custom:'));
const TYPE_LABEL: Record<string, string> = {
  run_in: 'Inside run', run_out: 'Outside run', option: 'QB run', screen: 'Screen', quick: 'Quick pass', short: 'Short pass',
  medium: 'Medium pass', deep: 'Deep shot', pa_short: 'Play-action', pa_deep: 'Play-action deep',
};

function blank(base = 'Shotgun Spread'): CustomPlay {
  const spots = FORMATIONS[base].map(([r, x, y]) => [r, x, y] as [string, number, number]);
  const routes: Record<string, string> = {};
  for (const [r] of spots) if (SKILL_ROLES.includes(r as never)) routes[r] = r === 'RB' || r === 'FB' ? 'block' : 'hitch';
  return { id: `p${Date.now().toString(36)}`, name: 'My play', spots, routes, reads: ['WR1'], kind: 'pass', playAction: false, carrier: 'RB', dir: 0 };
}

/** Points of a player's route on the field (x downfield, y sideways). */
function routePoints(p: CustomPlay, role: string, x: number, y: number): [number, number][] {
  if (p.kind === 'run' && role === p.carrier) {
    const outside = p.routes[role] === 'outside';
    const d = p.dir ?? 0;
    return [[x, y], [0.5, d * (outside ? 12 : 3)], [8, d * (outside ? 16 : 5)]];
  }
  if (p.kind === 'run') return [[x, y], [x + 2, y]];
  const r = ROUTES[p.routes[role] ?? 'block'];
  if (!r) return [[x, y]];
  const toward = y === 0 ? 1 : -Math.sign(y);
  return [[x, y], ...r.path.map(([dx, dy]) => [x + dx, y + toward * dy] as [number, number])];
}

export function PlayDesigner({ lg }: { lg: League }) {
  const { touch, notify } = useGame();
  const [play, setPlay] = useState<CustomPlay>(() => blank());
  const [sel, setSel] = useState<string>('WR1');
  const [def, setDef] = useState('mix');
  const [result, setResult] = useState<SandboxResult | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);
  const team = lg.teams[lg.userTeamId - 1];
  const problem = formationProblem(play.spots);
  const concept = conceptOf(play);
  const nextOpp = lg.games.find(g => !g.played && (g.home === team.id || g.away === team.id));
  const oppId = nextOpp ? (nextOpp.home === team.id ? nextOpp.away : nextOpp.home) : (team.rivals[0] ?? (team.id === 1 ? 2 : 1));

  const set = (fn: (p: CustomPlay) => void) => setPlay(p => { const c = structuredClone(p); fn(c); return c; });
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !svg.current) return;
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const loc = pt.matrixTransform(svg.current.getScreenCTM()!.inverse());
    const y = Math.max(-25, Math.min(25, Math.round(loc.x * 2) / 2));
    const x = Math.max(-8, Math.min(0, Math.round(-loc.y * 2) / 2));
    const role = drag.current;
    set(p => { const s = p.spots.find(q => q[0] === role); if (s) { s[1] = role === 'QB' ? Math.min(-1, x) : x; s[2] = role === 'QB' ? 0 : y; } });
  };
  const save = () => {
    if (problem) { notify(problem); return; }
    touch(l => {
      const i = l.customPlays.findIndex(p => p.id === play.id);
      if (i >= 0) l.customPlays[i] = structuredClone(play);
      else if (l.customPlays.length >= 20) { notify('You can keep 20 plays. Delete one first.'); return; }
      else l.customPlays.push(structuredClone(play));
      registerCustomPlays(l);
      notify(`Saved "${play.name}". It is in your game-day playbook now.`);
    });
  };
  const test = () => {
    if (problem) { notify(problem); return; }
    FORMATIONS[cid(play)] = play.spots as never;
    CONCEPTS[cid(play)] = concept;
    setResult(sandbox(lg, `${cid(play)}|${cid(play)}`, def, oppId, 400, play.name.length + play.spots.length));
  };
  const skill = SKILL_ROLES.filter(r => play.spots.some(s => s[0] === r));
  const pct = (v: number) => `${Math.round(v * 100)}%`;

  return (
    <div className="space-y-5">
      <Section title="Play designer" right={<span className="text-xs text-slate-400">Drag players to move them. Click a player to give him a route.</span>}>
        <div className="grid lg:grid-cols-[1fr_320px] gap-4">
          <div>
            <svg ref={svg} viewBox="-27 -32 54 42" className="w-full bg-[#2f7a3b] rounded touch-none select-none"
              onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}>
              {Array.from({ length: 9 }, (_, i) => <line key={i} x1={-26.5} x2={26.5} y1={-i * 5 + 5} y2={-i * 5 + 5} stroke="#ffffff22" strokeWidth={0.15} />)}
              <line x1={-26.5} x2={26.5} y1={0.9} y2={0.9} stroke="#60a5fa" strokeWidth={0.3} />
              <text x={-26} y={2.8} fontSize={1.4} fill="#ffffff88">line of scrimmage</text>
              <defs><marker id="arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill="#fde68a" /></marker></defs>
              {play.spots.filter(([r]) => SKILL_ROLES.includes(r as never) || (play.kind === 'run' && r === play.carrier)).map(([r, x, y]) => {
                const pts = routePoints(play, r, x, y);
                const isRead = play.reads.indexOf(r);
                return <polyline key={`r${r}`} points={pts.map(([px, py]) => `${py},${-px}`).join(' ')} fill="none" stroke={r === sel ? '#fde68a' : isRead >= 0 || (play.kind === 'run' && r === play.carrier) ? '#fbbf24' : '#ffffffaa'} strokeWidth={r === sel ? 0.45 : 0.3} markerEnd="url(#arrow)" strokeDasharray={play.routes[r] === 'block' ? '0.6 0.5' : undefined} />;
              })}
              {play.spots.map(([r, x, y]) => {
                const ol = ['LT', 'LG', 'C', 'RG', 'RT'].includes(r);
                const read = play.reads.indexOf(r);
                return (
                  <g key={r} style={{ cursor: ol ? 'default' : 'grab' }} onPointerDown={e => { if (ol) return; (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = r; setSel(r); }}>
                    <circle cx={y} cy={-x} r={1.4} fill={r === sel ? '#fde68a' : team.colors[0]} stroke="#fff" strokeWidth={0.25} />
                    <text x={y} y={-x + 0.5} fontSize={1.1} textAnchor="middle" fill={r === sel ? '#111' : '#fff'} fontWeight={700} pointerEvents="none">{r.replace(/[0-9]/, '')}</text>
                    {read >= 0 && play.kind !== 'run' && <g pointerEvents="none"><circle cx={y + 1.4} cy={-x - 1.4} r={0.8} fill="#111" /><text x={y + 1.4} y={-x - 1.05} fontSize={1} textAnchor="middle" fill="#fde68a" fontWeight={700}>{read + 1}</text></g>}
                  </g>
                );
              })}
            </svg>
            {problem ? <div className="text-sm text-bad mt-2">⚠ {problem}</div> : <div className="text-xs text-good mt-2">✓ Legal formation</div>}
          </div>

          <div className="space-y-3 text-sm">
            <label className="block"><span className="text-xs text-slate-400">Play name</span><input className="input" value={play.name} maxLength={24} onChange={e => set(p => { p.name = e.target.value; })} /></label>
            <div className="flex gap-2 items-end">
              <label className="flex-1"><span className="text-xs text-slate-400">Start from formation</span>
                <select className="input" value="" onChange={e => { if (e.target.value) { const b = blank(e.target.value); setPlay(p => ({ ...b, id: p.id, name: p.name })); setResult(null); } }}>
                  <option value="">Choose...</option>{BASES.map(f => <option key={f}>{f}</option>)}
                </select>
              </label>
            </div>
            <div className="flex gap-1">
              {(['pass', 'run', 'screen'] as const).map(k => <button key={k} className={`btn flex-1 ${play.kind === k ? 'btn-primary' : ''}`} onClick={() => set(p => { p.kind = k; })}>{k === 'pass' ? 'Pass' : k === 'run' ? 'Run' : 'Screen'}</button>)}
            </div>
            {play.kind === 'pass' && <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={play.playAction} onChange={e => set(p => { p.playAction = e.target.checked; })} /> <Tip tip="Fake a handoff first. Works best when the defense crowds the box.">Play-action fake</Tip></label>}

            {play.kind === 'run' ? (
              <div className="space-y-2">
                <label className="block"><span className="text-xs text-slate-400">Ball carrier</span>
                  <select className="input" value={play.carrier} onChange={e => set(p => { p.carrier = e.target.value; })}>
                    {['RB', 'FB', 'QB', 'WR3'].filter(r => play.spots.some(s => s[0] === r)).map(r => <option key={r}>{r}</option>)}
                  </select>
                </label>
                <div className="flex gap-1">{[['inside', 'Inside'], ['outside', 'Outside']].map(([k, l]) => <button key={k} className={`btn flex-1 ${(play.routes[play.carrier ?? 'RB'] === 'outside') === (k === 'outside') ? 'btn-primary' : ''}`} onClick={() => set(p => { p.routes[p.carrier ?? 'RB'] = k; })}>{l}</button>)}</div>
                <div className="flex gap-1">{[[-1, 'Left'], [0, 'Middle'], [1, 'Right']].map(([d, l]) => <button key={d} className={`btn flex-1 ${play.dir === d ? 'btn-primary' : ''}`} onClick={() => set(p => { p.dir = d as number; })}>{l}</button>)}</div>
              </div>
            ) : (
              <div>
                <div className="text-xs text-slate-400 mb-1">Route for <b className="text-slate-200">{sel}</b>{!skill.includes(sel as never) && ' (pick a receiver or back)'}</div>
                <div className="grid grid-cols-3 gap-1">
                  {Object.entries(ROUTES).filter(([, r]) => r.for !== 'back' || sel === 'RB' || sel === 'FB').map(([k, r]) => (
                    <button key={k} disabled={!skill.includes(sel as never)} title={r.desc} onClick={() => set(p => { p.routes[sel] = k; if (k === 'block') p.reads = p.reads.filter(x => x !== sel); })}
                      className={`px-1 py-1 rounded text-[11px] border ${play.routes[sel] === k ? 'border-accent bg-accent/20' : 'border-line bg-panel2 hover:border-accent'} disabled:opacity-40`}>{r.name}</button>
                  ))}
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-slate-400">QB reads:</span>
                  <span className="font-semibold">{play.reads.length ? play.reads.join(' → ') : 'none'}</span>
                </div>
                <div className="flex gap-1 mt-1">
                  <button className="btn text-xs flex-1" disabled={!skill.includes(sel as never) || play.reads.includes(sel) || play.routes[sel] === 'block' || play.reads.length >= 4} onClick={() => set(p => { p.reads.push(sel); })}>Add {sel} as read {play.reads.length + 1}</button>
                  <button className="btn text-xs" onClick={() => set(p => { p.reads = []; })}>Clear</button>
                </div>
              </div>
            )}

            <div className="rounded-lg bg-panel2 px-3 py-2 text-xs text-slate-300">
              Engine reads this as: <b>{TYPE_LABEL[concept.type]}</b>{concept.depth > 0 ? `, ${concept.depth} yards` : ''} to the <b>{concept.target}</b>.
              {play.kind !== 'run' && !play.reads.length && <div className="text-bad">Pick at least one read.</div>}
            </div>
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" onClick={save} disabled={!!problem || (play.kind !== 'run' && !play.reads.length)}>Save play</button>
              <button className="btn" onClick={() => { setPlay(blank()); setResult(null); }}>New</button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Sandbox: test it before game day">
        <div className="flex flex-wrap items-end gap-3">
          <label><span className="text-xs text-slate-400 block">Against</span>
            <select className="input w-auto!" value={def} onChange={e => setDef(e.target.value)}>
              <option value="mix">A mix of every defense</option>
              {DEF_CALLS.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </label>
          <div className="text-xs text-slate-400 pb-2">Your starters vs {lg.teams[oppId - 1].school}'s starters, 400 snaps from your own 35.</div>
          <button className="btn btn-primary" onClick={test} disabled={!!problem || (play.kind !== 'run' && !play.reads.length)}>Run 400 snaps</button>
        </div>
        {result && (
          <div className="mt-3 space-y-2">
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-center">
              {[['Yards per play', result.avg.toFixed(1)], ['Success (4+ yds)', pct(result.success)], ['Big plays (20+)', pct(result.big)],
                ...(play.kind !== 'run' ? [['Completion', pct(result.comp)], ['Sacks', pct(result.sacks)]] : [['Touchdowns', pct(result.td)]]), ['Turnovers', pct(result.turnovers)]].map(([l, v]) => (
                <div key={l} className="rounded bg-panel2 px-2 py-2"><div className="text-[11px] text-slate-400">{l}</div><div className="font-display text-xl">{v}</div></div>
              ))}
            </div>
            <div className="text-xs text-slate-400">Most common reasons: {result.why.join(' · ')}</div>
          </div>
        )}
      </Section>

      <Section title={`Your plays (${lg.customPlays.length} / 20)`}>
        {lg.customPlays.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {lg.customPlays.map(p => {
              const c = conceptOf(p);
              return (
                <div key={p.id} className="rounded-lg border border-line bg-panel2 px-3 py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0"><div className="font-semibold truncate">{p.name}</div><div className="text-[11px] text-slate-400">{TYPE_LABEL[c.type]}{c.depth > 0 ? ` · ${c.depth} yds` : ''} · to {c.target}</div></div>
                  <button className="btn text-xs py-0.5!" onClick={() => { setPlay(structuredClone(p)); setResult(null); }}>Edit</button>
                  <button className="btn text-xs py-0.5!" onClick={() => touch(l => { l.customPlays = l.customPlays.filter(x => x.id !== p.id); })}>Delete</button>
                </div>
              );
            })}
          </div>
        ) : <p className="text-sm text-slate-400">No custom plays yet. Saved plays show up on the game-day play-calling screen, and your coordinators can call them too.</p>}
      </Section>
    </div>
  );
}
