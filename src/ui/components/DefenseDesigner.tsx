import { useState } from 'react';
import { cdefId, defenseProblem, FRONTS, registerCustomDefense, toDefCall } from '../../engine/customDefense';
import { sandboxDefense, type SandboxResult } from '../../engine/pbp';
import type { CustomDef, League } from '../../engine/types';
import { Section } from './common';
import { useGame } from '../store';

const blank = (): CustomDef => ({ id: `d${Date.now().toString(36)}`, name: 'My defense', front: '4-3', blitz: [], coverage: 'zone', deep: 1 });

/** Design your own defensive calls: pick a front, tap linebackers and defensive backs to send them, choose the coverage. */
export function DefenseDesigner({ lg }: { lg: League }) {
  const { touch, notify } = useGame();
  const [d, setD] = useState<CustomDef>(blank);
  const [result, setResult] = useState<SandboxResult | null>(null);
  const team = lg.teams[lg.userTeamId - 1];
  const spots = FRONTS[d.front];
  const call = toDefCall(d);
  const problem = defenseProblem(d);
  const nextOpp = lg.games.find(g => !g.played && (g.home === team.id || g.away === team.id));
  const oppId = nextOpp ? (nextOpp.home === team.id ? nextOpp.away : nextOpp.home) : (team.rivals[0] ?? (team.id === 1 ? 2 : 1));
  const mine = lg.customDefense ?? [];
  const set = (fn: (x: CustomDef) => void) => { setResult(null); setD(x => { const c = structuredClone(x); fn(c); return c; }); };
  // deep defenders: the safeties first, then corners
  const coverDbs = spots.filter(s => s.group === 'DB' && !d.blitz.includes(s.id)).sort((a, b) => b.x - a.x);
  const deepIds = new Set(coverDbs.slice(0, d.deep).map(s => s.id));
  const toggle = (id: string, group: string) => { if (group === 'DL') return; set(x => { x.blitz = x.blitz.includes(id) ? x.blitz.filter(b => b !== id) : [...x.blitz, id]; }); };
  const save = () => {
    if (problem) { notify(problem); return; }
    touch(l => {
      l.customDefense ??= [];
      const i = l.customDefense.findIndex(x => x.id === d.id);
      if (i >= 0) l.customDefense[i] = structuredClone(d);
      else if (l.customDefense.length >= 12) { notify('You can keep 12 defensive calls. Delete one first.'); return; }
      else l.customDefense.push(structuredClone(d));
      registerCustomDefense(l);
      notify(`Saved "${d.name}". You can call it on game day, and your defensive coordinator will mix it in.`);
    });
  };
  const test = () => {
    if (problem) { notify(problem); return; }
    registerCustomDefense({ ...lg, customDefense: [...mine.filter(x => x.id !== d.id), d] } as League);
    setResult(sandboxDefense(lg, cdefId(d), oppId, 400, d.name.length + d.blitz.length * 7 + d.deep));
    registerCustomDefense(lg);
  };
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="space-y-4">
      <Section title="Defense designer">
        <div className="grid lg:grid-cols-[1fr_300px] gap-4">
          <div>
            <svg viewBox="-26 -21 52 25" className="w-full bg-[#2f7a3b] rounded touch-none select-none">
              <line x1={-26} x2={26} y1={0} y2={0} stroke="#60a5fa" strokeWidth={0.3} />
              {/* the offense, for reference */}
              {[-4, -2, 0, 2, 4].map(y => <rect key={y} x={y - 0.8} y={0.6} width={1.6} height={1.6} fill="#e2e8f0" opacity={0.6} rx={0.3} />)}
              <circle cx={0} cy={3.4} r={0.9} fill="#e2e8f0" opacity={0.6} />
              {spots.map(s => {
                const blitz = d.blitz.includes(s.id), deep = deepIds.has(s.id);
                const cx = s.y, cy = -s.x - (deep ? 3 : 0);
                return (
                  <g key={s.id} onClick={() => toggle(s.id, s.group)} className={s.group === 'DL' ? '' : 'cursor-pointer'}>
                    {(blitz || s.group === 'DL') && <line x1={cx} y1={cy} x2={cx * 0.15} y2={2.6} stroke="#ef4444" strokeWidth={0.35} strokeDasharray={s.group === 'DL' ? '0.6 0.5' : undefined} markerEnd="url(#arrow)" />}
                    {deep && <circle cx={cx} cy={cy} r={3.2} fill="#3b82f6" opacity={0.25} />}
                    {!blitz && !deep && s.group !== 'DL' && d.coverage === 'zone' && <ellipse cx={cx} cy={cy + 1.2} rx={3.2} ry={1.6} fill="#facc15" opacity={0.18} />}
                    <circle cx={cx} cy={cy} r={1.3} fill={team.colors[0]} stroke={blitz ? '#facc15' : '#fff'} strokeWidth={blitz ? 0.55 : 0.25} />
                    <text x={cx} y={cy + 0.42} fontSize={1} textAnchor="middle" fill="#fff" fontWeight={700} style={{ pointerEvents: 'none' }}>{s.label}</text>
                  </g>
                );
              })}
              <defs><marker id="arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" /></marker></defs>
            </svg>
            <p className="text-xs text-slate-400 mt-2">Tap a linebacker or defensive back to send him after the quarterback (yellow ring and red arrow). Tap again to keep him in coverage. Blue circles play deep; yellow areas are zone drops.</p>
          </div>
          <div className="space-y-3">
            <label className="block"><span className="text-xs text-slate-400">Name</span>
              <input className="input w-full" value={d.name} maxLength={24} onChange={e => set(x => { x.name = e.target.value; })} /></label>
            <label className="block"><span className="text-xs text-slate-400">Front</span>
              <select className="input w-full" value={d.front} onChange={e => set(x => { x.front = e.target.value as CustomDef['front']; x.blitz = []; })}>
                <option value="4-3">4-3 (4 linemen, 3 linebackers)</option>
                <option value="3-4">3-4 (3 linemen, 4 linebackers)</option>
                <option value="Nickel">Nickel (5 defensive backs)</option>
                <option value="Dime">Dime (6 defensive backs)</option>
              </select></label>
            <div><span className="text-xs text-slate-400 block">Coverage</span>
              <div className="flex gap-2">
                {(['zone', 'man'] as const).map(c => <button key={c} className={`btn flex-1 ${d.coverage === c ? 'btn-primary' : ''}`} onClick={() => set(x => { x.coverage = c; })}>{c === 'zone' ? 'Zone' : 'Man to man'}</button>)}
              </div></div>
            <div><span className="text-xs text-slate-400 block">Deep defenders</span>
              <div className="flex gap-2">
                {([0, 1, 2, 3] as const).map(n => <button key={n} className={`btn flex-1 ${d.deep === n ? 'btn-primary' : ''}`} onClick={() => set(x => { x.deep = n; })}>{n}</button>)}
              </div></div>
            <div className="rounded bg-panel2 px-3 py-2 text-sm">
              <div><b>{call.rushers}</b> rushers · <b>{call.box}</b> in the box · <b>{call.deep}</b> deep · {call.coverage}</div>
              <div className="text-xs text-slate-400 mt-1">More rushers means more sacks but bigger plays allowed. More in the box stops the run. More deep stops the long pass.</div>
            </div>
            {problem && <p className="text-sm text-bad">{problem}</p>}
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" onClick={save} disabled={!!problem}>Save call</button>
              <button className="btn" onClick={() => { setD(blank()); setResult(null); }}>New</button>
            </div>
          </div>
        </div>
      </Section>

      <Section title="Sandbox: test it before game day">
        <div className="flex flex-wrap items-end gap-3">
          <div className="text-xs text-slate-400 pb-2">{lg.teams[oppId - 1].school}'s offense runs 400 plays from its playbook against this call.</div>
          <button className="btn btn-primary" onClick={test} disabled={!!problem}>Run 400 snaps</button>
        </div>
        {result && (
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-center mt-3">
            {[['Yards allowed per play', result.avg.toFixed(1)], ['Their success (4+ yds)', pct(result.success)], ['Big plays allowed', pct(result.big)], ['Their completion', pct(result.comp)], ['Sacks', pct(result.sacks)], ['Takeaways', pct(result.turnovers)]].map(([l, v]) => (
              <div key={l} className="rounded bg-panel2 px-2 py-2"><div className="text-[11px] text-slate-400">{l}</div><div className="font-display text-xl">{v}</div></div>
            ))}
          </div>
        )}
      </Section>

      <Section title={`Your defensive calls (${mine.length} / 12)`}>
        {mine.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {mine.map(x => {
              const c = toDefCall(x);
              return (
                <div key={x.id} className="rounded-lg border border-line bg-panel2 px-3 py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0"><div className="font-semibold truncate">{x.name}</div><div className="text-[11px] text-slate-400">{x.front} · {c.rushers} rush · {c.deep} deep · {c.coverage}</div></div>
                  <button className="btn text-xs" onClick={() => { setD(structuredClone(x)); setResult(null); }}>Edit</button>
                  <button className="btn text-xs" onClick={() => touch(l => { l.customDefense = (l.customDefense ?? []).filter(y => y.id !== x.id); registerCustomDefense(l); })}>Delete</button>
                </div>
              );
            })}
          </div>
        ) : <p className="text-sm text-slate-400">No designs yet. Saved calls show up on game day with your other defensive calls.</p>}
      </Section>
    </div>
  );
}
