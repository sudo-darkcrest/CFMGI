import { useState } from 'react';
import { records, recText } from '../../engine/season';
import { teamRatings } from '../../engine/team';
import { useGame, useLeague } from '../store';
import { Logo, Ovr, Section } from '../components/common';

export function RankingsScreen() {
  const lg = useLeague();
  const { showTeam } = useGame();
  const [div, setDiv] = useState(lg.teams[lg.userTeamId - 1].divisionId);
  const last = lg.polls.length - 1;
  const [week, setWeek] = useState(last);
  const w = Math.min(week, last);
  const poll = lg.polls[w]?.[div - 1] ?? [];
  const prev = w > 0 ? lg.polls[w - 1]?.[div - 1] ?? [] : [];
  const recs = records(lg);
  const label = (i: number) => (i === 0 ? 'Preseason' : lg.phase === 'offseason' && i === lg.polls.length - 1 ? 'Final' : i === 14 ? 'After championships' : i > 14 ? `After bowl week ${i - 14}` : `After week ${i}`);
  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex flex-wrap gap-2 items-center">
        {lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>)}
        <div className="flex-1" />
        <select className="input w-44!" value={w} onChange={e => setWeek(+e.target.value)}>
          {lg.polls.map((_, i) => <option key={i} value={i}>{label(i)}</option>)}
        </select>
      </div>
      <Section title={`Top 25 · ${label(w)}`} right={<span className="text-xs text-slate-400" title="Voters weigh record, margin of victory, strength of schedule and, early in the year, reputation and talent.">How the poll works</span>}>
        <table className="grid">
          <thead><tr><th className="w-10">#</th><th>Team</th><th className="text-right">Record</th><th className="text-right">Team OVR</th><th className="text-right">Move</th></tr></thead>
          <tbody>
            {poll.map((id, i) => {
              const t = lg.teams[id - 1];
              const was = prev.indexOf(id);
              const move = w === 0 ? null : was < 0 ? 'new' : was - i;
              return (
                <tr key={id} className="cursor-pointer" onClick={() => showTeam(id)}>
                  <td className="font-display text-lg">{i + 1}</td>
                  <td><span className={`flex items-center gap-2 ${id === lg.userTeamId ? 'text-accent font-semibold' : ''}`}><Logo team={t} size={24} />{t.school} <span className="text-slate-500">{t.mascot}</span></span></td>
                  <td className="text-right tabular-nums">{recText(recs.get(id)!)}</td>
                  <td className="text-right"><Ovr v={teamRatings(lg, t).ovr} /></td>
                  <td className={`text-right text-sm ${move === 'new' ? 'text-sky-300' : typeof move === 'number' && move > 0 ? 'text-good' : typeof move === 'number' && move < 0 ? 'text-bad' : 'text-slate-500'}`}>
                    {move === null ? '' : move === 'new' ? 'NEW' : move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Section>
    </div>
  );
}
