import { useState } from 'react';
import { POSITIONS } from '../../data/balance';
import { STARTERS, depthChart } from '../../engine/team';
import type { Position } from '../../engine/types';
import { Ovr, Section, InjuryTag } from '../components/common';
import { useGame, useLeague } from '../store';

export function DepthChartScreen() {
  const lg = useLeague();
  const { touch, showPlayer, notify } = useGame();
  const team = lg.teams[lg.userTeamId - 1];
  const [pos, setPos] = useState<Position>('QB');
  const chart = depthChart(lg, team);
  const list = chart.get(pos) ?? [];
  const starters = STARTERS[pos] ?? 1;
  const manual = !!team.depth?.[pos]?.length;
  const move = (i: number, dir: -1 | 1) => touch(l => {
    const t = l.teams[l.userTeamId - 1];
    const ids = (depthChart(l, t).get(pos) ?? []).map(p => p.id);
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    t.depth = { ...(t.depth ?? {}), [pos]: ids };
  });
  const autoPos = () => touch(l => { const t = l.teams[l.userTeamId - 1]; if (t.depth) delete t.depth[pos]; });
  const autoAll = () => { touch(l => { delete l.teams[l.userTeamId - 1].depth; }); notify('Depth chart set by OVR at every position'); };
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap gap-1">
        {POSITIONS.map(p => (
          <button key={p} onClick={() => setPos(p)} className={`px-2.5 py-1 rounded text-sm border ${p === pos ? 'bg-accent text-black border-accent' : 'border-line text-slate-300'} ${team.depth?.[p]?.length ? 'underline' : ''}`}>{p}</button>
        ))}
        <button className="btn ml-auto" onClick={autoAll} title="Sort every position by OVR">Auto-fill all</button>
      </div>
      <Section title={`${pos} depth chart`} right={<span className="text-xs text-slate-400">{manual ? 'Your order' : 'Automatic (best OVR first)'}{manual && <button className="ml-3 text-accent" onClick={autoPos}>Reset to automatic</button>}</span>}>
        <p className="text-xs text-slate-400 mb-2">The top {starters} start{starters === 1 ? 's' : ''}. Use the arrows to move players. Players who play {4} games or fewer keep a redshirt year.</p>
        <table className="grid">
          <thead><tr><th>Spot</th><th>Name</th><th>Yr</th><th className="text-right">OVR</th><th className="text-right">Games</th><th>Move</th></tr></thead>
          <tbody>
            {list.map((p, i) => (
              <tr key={p.id} className={i < starters ? 'bg-accent/5' : ''}>
                <td className={i < starters ? 'text-accent font-semibold' : 'text-slate-400'}>{i < starters ? `Starter ${starters > 1 ? i + 1 : ''}` : `${i + 1}`}</td>
                <td><button className="font-semibold hover:underline" onClick={() => showPlayer(p.id)}>{p.first} {p.last}</button><InjuryTag p={p} /></td>
                <td>{p.year}{p.redshirt ? ' (RS)' : ''}</td>
                <td className="text-right"><Ovr v={p.ovr} /></td>
                <td className="text-right tabular-nums">{lg.seasonStats[p.id]?.[0] ?? 0}</td>
                <td>
                  <button className="px-2 text-slate-300 hover:text-accent disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">▲</button>
                  <button className="px-2 text-slate-300 hover:text-accent disabled:opacity-30" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Move down">▼</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
