import { useState } from 'react';
import { confStandings, rankOf, records } from '../../engine/season';
import { useGame, useLeague } from '../store';
import { Logo, Section } from '../components/common';

export function StandingsScreen() {
  const lg = useLeague();
  const { showTeam } = useGame();
  const [div, setDiv] = useState(lg.teams[lg.userTeamId - 1].divisionId);
  const recs = records(lg);
  const myConf = lg.teams[lg.userTeamId - 1].conferenceId;
  const confs = lg.divisions[div - 1].conferenceIds.slice().sort((a, b) => (a === myConf ? -1 : b === myConf ? 1 : a - b));
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="flex gap-2">{lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>)}</div>
      <div className="grid xl:grid-cols-2 gap-4">
        {confs.map(cid => (
          <Section key={cid} title={lg.conferences[cid - 1].name}>
            <div className="overflow-x-auto">
              <table className="grid">
                <thead><tr><th>Team</th><th className="text-right" title="Conference record">Conf</th><th className="text-right">Overall</th><th className="text-right" title="Points for">PF</th><th className="text-right" title="Points against">PA</th><th className="text-right">Streak</th></tr></thead>
                <tbody>
                  {confStandings(lg, cid, recs).map(({ team: t, rec: r }) => {
                    const rk = rankOf(lg, t.id);
                    return (
                      <tr key={t.id} className="cursor-pointer" onClick={() => showTeam(t.id)}>
                        <td><span className={`flex items-center gap-2 ${t.id === lg.userTeamId ? 'text-accent font-semibold' : ''}`}><Logo team={t} size={20} />{rk && <span className="text-xs text-slate-400">{rk}</span>}{t.school}</span></td>
                        <td className="text-right tabular-nums">{r.cw}-{r.cl}</td>
                        <td className="text-right tabular-nums">{r.w}-{r.l}</td>
                        <td className="text-right tabular-nums">{r.pf}</td>
                        <td className="text-right tabular-nums">{r.pa}</td>
                        <td className={`text-right ${r.streak > 0 ? 'text-good' : r.streak < 0 ? 'text-bad' : 'text-slate-500'}`}>{r.streak > 0 ? `W${r.streak}` : r.streak < 0 ? `L${-r.streak}` : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>
        ))}
      </div>
    </div>
  );
}
