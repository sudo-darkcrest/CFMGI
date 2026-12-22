import { useState } from 'react';
import { ProLogo } from './ProLeagueScreen';
import { ALL_TEAM_SLOTS, AWARD_NAMES, PRO_TEAMS } from '../../data/balance';
import { poyRace } from '../../engine/awards';
import { records } from '../../engine/season';
import type { AwardEntry, League } from '../../engine/types';
import { Logo, Section, trophyUrl } from '../components/common';
import { useGame, useLeague } from '../store';

function Who({ lg, e }: { lg: League; e: { pid: number; name: string; pos: string; teamId: number } }) {
  const { showPlayer, showTeam } = useGame();
  const t = lg.teams[e.teamId - 1];
  const alive = e.pid > 0 && lg.players[e.pid];
  return (
    <span className="flex items-center gap-2 min-w-0">
      <Logo team={t} size={18} />
      <button className={`truncate font-semibold hover:underline ${e.teamId === lg.userTeamId ? 'text-accent' : ''}`} onClick={() => (alive ? showPlayer(e.pid) : showTeam(e.teamId))}>{e.name}</button>
      <span className="text-xs text-slate-400">{e.pos} · {t.short}</span>
    </span>
  );
}

function AllTeam({ lg, list }: { lg: League; list: AwardEntry[] }) {
  return (
    <div className="grid md:grid-cols-2 gap-x-6">
      {ALL_TEAM_SLOTS.map(([group, positions]) => {
        const rows = list.filter(e => positions.includes(e.pos));
        if (!rows.length) return null;
        return (
          <div key={group} className="mb-2">
            <div className="text-[11px] uppercase tracking-wider text-slate-500">{group}</div>
            {rows.map(e => <div key={e.pid} className="py-0.5"><Who lg={lg} e={e} /></div>)}
          </div>
        );
      })}
    </div>
  );
}

