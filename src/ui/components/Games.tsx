import { trophyGame } from '../../engine/rivalry';
import { STAT_KEYS } from '../../data/balance';
import { rankOf, records, recText } from '../../engine/season';
import { SI } from '../../engine/sim';
import type { Game, League, Player, PlayLog, TeamBox } from '../../engine/types';
import { useGame } from '../store';
import { Logo, rivalryUrl } from './common';
import { FieldReplay } from './Field';
import { useState } from 'react';

export const weekLabel = (w: number) => (w === 14 ? 'Conf. champ' : w >= 15 ? `Bowl wk ${w - 14}` : `Week ${w}`);

/** "No. 7 Ashford State" style label */
export function TeamName({ lg, id, short, rank = true }: { lg: League; id: number; short?: boolean; rank?: boolean }) {
  const t = lg.teams[id - 1];
  const r = rank ? rankOf(lg, id) : null;
  return (
    <span className={id === lg.userTeamId ? 'text-accent font-semibold' : ''}>
      {r && <span className="text-xs text-slate-400 mr-1">{r}</span>}
      {short ? t.short : t.school}
    </span>
  );
}

export function resultFor(g: Game, teamId: number) {
  if (!g.played || !g.home_box || !g.away_box) return null;
  const home = g.home === teamId;
  const us = home ? g.home_box.pts : g.away_box.pts, them = home ? g.away_box.pts : g.home_box.pts;
  return { win: us > them, text: `${us > them ? 'W' : 'L'} ${us}-${them}${g.ot ? ` ${g.ot > 1 ? g.ot : ''}OT` : ''}` };
}

/** A clickable row for a game seen from one team's side. */
export function GameLine({ lg, g, teamId }: { lg: League; g: Game; teamId: number }) {
  const { showBox, showTeam } = useGame();
  const home = g.home === teamId;
  const opp = home ? g.away : g.home;
  const res = resultFor(g, teamId);
  return (
    <tr className={g.played ? 'cursor-pointer' : ''} onClick={() => g.played && showBox(g.id)}>
      <td className="text-slate-400">{weekLabel(g.week)}</td>
      <td className="text-slate-400 w-8">{g.neutral ? 'vs' : home ? 'vs' : '@'}</td>
      <td>
        <button className="flex items-center gap-2 hover:underline" onClick={e => { e.stopPropagation(); showTeam(opp); }}>
          <Logo team={lg.teams[opp - 1]} size={20} /><TeamName lg={lg} id={opp} />
        </button>
      </td>
      <td className="text-xs text-slate-500">{g.kind === 'confChamp' ? 'Championship' : g.name ? g.name : g.rivalry ? trophyGame(lg, g)?.name ?? 'Rivalry' : g.conf ? 'Conference' : ''}</td>
      <td className={`text-right font-semibold ${res ? (res.win ? 'text-good' : 'text-bad') : 'text-slate-500'}`}>{res ? res.text : '-'}</td>
    </tr>
  );
}

/* ---------------- box score ---------------- */

const TEAM_ROWS: [string, (b: TeamBox) => string | number][] = [
  ['Total yards', b => b.yds], ['Passing', b => b.pyd], ['Rushing', b => b.ryd], ['First downs', b => b.fd],
  ['Third downs', b => `${b.third[0]}-${b.third[1]}`], ['Turnovers', b => b.to], ['Penalties', b => `${b.pen}-${b.penYds}`],
  ['Plays', b => b.plays], ['Possession', b => `${Math.floor(b.top / 60)}:${String(b.top % 60).padStart(2, '0')}`],
];

const S = (line: number[], k: (typeof STAT_KEYS)[number]) => line[SI[k]];

