import { depthByPos, fmtMoney, rosterOf, teamRatings } from '../../engine/team';
import { useGame, useLeague } from '../store';
import { Logo, Ovr, PrestigeStars, Section, Stat } from '../components/common';

export function DashboardScreen() {
  const lg = useLeague();
  const { showPlayer, showTeam, go } = useGame();
  const team = lg.teams[lg.userTeamId - 1];
  const coach = lg.coaches.find(c => c.id === lg.userCoachId)!;
  const conf = lg.conferences[team.conferenceId - 1];
  const div = lg.divisions[team.divisionId - 1];
  const r = teamRatings(lg, team);
  const roster = rosterOf(lg, team);
  const stars = [...roster].sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  const depth = depthByPos(roster);
  const qb = depth.get('QB')?.[0];

  // conference rank by team OVR
  const confTeams = conf.teamIds.map(id => lg.teams[id - 1]).map(t => ({ t, ovr: teamRatings(lg, t).ovr })).sort((a, b) => b.ovr - a.ovr);
  const confRank = confTeams.findIndex(x => x.t.id === team.id) + 1;
  const rivals = team.rivals.map(id => lg.teams[id - 1]);

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="panel p-5 flex flex-wrap items-center gap-5" style={{ background: `linear-gradient(110deg, ${team.colors[0]}66 0%, var(--color-panel) 55%)` }}>
        <Logo team={team} size={72} />
        <div className="flex-1 min-w-0">
          <div className="font-display text-2xl md:text-4xl leading-tight">{team.school}</div>
          <div className="text-slate-300">{team.mascot} · {conf.name} · {div.name}</div>
          <div className="mt-1"><PrestigeStars prestige={team.prestige} /></div>
        </div>
        <div className="w-full md:w-auto md:text-right">
          <div className="text-xs text-slate-400 uppercase">Head coach</div>
          <div className="font-display text-xl">{coach.first} {coach.last}</div>
          <div className="text-sm text-slate-400">Age {coach.age} · {coach.background} · Level {coach.level}</div>
          <div className="text-xs text-slate-500 mt-0.5">{lg.settings.careerMode === 'coach' ? 'Coach mode' : 'Program mode'}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Record" value="0-0" tip="Season record. Games start in milestone 2." />
        <Stat label="Team OVR" value={<Ovr v={r.ovr} />} tip="Average of your best starter at each spot: 46% offense, 46% defense, 8% kickers." />
        <Stat label="Offense" value={<Ovr v={r.off} />} tip="Average OVR of your 11 offensive starters." />
        <Stat label="Defense" value={<Ovr v={r.def} />} tip="Average OVR of your 11 defensive starters." />
        <Stat label="Conf. rank" value={`${confRank} / ${confTeams.length}`} tip="Where your Team OVR ranks in your conference before the season." />
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <Section title="Top players" className="md:col-span-2" right={<button className="btn" onClick={() => go('roster')}>Full roster</button>}>
          <div className="grid sm:grid-cols-2 gap-2">
            {stars.map(p => (
              <button key={p.id} onClick={() => showPlayer(p.id)} className="flex items-center gap-3 bg-panel2 rounded-lg px-3 py-2 text-left hover:ring-1 hover:ring-accent">
                <div className="w-10 text-center font-display text-lg text-slate-400">{p.pos}</div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold truncate">{p.first} {p.last}</div>
                  <div className="text-xs text-slate-400">{p.year} · {p.archetype}</div>
                </div>
                <Ovr v={p.ovr} />
              </button>
            ))}
          </div>
        </Section>

        <div className="space-y-5">
          <Section title="Program">
            <dl className="text-sm grid grid-cols-2 gap-y-1.5">
              <dt className="text-slate-400">Offense</dt><dd>{team.offScheme}</dd>
              <dt className="text-slate-400">Defense</dt><dd>{team.defScheme}</dd>
              <dt className="text-slate-400">Starting QB</dt><dd>{qb ? `${qb.first[0]}. ${qb.last} (${qb.ovr})` : '-'}</dd>
              <dt className="text-slate-400">Budget</dt><dd>{fmtMoney(team.budget)}</dd>
              <dt className="text-slate-400">Stadium</dt><dd>{team.stadiumCapacity.toLocaleString()} seats</dd>
              <dt className="text-slate-400">Fan base</dt><dd>{team.fanBase} / 100</dd>
              <dt className="text-slate-400">Roster</dt><dd>{roster.length} players</dd>
            </dl>
          </Section>
          <Section title="Rivals">
            {rivals.length === 0 ? <div className="text-sm text-slate-500">None yet</div> : rivals.map(t => (
              <button key={t.id} className="flex items-center gap-2 text-sm hover:text-accent" onClick={() => showTeam(t.id)}>
                <Logo team={t} size={24} /> {t.school} {t.mascot}
              </button>
            ))}
          </Section>
        </div>
      </div>

      <Section title="This week">
        <ul className="text-sm text-slate-300 list-disc pl-5 space-y-1">
          <li>Look over your roster and get to know your stars.</li>
          <li>Scout the rest of the league from the League screen.</li>
          <li>Upload your own logo in Settings if you like.</li>
        </ul>
        <p className="text-xs text-slate-500 mt-3">The schedule, games and Advance Week arrive in milestone 2.</p>
      </Section>
    </div>
  );
}