export function AwardsScreen() {
  const lg = useLeague();
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  const [tab, setTab] = useState<'race' | 'awards' | 'aa' | 'conf' | 'draft'>(lg.phase === 'offseason' && lg.awards.length ? 'awards' : 'race');
  const [div, setDiv] = useState(myDiv);
  const [season, setSeason] = useState(lg.awards[lg.awards.length - 1]?.season ?? lg.season);
  const [aaTier, setAaTier] = useState('aa1');
  const [draftSeason, setDraftSeason] = useState(lg.drafts[lg.drafts.length - 1]?.season ?? 0);
  const sa = lg.awards.find(a => a.season === season);
  const race = tab === 'race' ? poyRace(lg, div, records(lg), 10) : [];
  const draft = lg.drafts.find(d => d.season === draftSeason);
  const latest = lg.awards[lg.awards.length - 1];
  const myConf = lg.teams[lg.userTeamId - 1].conferenceId;
  const tabs = [['race', 'Player of the Year race'], ['awards', 'Season awards'], ['aa', 'All-Americans'], ['conf', 'All-Conference'], ['draft', 'Pro draft']] as const;
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap gap-2 items-center">
        {tabs.map(([k, l]) => <button key={k} className={`btn ${tab === k ? 'btn-primary' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
        <div className="flex-1" />
        {tab !== 'draft' && tab !== 'conf' && (
          <select className="input w-auto!" value={div} onChange={e => setDiv(+e.target.value)}>
            {lg.divisions.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        {(tab === 'awards' || tab === 'aa') && lg.awards.length > 0 && (
          <select className="input w-auto!" value={season} onChange={e => setSeason(+e.target.value)}>
            {[...lg.awards].reverse().map(a => <option key={a.season} value={a.season}>{a.season}</option>)}
          </select>
        )}
      </div>

      {tab === 'race' && (
        <Section title={`${AWARD_NAMES.poy}: watch list`}>
          <p className="text-xs text-slate-400 mb-2">Updated every week from this season's stats and team wins. The top four are finalists at the end of the season.</p>
          {race.length ? (
            <table className="grid">
              <thead><tr><th>#</th><th>Player</th><th>Season</th></tr></thead>
              <tbody>{race.map((x, i) => (
                <tr key={x.p.id}><td className="text-slate-400">{i + 1}</td><td><Who lg={lg} e={{ pid: x.p.id, name: `${x.p.first} ${x.p.last}`, pos: x.p.pos, teamId: x.p.teamId }} /></td><td className="text-sm">{x.line}</td></tr>
              ))}</tbody>
            </table>
          ) : <p className="text-sm text-slate-400">The race starts after week 1.</p>}
        </Section>
      )}

      {tab === 'awards' && (sa ? (
        <>
          <Section title={`${season} ${lg.divisions[div - 1].name} awards`}>
            <table className="grid">
              <tbody>{sa.list.filter(e => e.d === div && !e.k.startsWith('a')).map(e => (
                <tr key={e.k}><td className="text-sm text-slate-300 w-1/3"><span className="inline-flex items-center gap-2"><img src={trophyUrl(e.k === 'poy' ? 'poy' : e.k === 'coy' ? 'coy' : e.k === 'froy' ? 'freshman' : 'star')} alt="" width={30} height={30} />{AWARD_NAMES[e.k]}</span></td><td><Who lg={lg} e={e} /></td><td className="text-xs text-slate-400">{e.note}</td></tr>
              ))}</tbody>
            </table>
          </Section>
          {sa.finalists?.some(f => f.d === div) && (
            <Section title="Player of the Year finalists">
              <table className="grid"><tbody>{sa.finalists.filter(f => f.d === div).map((f, i) => (
                <tr key={f.pid}><td className="text-slate-400 w-6">{i === 0 ? '🏆' : ''}</td><td><Who lg={lg} e={f} /></td><td className="text-xs text-slate-400">{f.note}</td></tr>
              ))}</tbody></table>
            </Section>
          )}
        </>
      ) : <Section title="Season awards"><p className="text-sm text-slate-400">Awards are handed out when the season ends.</p></Section>)}

      {tab === 'aa' && (sa ? (
        <Section title={`${season} ${lg.divisions[div - 1].name} All-Americans`} right={
          <div className="flex gap-1">{['aa1', 'aa2', 'aa3'].map((k, i) => <button key={k} className={`btn text-xs ${aaTier === k ? 'btn-primary' : ''}`} onClick={() => setAaTier(k)}>{['1st', '2nd', '3rd'][i]} team</button>)}</div>
        }>
          <AllTeam lg={lg} list={sa.list.filter(e => e.k === aaTier && e.d === div)} />
        </Section>
      ) : <Section title="All-Americans"><p className="text-sm text-slate-400">Picked when the season ends.</p></Section>)}

      {tab === 'conf' && (latest ? (
        <Section title={`${latest.season} All-${lg.conferences[myConf - 1].name} first team`}>
          <p className="text-xs text-slate-400 mb-2">All-Conference teams are kept for the latest season. Every player keeps the honor on his own page.</p>
          <AllTeam lg={lg} list={latest.list.filter(e => e.k === 'ac' && e.c === myConf)} />
        </Section>
      ) : <Section title="All-Conference"><p className="text-sm text-slate-400">Picked when the season ends.</p></Section>)}

      {tab === 'draft' && (
        <Section title={draft ? `${draft.season + 1} pro draft` : 'Pro draft'} right={lg.drafts.length > 0 && (
          <select className="input w-auto!" value={draftSeason} onChange={e => setDraftSeason(+e.target.value)}>
            {[...lg.drafts].reverse().map(d => <option key={d.season} value={d.season}>{d.season + 1}</option>)}
          </select>
        )}>
          {draft ? (
            <>
              <p className="text-xs text-slate-400 mb-2">Seniors and juniors who left early, from every division. Your players are highlighted. {draft.picks.filter(p => p[4] === lg.userTeamId).length} of yours were picked. Draft picks add program prestige.</p>
              <div className="overflow-x-auto">
                <table className="grid">
                  <thead><tr><th>Pick</th><th>Player</th><th>Pos</th><th>College</th><th className="text-right">OVR</th><th>Pro team</th></tr></thead>
                  <tbody>{draft.picks.map(([round, pick, name, pos, teamId, ovr, pro]) => (
                    <tr key={`${round}-${pick}`} className={teamId === lg.userTeamId ? 'bg-accent/10' : ''}>
                      <td className="text-slate-400 whitespace-nowrap">R{round} #{pick}</td><td className="font-semibold">{name}</td><td>{pos}</td>
                      <td><span className="flex items-center gap-2"><Logo team={lg.teams[teamId - 1]} size={16} />{lg.teams[teamId - 1].school}</span></td>
                      <td className="text-right">{ovr}</td><td className="text-sm text-slate-300"><span className="flex items-center gap-1.5"><ProLogo i={pro} size={20} />{PRO_TEAMS[pro]}</span></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          ) : <p className="text-sm text-slate-400">The draft happens in the offseason, at the Departures step.</p>}
        </Section>
      )}
    </div>
  );
}
