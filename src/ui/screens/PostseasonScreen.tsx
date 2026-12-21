import { useState } from 'react';
import { BOWLS } from '../../data/balance';
import { playoffField, roundName } from '../../engine/postseason';
import { records, recText } from '../../engine/season';
import type { Bracket, Game, League } from '../../engine/types';
import { Logo, Section } from '../components/common';
import { useGame, useLeague } from '../store';

function TeamSlot({ lg, id, seed, score, won }: { lg: League; id: number; seed?: number; score?: number; won?: boolean }) {
  const { showTeam } = useGame();
  if (!id) return <div className="h-8 px-2 flex items-center text-xs text-slate-600 italic">{seed ? 'Bye' : 'To be decided'}</div>;
  const t = lg.teams[id - 1];
  return (
    <button onClick={() => showTeam(id)} className={`h-8 w-full px-2 flex items-center gap-2 text-left text-sm hover:bg-panel2 ${id === lg.userTeamId ? 'text-accent font-semibold' : ''} ${won === false ? 'opacity-50' : ''}`}>
      {seed && <span className="text-[10px] text-slate-400 w-4 text-right">{seed}</span>}
      <Logo team={t} size={18} />
      <span className="truncate flex-1">{t.short}</span>
      {score !== undefined && <span className={`font-semibold ${won ? 'text-good' : ''}`}>{score}</span>}
    </button>
  );
}

