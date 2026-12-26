import { gamesOf } from '../../engine/schedule';
import { rankOf, records, recText } from '../../engine/season';
import { depthByPos, fmtMoney, rosterOf, teamRatings } from '../../engine/team';
import { GameLine, resultFor, TeamName, weekLabel } from '../components/Games';
import { useGame, useLeague } from '../store';
import { Face, Logo, Ovr, PrestigeStars, Section, Stat } from '../components/common';
import { DropWarning } from '../components/DropWarning';
import { RivalryCard } from '../components/RivalryCard';
import { trophyGame } from '../../engine/rivalry';
import { StoryCard } from '../components/StoryCard';
import { currentPlan } from '../../engine/gamePlan';
import { PLAN_LABEL } from './GamePlanScreen';
import { weatherText } from '../../engine/weather';

export function DashboardScreen() {
  const lg = useLeague();
  const { showPlayer, showTeam, go, showBox } = useGame();
  const team = lg.teams[lg.userTeamId - 1];
  const coach = lg.coaches.find(c => c.id === lg.userCoachId)!;
  const conf = lg.conferences[team.conferenceId - 1];
  const div = lg.divisions[team.divisionId - 1];
  const r = teamRatings(lg, team);
  const roster = rosterOf(lg, team);
  const stars = [...roster].sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  const depth = depthByPos(roster);
  const qb = depth.get('QB')?.[0];

  const rivals = team.rivals.map(id => lg.teams[id - 1]);
  const rec = records(lg).get(team.id)!;
  const rank = rankOf(lg, team.id);
  const myGames = gamesOf(lg, team.id);
  const next = myGames.find(g => !g.played);
  const last = [...myGames].reverse().find(g => g.played);
  const news = lg.news.filter(n => n.season === lg.season).slice(-8).reverse();

  return (
    // on phones the next game comes right after the school banner, so it is on the first screen
    <div className="flex flex-col gap-5 max-w-6xl">
      <div className="empty:hidden max-md:-order-3"><DropWarning /></div>
      <div className="empty:hidden max-md:-order-3"><StoryCard /></div>
      <div className="max-md:-order-2 panel p-5 flex flex-wrap items-center gap-5" style={{ background: `linear-gradient(110deg, ${team.colors[0]}66 0%, var(--color-panel) 55%)` }}>
        <Logo team={team} size={72} />
        <div className="flex-1 min-w-0">
          <div className="font-display text-2xl md:text-4xl leading-tight">{team.school}</div>
          <div className="text-slate-300">{team.mascot} · {conf.name} · {div.name}</div>
          <div className="mt-1"><PrestigeStars prestige={team.prestige} /></div>
        </div>
        <div className="w-full md:w-auto md:text-right flex items-center gap-3 md:flex-row-reverse">
          <Face kind="coach" id={coach.id} face={coach.face} size={64} className="border-2 border-line" />
          <div>
          <div className="text-xs text-slate-400 uppercase">Head coach</div>
          <div className="font-display text-xl">{coach.first} {coach.last}</div>
          <div className="text-sm text-slate-400">Age {coach.age} · {coach.background} · Level {coach.level}</div>
          <div className="text-xs text-slate-500 mt-0.5">{lg.settings.careerMode === 'coach' ? 'Coach mode' : 'Program mode'}</div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Record" value={recText(rec)} tip="Season record (wins-losses)" />
        <Stat label="Team OVR" value={<Ovr v={r.ovr} />} tip="Average of your best starter at each spot: 46% offense, 46% defense, 8% kickers." />
        <Stat label="Offense" value={<Ovr v={r.off} />} tip="Average OVR of your 11 offensive starters." />
        <Stat label="Defense" value={<Ovr v={r.def} />} tip="Average OVR of your 11 defensive starters." />
        <Stat label="Top 25" value={rank ? `No. ${rank}` : 'NR'} tip="Your spot in this week's poll for your division (NR = not ranked)" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button className="panel px-4 py-3 text-left hover:ring-1 hover:ring-accent" onClick={() => go('job')}>
          <div className="text-xs uppercase tracking-wider text-slate-400">{lg.settings.careerMode === 'program' ? 'Fan confidence' : 'Job security'} · expect {lg.job.expectedWins} wins</div>
          <div className="flex items-center gap-3 mt-1.5">
            <div className="flex-1 h-2.5 rounded bg-slate-700 overflow-hidden"><div className={`h-full ${lg.job.security >= 70 ? 'bg-emerald-400' : lg.job.security >= 45 ? 'bg-yellow-300' : 'bg-red-400'}`} style={{ width: `${lg.job.security}%` }} /></div>
            <span className="font-display text-xl">{lg.job.security}</span>
          </div>
        </button>
        <button className="panel px-4 py-3 text-left hover:ring-1 hover:ring-accent" onClick={() => go('job')}>
          <div className="text-xs uppercase tracking-wider text-slate-400">Season goal{lg.phase === 'preseason' ? ' (you can change it now)' : ''}</div>
          <div className="font-semibold mt-1">{lg.job.goal?.text ?? 'None'}</div>
        </button>
        <button className="panel px-4 py-3 text-left hover:ring-1 hover:ring-accent" onClick={() => go('finances')}>
          <div className="text-xs uppercase tracking-wider text-slate-400">Money in the bank{lg.build ? ' · building' : ''}</div>
          <div className={`font-display text-xl mt-0.5 ${lg.finance.cash < 0 ? 'text-bad' : ''}`}>{lg.finance.cash < 0 ? '-' : ''}{fmtMoney(Math.abs(lg.finance.cash))}{lg.build && <span className="text-xs text-slate-400 font-sans ml-2">{lg.build.weeksLeft} wks left on construction</span>}</div>
        </button>
      </div>

      <div className="max-md:-order-1 grid md:grid-cols-2 gap-5">
        <Section title={next ? `Next game · ${weekLabel(next.week)}` : 'Season'}>
          {next ? (() => {
            const opp = next.home === team.id ? next.away : next.home;
            const ot = lg.teams[opp - 1];
            const orc = records(lg).get(opp)!;
            const plan = currentPlan(lg, opp);
            return (<>
              <button className="w-full flex items-center gap-4 text-left" onClick={() => showTeam(opp)}>
                <Logo team={ot} size={56} />
                <div className="flex-1 min-w-0">
                  <div className="text-slate-400 text-sm">{next.neutral ? 'Neutral site vs' : next.home === team.id ? 'Home vs' : 'Away at'}{next.kind === 'confChamp' ? ' · Conference championship' : next.name ? ` · ${next.name}` : next.rivalry ? ` · Rivalry game for ${trophyGame(lg, next)?.name ?? 'bragging rights'}` : ''}</div>
                  <div className="font-display text-2xl truncate"><TeamName lg={lg} id={opp} /></div>
                  <div className="text-sm text-slate-400">{recText(orc)} · Team OVR {teamRatings(lg, ot).ovr} · {ot.offScheme} / {ot.defScheme}</div>
                  <div className="text-sm text-slate-300 mt-0.5" title="Rain, snow and wind mean fewer points, more fumbles, shakier kicks and more upsets">Forecast: {weatherText(lg, next)}</div>
                </div>
              </button>
              <button className="mt-3 w-full flex items-center gap-3 text-left text-sm bg-panel2 rounded-lg px-3 py-2 hover:ring-1 hover:ring-accent" onClick={() => go('gameplan')}>
                <span className="flex-1 min-w-0"><b>Game plan</b> <span className="text-slate-400">({!lg.gamePlan || lg.gamePlan.auto ? 'picked by your staff' : 'yours'})</span><br />
                  <span className="text-slate-300">Offense: {PLAN_LABEL.attack[plan.attack].toLowerCase()} · Defense: {PLAN_LABEL.focus[plan.focus].toLowerCase()}</span></span>
                <span className="text-accent whitespace-nowrap">Scouting report ▸</span>
              </button>
            </>);
          })() : <p className="text-sm text-slate-400">{lg.phase === 'offseason' ? `The ${lg.season} season is over. Press "Start ${lg.season + 1} season" when you're ready.` : lg.week >= 14 ? 'Your season is over. Other teams are still playing: see Bowls & Playoffs.' : 'Bye week.'}</p>}
          {last && (() => { const r = resultFor(last, team.id)!; const opp = last.home === team.id ? last.away : last.home; return (
            <button className="mt-4 w-full text-left text-sm bg-panel2 rounded-lg px-3 py-2 hover:ring-1 hover:ring-accent" onClick={() => showBox(last.id)}>
              Last game: <span className={r.win ? 'text-good font-semibold' : 'text-bad font-semibold'}>{r.text}</span> {last.home === team.id ? 'vs' : '@'} {lg.teams[opp - 1].school} · box score
            </button>
          ); })()}
        </Section>
        <Section title="News">
          {news.length === 0 ? <p className="text-sm text-slate-500">Nothing yet.</p> : (
            <ul className="text-sm space-y-1.5">{news.map((n, i) => <li key={i} className={n.teamIds.includes(team.id) ? 'text-slate-100' : 'text-slate-400'}><span className="text-slate-500 mr-2">{n.week ? `Wk ${n.week}` : 'Pre'}</span>{n.text}</li>)}</ul>
          )}
        </Section>
      </div>

      <div className="grid md:grid-cols-3 gap-5">
        <Section title="Top players" className="md:col-span-2" right={<button className="btn" onClick={() => go('roster')}>Full roster</button>}>
          <div className="grid sm:grid-cols-2 gap-2">
            {stars.map(p => (
              <button key={p.id} onClick={() => showPlayer(p.id)} className="flex items-center gap-3 bg-panel2 rounded-lg px-3 py-2 text-left hover:ring-1 hover:ring-accent">
                <Face kind="player" id={p.id} newFrom={lg.newFacesFrom} size={36} />
                <div className="w-8 text-center font-display text-lg text-slate-400">{p.pos}</div>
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
              <RivalryCard key={t.id} lg={lg} team={team.id} rival={t.id} />
            ))}
          </Section>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-5">
        <Section title="Schedule" right={<button className="btn" onClick={() => go('schedule')}>Full schedule</button>}>
          <table className="grid"><tbody>{myGames.slice(Math.max(0, myGames.indexOf(next ?? myGames[myGames.length - 1]) - 2)).slice(0, 5).map(g => <GameLine key={g.id} lg={lg} g={g} teamId={team.id} />)}</tbody></table>
        </Section>
        <Section title="Program history">
          {lg.history.length === 0 ? <p className="text-sm text-slate-500">Your first season is under way. Finished seasons show up here.</p> : (
            <table className="grid">
              <thead><tr><th>Season</th><th>School</th><th className="text-right">Record</th><th className="text-right">Conf</th><th className="text-right">Final rank</th></tr></thead>
              <tbody>{[...lg.history].reverse().slice(0, 10).map(h => (
                <tr key={h.season}>
                  <td>{h.season}</td><td>{lg.teams[h.user.teamId - 1].school}{h.user.confChamp && <span title="Conference champions" className="ml-1">🏆</span>}</td>
                  <td className="text-right">{h.user.record}</td><td className="text-right">{h.user.confRecord}</td><td className="text-right">{h.user.finalRank ? `No. ${h.user.finalRank}` : '-'}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </Section>
      </div>
    </div>
  );
}
