import { useMemo, useState } from 'react';
import { STAT_KEYS, STAT_NAMES, type StatKey } from '../../data/balance';
import { SI } from '../../engine/sim';
import { useGame, useLeague } from '../store';
import { Logo, Section, SortTable } from '../components/common';
import type { Player } from '../../engine/types';

const LEADER_CATS: StatKey[] = ['pyd', 'ptd', 'ryd', 'rtd', 'recyd', 'rec', 'rectd', 'tkl', 'dsk', 'dint', 'tfl', 'fgm'];

export function StatsScreen() {
  const lg = useLeague();
  const { showPlayer } = useGame();
  const [div, setDiv] = useState(lg.teams[lg.userTeamId - 1].divisionId);
  const [mine, setMine] = useState(false);

  const rows = useMemo(() => Object.entries(lg.seasonStats)
    .map(([id, s]) => ({ p: lg.players[+id] as Player | undefined, s }))
    .filter((r): r is { p: Player; s: number[] } => !!r.p && lg.teams[r.p.teamId - 1].divisionId === div && (!mine || r.p.teamId === lg.userTeamId)),
  [lg, div, mine, lg.week]); // eslint-disable-line react-hooks/exhaustive-deps

  const v = (r: { s: number[] }, k: StatKey) => r.s[SI[k]];
  if (lg.week === 1 && lg.phase === 'preseason') {
    return <Section title="Stats" className="max-w-3xl"><p className="text-sm text-slate-400">No games have been played yet. Stats appear after week 1.</p></Section>;
  }
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex flex-wrap gap-2">
        {lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id && !mine ? 'btn-primary' : ''}`} onClick={() => { setDiv(d.id); setMine(false); }}>{d.name}</button>)}
        <button className={`btn ${mine ? 'btn-primary' : ''}`} onClick={() => { setDiv(lg.teams[lg.userTeamId - 1].divisionId); setMine(true); }}>My team</button>
      </div>
      {!mine && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {LEADER_CATS.map(k => {
            const top = [...rows].sort((a, b) => v(b, k) - v(a, k)).slice(0, 5).filter(r => v(r, k) > 0);
            return (
              <Section key={k} title={STAT_NAMES[k]}>
                <ol className="space-y-1">
                  {top.map((r, i) => (
                    <li key={r.p.id}>
                      <button className="w-full flex items-center gap-2 text-sm hover:bg-panel2 rounded px-1 py-0.5" onClick={() => showPlayer(r.p.id)}>
                        <span className="w-4 text-slate-500">{i + 1}</span>
                        <Logo team={lg.teams[r.p.teamId - 1]} size={18} />
                        <span className={`flex-1 text-left truncate ${r.p.teamId === lg.userTeamId ? 'text-accent' : ''}`}>{r.p.first} {r.p.last} <span className="text-slate-500">{r.p.pos}</span></span>
                        <span className="font-semibold tabular-nums">{v(r, k)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </Section>
            );
          })}
        </div>
      )}
      {mine && (
        <Section title={`${lg.teams[lg.userTeamId - 1].school} season stats`}>
          <SortTable rows={rows} rowKey={r => r.p.id} initial={{ key: 'pyd', desc: true }} onRow={r => showPlayer(r.p.id)} cols={[
            { key: 'name', label: 'Player', value: r => r.p.last, render: r => <span className="font-semibold">{r.p.first} {r.p.last} <span className="text-slate-500 font-normal">{r.p.pos}</span></span> },
            ...STAT_KEYS.filter(k => k !== 'fglng').map(k => ({ key: k, label: k.toUpperCase(), tip: STAT_NAMES[k], align: 'right' as const, value: (r: { s: number[] }) => v(r, k) })),
          ]} />
        </Section>
      )}
    </div>
  );
}