export function BoxScoreModal() {
  const { league: lg, boxView, showBox, showPlayer } = useGame();
  if (!lg || boxView == null) return null;
  const g = lg.games.find(x => x.id === boxView);
  if (!g || !g.home_box || !g.away_box) return null;
  const H = lg.teams[g.home - 1], A = lg.teams[g.away - 1];
  const quarters = g.home_box.q.length;
  const lines = (g.lines ?? []).map(l => ({ ...l, p: lg.players[l.id] as Player | undefined }));
  const name = (l: (typeof lines)[number]) => l.p ? `${l.p.first[0]}. ${l.p.last}` : 'Former player';

  const section = (title: string, filter: (s: number[]) => boolean, sort: (s: number[]) => number, cols: [string, (s: number[]) => string | number][]) => (
    <div className="mb-4">
      <div className="font-display uppercase text-sm text-slate-300 mb-1">{title}</div>
      <div className="grid md:grid-cols-2 gap-3">
        {[A, H].map(t => (
          <table key={t.id} className="grid">
            <thead><tr><th>{t.short}</th>{cols.map(([h]) => <th key={h} className="text-right">{h}</th>)}</tr></thead>
            <tbody>
              {lines.filter(l => l.teamId === t.id && filter(l.stats)).sort((a, b) => sort(b.stats) - sort(a.stats)).slice(0, 6).map(l => (
                <tr key={l.id} className="cursor-pointer" onClick={() => l.p && showPlayer(l.id)}>
                  <td>{name(l)}</td>{cols.map(([h, f]) => <td key={h} className="text-right tabular-nums">{f(l.stats)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex p-2 md:p-6 overflow-y-auto" onClick={() => showBox(null)}>
      <div className="panel w-full max-w-4xl m-auto" onClick={e => e.stopPropagation()} role="dialog" aria-label="Box score">
        <div className="flex items-center justify-between p-4 border-b border-line">
          <div className="text-sm text-slate-400">{lg.season} · {weekLabel(g.week)}{g.neutral ? ' · Neutral site' : ` · at ${H.school}`}</div>
          <button className="btn" onClick={() => showBox(null)} aria-label="Close">✕</button>
        </div>
        <div className="p-4">
          <table className="grid mb-5">
            <thead><tr><th>Team</th>{g.home_box.q.map((_, i) => <th key={i} className="text-right">{i < 4 ? `Q${i + 1}` : 'OT'}</th>)}<th className="text-right">Final</th></tr></thead>
            <tbody>
              {([[A, g.away_box], [H, g.home_box]] as const).map(([t, b]) => (
                <tr key={t.id}>
                  <td><span className="flex items-center gap-2"><Logo team={t} size={24} /><TeamName lg={lg} id={t.id} /></span></td>
                  {Array.from({ length: quarters }, (_, i) => <td key={i} className="text-right tabular-nums">{b.q[i] ?? 0}</td>)}
                  <td className="text-right font-display text-xl">{b.pts}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="font-display uppercase text-sm text-slate-300 mb-1">Team stats</div>
          <table className="grid mb-5">
            <thead><tr><th></th><th className="text-right">{A.short}</th><th className="text-right">{H.short}</th></tr></thead>
            <tbody>{TEAM_ROWS.map(([label, f]) => <tr key={label}><td className="text-slate-400">{label}</td><td className="text-right tabular-nums">{f(g.away_box!)}</td><td className="text-right tabular-nums">{f(g.home_box!)}</td></tr>)}</tbody>
          </table>

          {lines.length > 0 ? (
            <>
              {section('Passing', s => S(s, 'att') > 0, s => S(s, 'pyd'), [['C/A', s => `${S(s, 'cmp')}/${S(s, 'att')}`], ['Yds', s => S(s, 'pyd')], ['TD', s => S(s, 'ptd')], ['INT', s => S(s, 'int')]])}
              {section('Rushing', s => S(s, 'ratt') > 0, s => S(s, 'ryd'), [['Car', s => S(s, 'ratt')], ['Yds', s => S(s, 'ryd')], ['Avg', s => (S(s, 'ryd') / S(s, 'ratt')).toFixed(1)], ['TD', s => S(s, 'rtd')]])}
              {section('Receiving', s => S(s, 'rec') > 0, s => S(s, 'recyd'), [['Rec', s => S(s, 'rec')], ['Yds', s => S(s, 'recyd')], ['TD', s => S(s, 'rectd')]])}
              {section('Defense', s => S(s, 'tkl') + S(s, 'dsk') + S(s, 'dint') > 0, s => S(s, 'tkl') + 4 * S(s, 'dsk') + 6 * S(s, 'dint'), [['Tkl', s => S(s, 'tkl')], ['TFL', s => S(s, 'tfl')], ['Sck', s => S(s, 'dsk')], ['INT', s => S(s, 'dint')]])}
              {section('Kicking', s => S(s, 'fga') + S(s, 'xpa') > 0, s => S(s, 'fgm'), [['FG', s => `${S(s, 'fgm')}/${S(s, 'fga')}`], ['Long', s => S(s, 'fglng') || '-'], ['XP', s => `${S(s, 'xpm')}/${S(s, 'xpa')}`]])}
            </>
          ) : <p className="text-sm text-slate-500">Player stats are kept for your own games. This game's players still get credit in the season stats.</p>}
          {g.log && g.log.length > 0 && <KeyPlays lg={lg} log={g.log} />}
        </div>
      </div>
    </div>
  );
}

function KeyPlays({ lg, log }: { lg: League; log: PlayLog[] }) {
  const big = log.filter(p => p.big);
  const [sel, setSel] = useState<PlayLog | null>(big[0] ?? null);
  const [all, setAll] = useState(false);
  const list = all ? log : big;
  return (
    <div className="mt-2">
      <div className="flex items-center mb-2">
        <div className="font-display uppercase text-sm text-slate-300">{all ? 'Every play' : 'Key plays'}</div>
        <button className="ml-auto text-xs text-accent" onClick={() => setAll(!all)}>{all ? 'Show key plays only' : `Show all ${log.length} plays`}</button>
      </div>
      <FieldReplay lg={lg} play={sel} height={200} />
      {sel?.why && <div className="text-xs text-slate-400 mt-1">Why: {sel.why}</div>}
      <div className="max-h-64 overflow-y-auto mt-2 border border-line rounded">
        {list.map((p, i) => (
          <button key={i} onClick={() => setSel(p)} className={`w-full text-left text-sm px-3 py-1.5 border-b border-line/50 hover:bg-panel2 ${sel === p ? 'bg-panel2' : ''}`}>
            <span className="text-xs text-slate-400 mr-2">{p.q <= 4 ? `Q${p.q}` : 'OT'} {lg.teams[p.off - 1].abbr}</span>{p.text}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- after Advance Week ---------------- */

export function WeekReportModal() {
  const { league: lg, report, closeReport, showBox } = useGame();
  if (!lg || !report) return null;
  const g = report.userGame;
  const res = g ? resultFor(g, lg.userTeamId) : null;
  const trophy = g ? trophyGame(lg, g) : undefined;
  const opp = g ? (g.home === lg.userTeamId ? g.away : g.home) : null;
  const rec = records(lg).get(lg.userTeamId)!;
  const rank = rankOf(lg, lg.userTeamId);
  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-3" onClick={closeReport}>
      <div className="panel w-full max-w-lg p-5 max-h-[92vh] overflow-y-auto" onClick={e => e.stopPropagation()} role="dialog" aria-label="Week results">
        <div className="text-sm text-slate-400 mb-1">{report.week ? `${lg.season} · ${weekLabel(report.week)}` : report.title ?? 'New season'}</div>
        {report.title && !report.week && <div className="font-display text-3xl mb-2">{report.title}</div>}
        {g && res && opp ? (
          <div className={`rounded-lg p-4 mb-4 ${res.win ? 'bg-good/15 border border-good/40' : 'bg-bad/15 border border-bad/40'}`}>
            <div className="font-display text-3xl">{res.win ? 'Victory' : 'Defeat'} <span className="text-xl text-slate-300">{res.text.slice(2)}</span></div>
            <div className="text-slate-300 mt-1 flex items-center gap-2">{g.home === lg.userTeamId ? 'vs' : '@'} <Logo team={lg.teams[opp - 1]} size={20} /> <TeamName lg={lg} id={opp} /></div>
            {trophy && <div className="mt-3 flex items-center gap-3"><img src={rivalryUrl(trophy.art)} alt="" width={72} height={72} className={res.win ? '' : 'grayscale opacity-60'} /><div><div className="font-display text-xl">{trophy.name}</div><div className="text-sm text-slate-300">{res.win ? 'It comes home with you.' : `${lg.teams[opp - 1].school} keeps it until next year.`}</div></div></div>}
            <button className="btn mt-3" onClick={() => { closeReport(); showBox(g.id); }}>Box score</button>
          </div>
        ) : report.week > 0 && !report.sections && <div className="rounded-lg p-4 mb-4 bg-panel2">{report.week <= 13 ? 'Bye week. Your team rested.' : 'Your season is over. Watch the championships.'}</div>}
        {!report.sections && <div className="text-sm mb-3">Record <b>{recText(rec)}</b> ({rec.cw}-{rec.cl} conference){rank ? <> · Ranked <b>No. {rank}</b></> : ' · Unranked'}</div>}
        {report.headlines.length > 0 && (
          <ul className="text-sm space-y-1.5 mb-4 max-h-60 overflow-y-auto">
            {report.headlines.filter(h => !trophy || !h.includes(trophy.name)).map((h, i) => <li key={i} className="text-slate-300">• {h}</li>)}
          </ul>
        )}
        {report.sections?.map(sec => (
          <div key={sec.title} className="mb-3">
            <div className="font-display uppercase text-sm text-slate-300 mb-1">{sec.title}</div>
            {sec.lines.length ? <ul className="text-sm space-y-0.5 max-h-48 overflow-y-auto">{sec.lines.map((l, i) => <li key={i} className="text-slate-300">• {l}</li>)}</ul> : <div className="text-sm text-slate-500">None</div>}
          </div>
        ))}
        {/* stays in view on long reports (phones) */}
        <div className="sticky -bottom-5 -mx-5 -mb-5 px-5 pb-5 pt-3 bg-panel">
          <button className="btn btn-primary w-full justify-center" onClick={closeReport}>Continue</button>
        </div>
      </div>
    </div>
  );
}
