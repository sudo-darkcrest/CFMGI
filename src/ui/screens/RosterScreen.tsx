import { useMemo, useState } from 'react';
import { POSITIONS } from '../../data/balance';
import { heightText, potentialGrade, rating } from '../../engine/player';
import { rosterOf } from '../../engine/team';
import type { League, Player, Team } from '../../engine/types';
import { useGame, useLeague } from '../store';
import { Ovr, Section, SortTable, Stars, type Col, InjuryTag } from '../components/common';

const GROUPS: Record<string, string[]> = {
  All: [], Offense: ['QB', 'RB', 'FB', 'WR', 'TE', 'LT', 'LG', 'C', 'RG', 'RT'],
  Defense: ['DE', 'DT', 'OLB', 'MLB', 'CB', 'FS', 'SS'], Special: ['K', 'P'],
};
const POS_ORDER = Object.fromEntries(POSITIONS.map((p, i) => [p, i]));

export function RosterTable({ league, team }: { league: League; team: Team }) {
  const { showPlayer } = useGame();
  const [filter, setFilter] = useState('All');
  const mine = team.id === league.userTeamId;
  const players = useMemo(() => {
    const all = rosterOf(league, team);
    if (filter === 'All') return all;
    const g = GROUPS[filter];
    return all.filter(p => (g ? g.includes(p.pos) : p.pos === filter));
  }, [league, team, filter]);

  const cols: Col<Player>[] = [
    { key: 'num', label: '#', align: 'right', value: p => p.num },
    { key: 'name', label: 'Name', value: p => `${p.last} ${p.first}`, render: p => <span className="font-semibold">{p.first} {p.last}<InjuryTag p={p} /></span> },
    { key: 'pos', label: 'Pos', value: p => POS_ORDER[p.pos] ?? 99, render: p => p.pos },
    { key: 'ovr', label: 'OVR', align: 'right', tip: 'Overall rating for this position', value: p => p.ovr, render: p => <Ovr v={p.ovr} /> },
    { key: 'pot', label: 'Pot', tip: mine ? 'Potential: how high this player can grow (A+ best)' : 'Unknown until scouting arrives', value: p => (mine ? p.potential : 0), render: p => (mine ? potentialGrade(p.potential) : '?') },
    { key: 'year', label: 'Yr', value: p => ['FR', 'SO', 'JR', 'SR'].indexOf(p.year), render: p => `${p.year}${p.redshirt ? ' (RS)' : ''}` },
    { key: 'arch', label: 'Archetype', value: p => p.archetype },
    { key: 'spd', label: 'SPD', align: 'right', tip: 'Speed', value: p => rating(p, 'spd') },
    { key: 'str', label: 'STR', align: 'right', tip: 'Strength', value: p => rating(p, 'str') },
    { key: 'awr', label: 'AWR', align: 'right', tip: 'Awareness', value: p => rating(p, 'awr') },
    { key: 'ht', label: 'Ht', value: p => p.heightIn, render: p => heightText(p.heightIn) },
    { key: 'wt', label: 'Wt', align: 'right', value: p => p.weightLb },
    { key: 'stars', label: 'Recruit', value: p => p.stars, render: p => <Stars value={p.stars} /> },
    { key: 'home', label: 'Hometown', value: p => `${p.hometown}, ${p.state}` },
  ];

  return (
    <>
      {/* phones: one dropdown instead of four rows of buttons */}
      <label className="md:hidden flex items-center gap-2 mb-3 text-sm text-slate-400">Show
        <select className="input flex-1" value={filter} onChange={e => setFilter(e.target.value)}>
          {[...Object.keys(GROUPS), ...POSITIONS].map(f => <option key={f} value={f}>{f === 'All' ? 'All players' : f}</option>)}
        </select>
      </label>
      <div className="max-md:hidden! flex flex-wrap gap-1.5 mb-3">
        {[...Object.keys(GROUPS), ...POSITIONS].map(f => (
          <button key={f} className={`px-2.5 py-1 rounded text-xs font-semibold ${filter === f ? 'bg-accent text-slate-900' : 'bg-panel2 text-slate-300 hover:bg-line'}`} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      <SortTable rows={players} cols={cols} rowKey={p => p.id} initial={{ key: 'ovr', desc: true }} onRow={p => showPlayer(p.id)} />
    </>
  );
}

export function RosterScreen() {
  const lg = useLeague();
  const team = lg.teams[lg.userTeamId - 1];
  return (
    <Section title={`${team.school} roster`} className="max-w-7xl" right={<span className="text-sm text-slate-400">{team.roster.length} players · click a player for details</span>}>
      <RosterTable league={lg} team={team} />
    </Section>
  );
}
