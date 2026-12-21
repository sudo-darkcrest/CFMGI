import { useMemo, useState } from 'react';
import { teamRatings } from '../../engine/team';
import { useGame, useLeague } from '../store';
import { Logo, Ovr, PrestigeStars, Section, SortTable } from '../components/common';

export function LeagueScreen() {
  const lg = useLeague();
  const { showTeam } = useGame();
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  const [div, setDiv] = useState(myDiv);
  const [view, setView] = useState<'conf' | 'all'>('conf');
  const ratings = useMemo(() => new Map(lg.teams.map(t => [t.id, teamRatings(lg, t)])), [lg]);
  const division = lg.divisions[div - 1];

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap items-center gap-2">
        {lg.divisions.map(d => (
          <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>
            {d.name} <span className="opacity-70 text-xs">({lg.teams.filter(t => t.divisionId === d.id).length})</span>
          </button>
        ))}
        <div className="flex-1" />
        <button className={`btn ${view === 'conf' ? 'btn-primary' : ''}`} onClick={() => setView('conf')}>By conference</button>
        <button className={`btn ${view === 'all' ? 'btn-primary' : ''}`} onClick={() => setView('all')}>All teams</button>
      </div>

      {view === 'all' ? (
        <Section title={`${division.name} teams`}>
          <SortTable rowKey={t => t.id} initial={{ key: 'ovr', desc: true }} onRow={t => showTeam(t.id)}
            rows={lg.teams.filter(t => t.divisionId === div)} cols={[
              { key: 'school', label: 'School', value: t => t.school, render: t => <span className={`flex items-center gap-2 ${t.id === lg.userTeamId ? 'text-accent font-semibold' : ''}`}><Logo team={t} size={22} />{t.school}</span> },
              { key: 'conf', label: 'Conference', value: t => lg.conferences[t.conferenceId - 1].name },
              { key: 'pres', label: 'Prestige', value: t => t.prestige, render: t => <PrestigeStars prestige={t.prestige} /> },
              { key: 'ovr', label: 'OVR', align: 'right', value: t => ratings.get(t.id)!.ovr, render: t => <Ovr v={ratings.get(t.id)!.ovr} /> },
              { key: 'off', label: 'OFF', align: 'right', value: t => ratings.get(t.id)!.off },
              { key: 'def', label: 'DEF', align: 'right', value: t => ratings.get(t.id)!.def },
              { key: 'scheme', label: 'Scheme', value: t => `${t.offScheme} / ${t.defScheme}` },
            ]} />
        </Section>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
          {division.conferenceIds.map(cid => lg.conferences[cid - 1]).map(c => (
            <Section key={c.id} title={c.name}>
              <ul className="space-y-1">
                {c.teamIds.map(id => lg.teams[id - 1]).sort((a, b) => ratings.get(b.id)!.ovr - ratings.get(a.id)!.ovr).map(t => (
                  <li key={t.id}>
                    <button onClick={() => showTeam(t.id)} className={`w-full flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-panel2 ${t.id === lg.userTeamId ? 'ring-1 ring-accent' : ''}`}>
                      <Logo team={t} size={22} />
                      <span className="flex-1 text-left truncate">{t.school}</span>
                      <span className="text-xs"><PrestigeStars prestige={t.prestige} /></span>
                      <span className="w-8 text-right"><Ovr v={ratings.get(t.id)!.ovr} /></span>
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          ))}
        </div>
      )}
    </div>
  );
}