function BracketView({ lg, b }: { lg: League; b: Bracket }) {
  const seedOf = (id: number) => (id ? b.seeds.indexOf(id) + 1 : undefined);
  const gameFor = (r: number, a: number, c: number) => lg.games.find(g => g.kind === 'playoff' && g.divisionId === b.divisionId && g.round === r && ((g.home === a && g.away === c) || (g.home === c && g.away === a)));
  const rounds = b.rounds.slice(0, -1);
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-3 min-w-max">
        {rounds.map((teams, r) => (
          <div key={r} className="w-52 flex flex-col">
            <div className="text-xs uppercase tracking-wider text-slate-400 mb-2">{roundName(b, r)}</div>
            <div className="flex-1 flex flex-col justify-around gap-2">
              {Array.from({ length: teams.length / 2 }, (_, i) => {
                const a = teams[2 * i], c = teams[2 * i + 1];
                const g = a && c ? gameFor(r, a, c) : undefined;
                const pts = (id: number) => (g?.played ? (g.home === id ? g.home_box!.pts : g.away_box!.pts) : undefined);
                const w = g?.played ? (g.home_box!.pts > g.away_box!.pts ? g.home : g.away) : undefined;
                if (r === 0 && (!a || !c)) return <div key={i} className="rounded border border-dashed border-line"><TeamSlot lg={lg} id={a || c} seed={seedOf(a || c)} /><div className="h-8 px-2 flex items-center text-xs text-slate-500">First-round bye</div></div>;
                return (
                  <div key={i} className="rounded border border-line bg-panel">
                    <TeamSlot lg={lg} id={a} seed={seedOf(a)} score={pts(a)} won={w ? w === a : undefined} />
                    <div className="border-t border-line" />
                    <TeamSlot lg={lg} id={c} seed={seedOf(c)} score={pts(c)} won={w ? w === c : undefined} />
                    {g?.name && g.name.includes('·') && <div className="text-[10px] text-slate-500 px-2 pb-1">{g.name.split(' · ')[0]}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <div className="w-44 flex flex-col">
          <div className="text-xs uppercase tracking-wider text-slate-400 mb-2">Champion</div>
          <div className="flex-1 flex items-center">
            {b.champion ? <div className="rounded border border-accent bg-accent/10 w-full"><TeamSlot lg={lg} id={b.champion} seed={seedOf(b.champion)} /><div className="text-xs text-accent px-2 pb-1">🏆 National champions</div></div>
              : <div className="text-sm text-slate-500">Still to play</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

function BowlRow({ lg, g }: { lg: League; g: Game }) {
  const { showBox } = useGame();
  const recs = records(lg);
  const site = BOWLS.find(b => b.name === g.name)?.site;
  const w = g.played ? (g.home_box!.pts > g.away_box!.pts ? g.home : g.away) : 0;
  const mine = g.home === lg.userTeamId || g.away === lg.userTeamId;
  return (
    <tr className={`${g.played ? 'cursor-pointer' : ''} ${mine ? 'bg-accent/10' : ''}`} onClick={() => g.played && showBox(g.id)}>
      <td className="font-semibold">{g.name}<div className="text-[11px] text-slate-500 font-normal">{site}</div></td>
      {[g.home, g.away].map(id => (
        <td key={id} className={w && w !== id ? 'opacity-50' : ''}>
          <span className="flex items-center gap-2"><Logo team={lg.teams[id - 1]} size={18} /><span className={id === lg.userTeamId ? 'text-accent font-semibold' : ''}>{lg.teams[id - 1].school}</span><span className="text-xs text-slate-500">{recText(recs.get(id)!)}</span></span>
        </td>
      ))}
      <td className="text-right font-semibold">{g.played ? `${g.home_box!.pts}-${g.away_box!.pts}` : '-'}</td>
    </tr>
  );
}

export function PostseasonScreen() {
  const lg = useLeague();
  const [div, setDiv] = useState(lg.teams[lg.userTeamId - 1].divisionId);
  const b = lg.post?.brackets.find(x => x.divisionId === div);
  const bowls = lg.games.filter(g => g.kind === 'bowl').sort((a, c) => (a.round ?? 0) - (c.round ?? 0));
  // before the postseason: the field if the season ended today
  const poll = lg.polls[lg.polls.length - 1]?.[div - 1] ?? [];
  const projected = !b ? playoffField(lg, div, poll, lg.settings.playoffSize) : [];
  const last = lg.history[lg.history.length - 1];
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap gap-2 items-center">
        {lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>)}
        <span className="text-xs text-slate-400 ml-2">{lg.settings.playoffSize}-team playoff in every division (change it in Settings).{lg.settings.playoffSize >= 12 ? ` The ${Math.round(lg.settings.playoffSize * 5 / 12)} best conference champions get automatic spots.` : ''}</span>
      </div>

      <Section title={b ? `${lg.divisions[div - 1].name} playoff` : `${lg.divisions[div - 1].name} playoff: if the season ended today`}>
        {b ? <BracketView lg={lg} b={b} /> : (
          <>
            <p className="text-xs text-slate-400 mb-2">The bracket is set after championship week, from the final committee ranking. Top seeds get first-round byes, and the higher seed hosts the first round.</p>
            {projected.length ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-1">
                {projected.map((id, i) => <div key={id} className="rounded border border-line bg-panel2"><TeamSlot lg={lg} id={id} seed={i + 1} /></div>)}
              </div>
            ) : <p className="text-sm text-slate-400">No games played yet.</p>}
            {last && <p className="text-xs text-slate-500 mt-3">Last season's champion: {lg.teams[(last.divisionNo1.find(x => x.divisionId === div)?.teamId ?? 1) - 1].school}</p>}
          </>
        )}
      </Section>

      {div === 1 && (
        <Section title={`Bowl games (${bowls.length || 'about 40'})`}>
          {bowls.length ? (
            <div className="overflow-x-auto">
              <table className="grid">
                <thead><tr><th>Bowl</th><th>Team</th><th>Opponent</th><th className="text-right">Score</th></tr></thead>
                <tbody>{bowls.map(g => <BowlRow key={g.id} lg={lg} g={g} />)}</tbody>
              </table>
            </div>
          ) : <p className="text-sm text-slate-400">Division I teams with 6 or more wins that miss the playoff go bowling. Matchups are set after championship week. Bowl wins add prestige.</p>}
        </Section>
      )}
    </div>
  );
}
