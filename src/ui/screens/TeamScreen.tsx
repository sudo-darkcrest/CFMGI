import { RivalryCard } from '../components/RivalryCard';
import { fmtMoney, teamRatings } from '../../engine/team';
import type { Facilities } from '../../engine/types';
import { useGame, useLeague } from '../store';
import { Bar, facilityUrl, Logo, Ovr, PrestigeStars, Section, Stat } from '../components/common';
import { RosterTable } from './RosterScreen';
import { ScheduleTable } from './ScheduleScreen';
import { rankOf, records, recText } from '../../engine/season';

const FACILITY_NAMES: Record<keyof Facilities, string> = {
  stadium: 'Stadium', practice: 'Practice facility', weightRoom: 'Weight room', training: 'Training room', film: 'Film room',
  locker: 'Locker room', academic: 'Academic center', nutrition: 'Nutrition center', recruitingLounge: 'Recruiting lounge', dorms: 'Dorms',
};

export function TeamScreen() {
  const lg = useLeague();
  const { teamView, showTeam, showHistory } = useGame();
  const team = lg.teams[(teamView ?? lg.userTeamId) - 1];
  const conf = lg.conferences[team.conferenceId - 1];
  const div = lg.divisions[team.divisionId - 1];
  const coach = lg.coaches.find(c => c.teamId === team.id && c.role === 'HC');
  const r = teamRatings(lg, team);

  return (
    <div className="space-y-5 max-w-7xl">
      <div className="panel p-5 flex flex-wrap items-center gap-5" style={{ background: `linear-gradient(110deg, ${team.colors[0]}66 0%, var(--color-panel) 55%)` }}>
        <Logo team={team} size={80} />
        <div className="flex-1 min-w-0">
          <div className="font-display text-2xl md:text-3xl">{team.school} {team.mascot}</div>
          <div className="text-slate-300">{conf.name} · {div.name} · {team.city}, {team.state}</div>
          <div className="mt-1"><PrestigeStars prestige={team.prestige} /> <span className="text-xs text-slate-400 ml-1">prestige {team.prestige}</span>
            <button className="btn ml-3 text-xs! py-1!" onClick={() => showHistory(team.id)}>📜 History &amp; records</button></div>
        </div>
        <div className="w-full md:w-auto md:text-right text-sm">
          <div className="text-slate-400">Head coach</div>
          <div className="font-semibold">{coach ? `${coach.first} ${coach.last}${coach.isUser ? ' (you)' : ''}` : 'Vacant'}</div>
          {coach && <div className="text-slate-400">Age {coach.age} · Level {coach.level}</div>}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Stat label="Team OVR" value={<Ovr v={r.ovr} />} />
        <Stat label="Offense" value={<Ovr v={r.off} />} />
        <Stat label="Defense" value={<Ovr v={r.def} />} />
        <Stat label="Kicking" value={<Ovr v={r.st} />} />
        <Stat label="Budget" value={fmtMoney(team.budget)} tip="Yearly athletic budget for this program" />
        <Stat label="Stadium" value={team.stadiumCapacity.toLocaleString()} tip="Seats" />
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <Section title="Facilities">
          {(Object.keys(FACILITY_NAMES) as (keyof Facilities)[]).map(k => (
            <div key={k} className="mb-2 flex items-center gap-2">
              <img src={facilityUrl(k, team.facilities[k])} alt="" width={40} height={40} style={{ width: 40, height: 40 }} />
              <div className="flex-1">
                <div className="flex justify-between text-sm"><span className="text-slate-400">{FACILITY_NAMES[k]}</span><span>Level {team.facilities[k]}</span></div>
                <Bar v={team.facilities[k]} max={10} />
              </div>
            </div>
          ))}
        </Section>
        <Section title="Identity" className="md:col-span-2">
          <dl className="text-sm grid grid-cols-2 md:grid-cols-4 gap-y-2">
            <dt className="text-slate-400">Offense</dt><dd>{team.offScheme}</dd>
            <dt className="text-slate-400">Defense</dt><dd>{team.defScheme}</dd>
            <dt className="text-slate-400">Fan base</dt><dd>{team.fanBase} / 100</dd>
            <dt className="text-slate-400">Colors</dt>
            <dd className="flex gap-1">{team.colors.map(c => <span key={c} className="inline-block w-5 h-5 rounded border border-line" style={{ background: c }} />)}</dd>
            <dt className="text-slate-400">Rivals</dt>
            <dd className="col-span-3 flex flex-wrap gap-3">
              {team.rivals.map(id => lg.teams[id - 1]).map(t => (
                <button key={t.id} className="flex items-center gap-1.5 hover:text-accent" onClick={() => showTeam(t.id)}><Logo team={t} size={20} />{t.school}</button>
              ))}
            </dd>
          </dl>
        </Section>
      </div>

      {team.rivals.length > 0 && <Section title={team.rivals.length > 1 ? 'Rivalries' : 'Rivalry'}><div className="grid md:grid-cols-2 gap-3">{team.rivals.map(id => <RivalryCard key={id} lg={lg} team={team.id} rival={id} />)}</div></Section>}

      <Section title={`${lg.season} schedule · ${recText(records(lg).get(team.id)!)}${rankOf(lg, team.id) ? ` · No. ${rankOf(lg, team.id)}` : ''}`}>
        <ScheduleTable teamId={team.id} />
      </Section>

      <Section title="Roster">
        <RosterTable league={lg} team={team} />
      </Section>
    </div>
  );
}
