import { useEffect, useState } from 'react';
import { ABILITIES, RATING_GROUPS, RATING_NAMES, STAT_NAMES, type StatKey } from '../../data/balance';

export const TIER_STYLE: Record<string, string> = {
  Perk: 'border-slate-500 text-slate-200', Bronze: 'border-amber-700 text-amber-500 bg-amber-900/20', Silver: 'border-slate-300 text-slate-100 bg-slate-500/20',
  Gold: 'border-yellow-400 text-yellow-300 bg-yellow-500/15', Legendary: 'border-fuchsia-400 text-fuchsia-300 bg-fuchsia-500/15',
};
import { SI } from '../../engine/sim';
import type { Player, Position } from '../../engine/types';
import { heightText, potentialGrade, rating } from '../../engine/player';
import { useGame } from '../store';
import { skillCost, spendSkill, xpForNext } from '../../engine/develop';
import { Bar, Logo, Ovr, Stars, Tip, Face } from './common';

export function PlayerModal() {
  const { league, playerView, showPlayer, showTeam, touch } = useGame();
  const [cmp, setCmp] = useState<number | null>(null);
  useEffect(() => setCmp(null), [playerView]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && showPlayer(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [showPlayer]);
  if (!league || playerView == null) return null;
  const p = league.players[playerView];
  if (!p) return null;
  const team = league.teams[p.teamId - 1];
  const mine = p.teamId === league.userTeamId;

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex p-2 md:p-6 overflow-y-auto" onClick={() => showPlayer(null)}>
      <div className="panel w-full max-w-4xl m-auto" onClick={e => e.stopPropagation()} role="dialog" aria-label={`${p.first} ${p.last}`}>
        <div className="flex flex-wrap md:flex-nowrap items-center gap-3 md:gap-4 p-3 md:p-4 border-b border-line" style={{ background: `linear-gradient(90deg, ${team.colors[0]}55, transparent)` }}>
          <Face kind="player" id={p.id} newFrom={league.newFacesFrom} size={84} className="border-2 max-md:w-16! max-md:h-16!" />
          <div className="font-display text-4xl md:text-5xl w-12 md:w-16 text-center text-slate-200">{p.num}</div>
          <div className="flex-1 min-w-0 max-md:order-last max-md:basis-full">
            <div className="font-display text-2xl md:text-3xl leading-tight">{p.first} {p.last}</div>
            {p.injury && <div className="text-sm font-semibold text-red-300">{p.injury.type === 'Suspended' ? 'Suspended' : `Injured: ${p.injury.type}`}, {p.injury.weeks >= 20 ? 'out for the season' : `out ${p.injury.weeks} more week${p.injury.weeks > 1 ? 's' : ''}`}</div>}
            <div className="text-slate-300 text-sm">
              {p.pos} · {p.archetype} · {p.year}{p.redshirt ? ' (RS)' : ''} · {heightText(p.heightIn)} {p.weightLb} lb · {p.hometown}, {p.state}
            </div>
            <button className="flex items-center gap-2 mt-1 text-sm text-slate-300 hover:text-white" onClick={() => { showPlayer(null); showTeam(team.id); }}>
              <Logo team={team} size={20} /> {team.school} {team.mascot}
            </button>
          </div>
          <div className="text-center max-md:ml-auto">
            <div className="text-xs text-slate-400 uppercase"><Tip tip="Overall: a position-weighted average of the ratings that matter most at this position.">OVR</Tip></div>
            <Ovr v={p.ovr} big />
          </div>
          <button className="btn" onClick={() => showPlayer(null)} aria-label="Close">✕</button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-4 text-sm">
          <Info label="Potential" tip={mine ? 'How high this player can grow. Your staff knows your own players well.' : 'Only their own staff knows this.'}>
            {mine ? potentialGrade(p.potential) : '?'}
          </Info>
          <Info label="Development" tip="How fast ratings grow with practice and games.">{mine ? p.dev : '?'}</Info>
          <Info label="Personality" tip="Affects morale, chemistry and transfer risk.">{p.personality}</Info>
          <Info label="Level" tip={`XP level. ${mine ? `${p.xp} of ${xpForNext(p.level)} XP to the next level. ` : ''}Each level gives skill points.`}>{p.level}</Info>
          <Info label="Morale" tip="Happy players play and develop better and rarely transfer.">{p.morale}</Info>
          <Info label="Recruit stars" tip="How highly rated this player was as a recruit."><Stars value={p.stars} /></Info>
        </div>

        <div className="px-4 pb-3 flex flex-wrap items-center gap-2">
          <span className="text-xs uppercase tracking-wider text-slate-400 mr-1">Abilities</span>
          {p.abilities?.length ? p.abilities.map(a => {
            const def = ABILITIES[a.id];
            return def ? <span key={a.id} title={`${def.tier}: ${def.desc}`} className={`cursor-help rounded px-2 py-0.5 text-xs border ${TIER_STYLE[def.tier]}`}>{def.name}</span> : null;
          }) : <Tip tip="Abilities unlock when key ratings and level reach the bar (checked at level-ups and training camp). Up to 3 per player.">None yet</Tip>}
          {p.transfer && <span className="text-xs text-slate-400 ml-2">Transferred from {league.teams[p.transfer.from - 1].school} ({p.transfer.season})</span>}
        </div>
        {p.awards?.length ? (
          <div className="px-4 pb-3 text-xs text-slate-300"><span className="uppercase tracking-wider text-slate-400 mr-2">Honors</span>{p.awards.join(' · ')}</div>
        ) : null}

        {mine && (p.sp ?? 0) > 0 && (
          <div className="mx-4 mb-3 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-sm">
            <b className="text-accent">{p.sp} skill points</b> to spend. Press + next to a rating (ratings of 80+ cost 2, 90+ cost 3). Growth stops at the player's potential.
          </div>
        )}
        <div className="grid md:grid-cols-4 gap-4 p-4 pt-0">
          {RATING_GROUPS.map(g => (
            <div key={g.name} className="bg-panel2 rounded-lg p-3">
              <div className="font-display text-sm uppercase text-slate-300 mb-2">{g.name}</div>
              {g.keys.map(k => {
                const v = rating(p, k);
                return (
                  <div key={k} className="mb-1.5">
                    <div className="flex justify-between text-xs"><span className="text-slate-400">{RATING_NAMES[k]}</span>
                      <span className="tabular-nums">{v}{mine && (p.sp ?? 0) >= skillCost(v) && (
                        <button className="ml-1.5 px-1 rounded bg-accent text-black font-bold leading-none" title="Spend skill points" onClick={() => touch(l => { spendSkill(l.players[p.id], k); })}>+</button>
                      )}</span>
                    </div>
                    <Bar v={v} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {p.career.length > 0 && (
          <div className="px-4 pb-3 text-sm text-slate-300">
            <Tip tip="Overall rating at the end of each season">Growth</Tip>:{' '}
            {[...p.career.map(c => `${c.season} ${c.ovr}`), `now ${p.ovr}`].join(' → ')}
          </div>
        )}
        <Compare p={p} cmp={cmp} setCmp={setCmp} />
        <StatsBlock rows={[
          ...p.career.map(c => ({ label: `${c.season} ${c.year}`, team: league.teams[c.teamId - 1].abbr, s: c.stats })),
          ...(league.seasonStats[p.id] ? [{ label: `${league.season} ${p.year}`, team: team.abbr, s: league.seasonStats[p.id] }] : []),
        ]} pos={p.pos} />
      </div>
    </div>
  );
}

const GROUP_OF = (pos: string) => (['LT', 'LG', 'C', 'RG', 'RT'].includes(pos) ? 'OL' : ['DE', 'DT'].includes(pos) ? 'DL' : ['OLB', 'MLB'].includes(pos) ? 'LB' : ['CB', 'FS', 'SS'].includes(pos) ? 'DB' : pos);

/** Side-by-side ratings against another player at the same position group. */
function Compare({ p, cmp, setCmp }: { p: Player; cmp: number | null; setCmp: (id: number | null) => void }) {
  const league = useGame(s => s.league)!;
  const pool = [...new Set([...league.teams[league.userTeamId - 1].roster, ...league.teams[p.teamId - 1].roster])]
    .map(id => league.players[id]).filter(x => x && x.id !== p.id && GROUP_OF(x.pos) === GROUP_OF(p.pos)).sort((a, b) => b.ovr - a.ovr);
  const o = cmp != null ? league.players[cmp] : undefined;
  return (
    <div className="px-4 pb-3">
      <label className="text-sm text-slate-300 flex items-center gap-2">Compare with
        <select className="input w-auto!" value={cmp ?? ''} onChange={e => setCmp(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Pick a player...</option>
          {pool.map(x => <option key={x.id} value={x.id}>{x.first} {x.last} ({x.pos}, {x.ovr}, {league.teams[x.teamId - 1].abbr})</option>)}
        </select>
      </label>
      {o && (
        <div className="overflow-x-auto mt-2">
          <table className="grid">
            <thead><tr><th>Rating</th><th className="text-right">{p.first[0]}. {p.last}</th><th className="text-right">{o.first[0]}. {o.last}</th><th className="text-right">Diff</th></tr></thead>
            <tbody>
              {[['OVR', p.ovr, o.ovr] as const, ...RATING_GROUPS.flatMap(g => g.keys.map(k => [RATING_NAMES[k], rating(p, k), rating(o, k)] as const))].map(([name, a, b]) => (
                <tr key={name}><td>{name}</td><td className="text-right tabular-nums">{a}</td><td className="text-right tabular-nums">{b}</td>
                  <td className={`text-right tabular-nums ${a > b ? 'text-emerald-300' : a < b ? 'text-red-300' : 'text-slate-500'}`}>{a > b ? '+' : ''}{a - b}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Info({ label, tip, children }: { label: string; tip: string; children: React.ReactNode }) {
  return (
    <div className="bg-panel2 rounded-lg px-3 py-2">
      <div className="text-xs text-slate-400"><Tip tip={tip}>{label}</Tip></div>
      <div className="font-semibold mt-0.5">{children}</div>
    </div>
  );
}

const STAT_COLS: Record<string, StatKey[]> = {
  pass: ['gp', 'cmp', 'att', 'pyd', 'ptd', 'int', 'ratt', 'ryd', 'rtd'],
  rush: ['gp', 'ratt', 'ryd', 'rtd', 'fum', 'rec', 'recyd', 'rectd'],
  rec: ['gp', 'tgt', 'rec', 'recyd', 'rectd', 'ratt', 'ryd'],
  ol: ['gp'],
  def: ['gp', 'tkl', 'tfl', 'dsk', 'dint', 'pbu', 'ff'],
  k: ['gp', 'fgm', 'fga', 'fglng', 'xpm', 'xpa'],
  p: ['gp', 'pnt', 'pntyd'],
};
const colsFor = (pos: Position): StatKey[] =>
  pos === 'QB' ? STAT_COLS.pass : pos === 'RB' || pos === 'FB' ? STAT_COLS.rush : pos === 'WR' || pos === 'TE' ? STAT_COLS.rec
    : pos === 'K' ? STAT_COLS.k : pos === 'P' ? STAT_COLS.p : ['LT', 'LG', 'C', 'RG', 'RT'].includes(pos) ? STAT_COLS.ol : STAT_COLS.def;

function StatsBlock({ rows, pos }: { rows: { label: string; team: string; s: number[] }[]; pos: Position }) {
  if (rows.length === 0) return null;
  const cols = colsFor(pos);
  const total = cols.map(k => k === 'fglng' ? Math.max(...rows.map(r => r.s[SI[k]])) : rows.reduce((t, r) => t + r.s[SI[k]], 0));
  return (
    <div className="px-4 pb-4">
      <div className="font-display text-sm uppercase text-slate-300 mb-1">Stats</div>
      <div className="overflow-x-auto">
        <table className="grid">
          <thead><tr><th>Season</th><th>Team</th>{cols.map(k => <th key={k} className="text-right" title={STAT_NAMES[k]}>{k.toUpperCase()}</th>)}</tr></thead>
          <tbody>
            {rows.map(r => <tr key={r.label}><td>{r.label}</td><td>{r.team}</td>{cols.map(k => <td key={k} className="text-right tabular-nums">{r.s[SI[k]]}</td>)}</tr>)}
            {rows.length > 1 && <tr className="font-semibold"><td>Career</td><td></td>{total.map((v, i) => <td key={i} className="text-right tabular-nums">{v}</td>)}</tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
