import { useMemo, useState } from 'react';
import { MOTIVES, POSITIONS, RATING_NAMES, RECRUIT, REGIONS } from '../../data/balance';
import { keyRatings } from '../../engine/develop';
import {
  actionBlocked, classRank, classScores, doAction, fitOf, fogOvr, fogRange, gradeLetter, regionOf, schoolGrades, seenDev, seenPotential, seenStars,
  type RecruitAction,
} from '../../engine/recruiting';
import { rating } from '../../engine/player';
import type { League, Prospect } from '../../engine/types';
import { Logo, Section, Stars, Tip } from '../components/common';
import { useGame, useLeague } from '../store';
import { nilOn, nilPrice, nilRecruit, nilRecruitBlocked } from '../../engine/portal';
import { fmtMoney } from '../../engine/team';

const ACTIONS: { a: RecruitAction; short: string }[] = [
  { a: 'call', short: 'Call' }, { a: 'coach', short: 'Coach' }, { a: 'hc', short: 'HC visit' },
  { a: 'offer', short: 'Offer' }, { a: 'visit', short: 'Campus' }, { a: 'scout', short: 'Scout' },
];

function costText(a: RecruitAction) {
  if (a === 'scout') return `${RECRUIT.scoutHours} scouting hours: narrows his rating ranges`;
  const x = RECRUIT.actions[a];
  return `${x.label}: ${x.cost} points${a === 'visit' ? '. He visits your next home game; a win impresses him most.' : a === 'offer' ? '. He can only commit to schools that offered.' : ''}`;
}

function status(lg: League, pr: Prospect) {
  const me = lg.userTeamId;
  if (pr.committed) {
    const t = lg.teams[pr.committed - 1];
    return <span className={pr.committed === me ? 'text-good font-semibold' : 'text-slate-400'}>{pr.signed ? 'Signed' : 'Committed'}: {pr.committed === me ? 'you' : t.short}</span>;
  }
  return <span className="text-slate-400">Open{pr.offers.includes(me) ? ' · offered' : ''}{pr.visit ? ' · visit set' : ''}</span>;
}

function InterestBar({ lg, pr }: { lg: League; pr: Prospect }) {
  const me = lg.userTeamId;
  const mine = pr.interest[me] ?? 0;
  const top = Object.entries(pr.interest).filter(([id]) => +id !== me).sort((a, b) => b[1] - a[1])[0];
  return (
    <div className="min-w-[150px]">
      <div className="flex items-center gap-2 text-xs">
        <div className="flex-1 h-2 rounded bg-slate-700 overflow-hidden"><div className="h-full bg-accent" style={{ width: `${mine}%` }} /></div>
        <span className="tabular-nums w-6 text-right">{Math.round(mine)}</span>
      </div>
      {top && (
        <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
          <div className="flex-1 h-1.5 rounded bg-slate-800 overflow-hidden"><div className="h-full bg-slate-400" style={{ width: `${top[1]}%` }} /></div>
          <span className="w-6 text-right">{lg.teams[+top[0] - 1].abbr}</span>
        </div>
      )}
    </div>
  );
}

function ProspectDetail({ lg, pr, close }: { lg: League; pr: Prospect; close: () => void }) {
  const me = lg.teams[lg.userTeamId - 1];
  const grades = schoolGrades(lg, me, pr);
  const fit = fitOf(lg, me, pr);
  const suitors = Object.entries(pr.interest).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const keys = keyRatings(pr.p).slice(0, 8);
  const [lo, hi] = fogOvr(pr);
  return (
    <div className="panel p-4 space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex-1">
          <div className="font-display text-2xl">{pr.p.first} {pr.p.last}</div>
          <div className="text-sm text-slate-400">{pr.p.pos} · {pr.p.archetype} · {pr.p.hometown}, {pr.p.state} ({regionOf(pr.p.state)}) · No. {pr.rank} overall, No. {pr.posRank} {pr.p.pos}</div>
        </div>
        <button className="btn" onClick={close}>✕</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        <div className="bg-panel2 rounded p-2"><div className="text-xs text-slate-400">Stars</div><Stars value={seenStars(pr)} /></div>
        <div className="bg-panel2 rounded p-2"><div className="text-xs text-slate-400"><Tip tip="Your scouts' estimate. It narrows as you scout him.">OVR</Tip></div>{lo === hi ? lo : `${lo}-${hi}`}</div>
        <div className="bg-panel2 rounded p-2"><div className="text-xs text-slate-400"><Tip tip="Revealed after 20 scouting hours">Potential</Tip></div>{seenPotential(pr)}</div>
        <div className="bg-panel2 rounded p-2"><div className="text-xs text-slate-400"><Tip tip="Revealed after 10 scouting hours">Development</Tip></div>{seenDev(pr)}</div>
        <div className="bg-panel2 rounded p-2"><div className="text-xs text-slate-400">Scouted</div>{pr.scout} / 30 hours</div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div>
          <div className="font-display text-sm uppercase text-slate-300 mb-1">Key ratings (scouted)</div>
          {keys.map(k => { const [a, b] = fogRange(pr, rating(pr.p, k)); return <div key={k} className="flex justify-between text-sm"><span className="text-slate-400">{RATING_NAMES[k]}</span><span className="tabular-nums">{a === b ? a : `${a}-${b}`}</span></div>; })}
        </div>
        <div>
          <div className="font-display text-sm uppercase text-slate-300 mb-1">What he wants · how you grade</div>
          {MOTIVES.map((m, i) => (
            <div key={m} className="flex items-center gap-2 text-sm">
              <span className="flex-1 text-slate-400">{m}</span>
              <span className="w-16 h-1.5 bg-slate-700 rounded overflow-hidden"><span className="block h-full bg-sky-400" style={{ width: `${Math.min(100, pr.motives[i] * 250)}%` }} /></span>
              <span className={`w-5 text-right font-semibold ${grades[i] >= 0.7 ? 'text-good' : grades[i] < 0.3 ? 'text-bad' : ''}`}>{gradeLetter(grades[i])}</span>
            </div>
          ))}
          <div className="text-xs text-slate-400 mt-1">Your fit: <b className="text-slate-200">{fit.toFixed(2)}×</b> (every action's effect is multiplied by this)</div>
        </div>
        <div>
          <div className="font-display text-sm uppercase text-slate-300 mb-1">Schools after him</div>
          {suitors.map(([id, v]) => {
            const t = lg.teams[+id - 1];
            return (
              <div key={id} className="flex items-center gap-2 text-sm py-0.5">
                <Logo team={t} size={18} /><span className={`flex-1 truncate ${+id === lg.userTeamId ? 'text-accent' : ''}`}>{t.school}</span>
                {pr.offers.includes(+id) && <span className="text-[10px] uppercase text-good">offer</span>}
                <span className="tabular-nums w-8 text-right">{Math.round(v)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function ActionButtons({ lg, pr }: { lg: League; pr: Prospect }) {
  const { touch, notify } = useGame();
  return (
    <div className="flex gap-1 min-w-max">
      {ACTIONS.map(({ a, short }) => {
        const why = actionBlocked(lg, pr, a);
        return (
          <button key={a} disabled={!!why} title={why || costText(a)}
            className="px-1.5 py-0.5 rounded text-[11px] border border-line bg-panel2 hover:border-accent disabled:opacity-35 disabled:hover:border-line"
            onClick={() => touch(l => { const msg = doAction(l, pr.p.id, a); if (a === 'visit') notify(msg); })}>
            {short}
          </button>
        );
      })}
      {nilOn(lg) && (() => {
        const why = nilRecruitBlocked(lg, pr);
        return (
          <button disabled={!!why} title={why || `NIL deal: ${fmtMoney(nilPrice(lg, pr.p.stars))} from your NIL budget. A big interest boost.`}
            className="px-1.5 py-0.5 rounded text-[11px] border border-line bg-panel2 hover:border-accent disabled:opacity-35 disabled:hover:border-line"
            onClick={() => touch(l => notify(nilRecruit(l, pr.p.id)))}>
            {pr.nil ? 'NIL ✓' : 'NIL'}
          </button>
        );
      })()}
    </div>
  );
}

function ProspectTable({ lg, list, onPick, board }: { lg: League; list: Prospect[]; onPick: (pr: Prospect) => void; board?: boolean }) {
  const { touch } = useGame();
  const r = lg.recruiting;
  return (
    <div className="overflow-x-auto">
      <table className="grid">
        <thead>
          <tr>
            <th>Rank</th><th>Name</th><th>Pos</th><th>Stars</th><th>Home</th><th><Tip tip="Your scouts' OVR estimate (narrows with scouting)">OVR</Tip></th><th>Pot</th>
            <th><Tip tip="Gold: his interest in you. Gray: the school he likes most.">Interest</Tip></th><th>Status</th><th>Actions</th><th></th>
          </tr>
        </thead>
        <tbody>
          {list.map(pr => {
            const [lo, hi] = fogOvr(pr);
            const on = r.board.includes(pr.p.id);
            return (
              <tr key={pr.p.id}>
                <td className="text-slate-400">{pr.rank}</td>
                <td><button className="font-semibold hover:underline" onClick={() => onPick(pr)}>{pr.p.first} {pr.p.last}</button></td>
                <td>{pr.p.pos}</td>
                <td><Stars value={seenStars(pr)} /></td>
                <td className="text-slate-400">{pr.p.state}</td>
                <td className="tabular-nums">{lo === hi ? lo : `${lo}-${hi}`}</td>
                <td>{seenPotential(pr)}</td>
                <td><InterestBar lg={lg} pr={pr} /></td>
                <td className="text-xs">{status(lg, pr)}</td>
                <td><ActionButtons lg={lg} pr={pr} /></td>
                <td>
                  {board || on
                    ? <button className="text-xs text-slate-400 hover:text-bad" title="Remove from your board" onClick={() => touch(l => { l.recruiting.board = l.recruiting.board.filter(id => id !== pr.p.id); })}>✕</button>
                    : <button className="text-xs text-accent" disabled={r.board.length >= RECRUIT.boardSize} title="Add to your board" onClick={() => touch(l => { l.recruiting.board.push(pr.p.id); })}>+ Board</button>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function RecruitingScreen() {
  const lg = useLeague();
  const { touch } = useGame();
  const r = lg.recruiting;
  const [tab, setTab] = useState<'board' | 'find' | 'class' | 'news'>('board');
  const [pick, setPick] = useState<number | null>(null);
  const [pos, setPos] = useState('All');
  const [stars, setStars] = useState(0);
  const [region, setRegion] = useState('All');
  const scores = useMemo(() => classScores(lg), [lg, lg.recruiting, r.log.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const rank = classRank(lg, lg.userTeamId, scores);
  const mine = Object.values(r.prospects).filter(pr => pr.committed === lg.userTeamId).sort((a, b) => a.rank - b.rank);
  const all = Object.values(r.prospects);
  const picked = pick ? r.prospects[pick] : null;

  if (!all.length) {
    return (
      <Section title="Recruiting">
        <p className="text-sm text-slate-300">The class has signed. A new high school class comes out when the next season starts.</p>
      </Section>
    );
  }
  const found = all
    .filter(pr => !pr.signed && (pos === 'All' || pr.p.pos === pos) && seenStars(pr) >= stars && (region === 'All' || regionOf(pr.p.state) === region))
    .sort((a, b) => a.rank - b.rank).slice(0, 150);
  const board = r.board.map(id => r.prospects[id]).filter(Boolean);
  return (
    <div className="space-y-4 max-w-7xl">
      <div className="panel p-4 flex flex-wrap items-center gap-x-8 gap-y-3">
        <div><div className="text-xs text-slate-400">Class of</div><div className="font-display text-2xl">{r.classOf}</div></div>
        <div><div className="text-xs text-slate-400"><Tip tip="Spend them on calls, visits and offers. They refill every week; unspent points are lost.">Recruiting points</Tip></div><div className="font-display text-2xl">{r.points} <span className="text-base text-slate-400">/ {r.budget}</span></div></div>
        <div><div className="text-xs text-slate-400"><Tip tip="Each scouting pass uses 5 hours and narrows a prospect's rating ranges.">Scouting hours</Tip></div><div className="font-display text-2xl">{r.hours} <span className="text-base text-slate-400">/ {r.hoursBudget}</span></div></div>
        {nilOn(lg) && <div><div className="text-xs text-slate-400"><Tip tip="NIL money for recruits, transfers and keeping your own stars. It refills each season. If a player picks another school, his NIL money comes back to you. Going over costs you money from the bank and team chemistry.">NIL left</Tip></div><div className={`font-display text-2xl ${lg.nil.spent > lg.nil.budget ? 'text-bad' : ''}`}>{fmtMoney(Math.max(0, lg.nil.budget - lg.nil.spent))} <span className="text-base text-slate-400">/ {fmtMoney(lg.nil.budget)}</span></div></div>}
        <div><div className="text-xs text-slate-400">Your class</div><div className="font-display text-2xl">{mine.length} commits{rank ? <span className="text-base text-slate-400"> · No. {rank}</span> : ''}</div></div>
        <label className="flex items-center gap-2 text-sm ml-auto cursor-pointer">
          <input type="checkbox" checked={r.auto} onChange={e => touch(l => { l.recruiting.auto = e.target.checked; })} />
          <Tip tip="Your staff fills the board, makes offers and spends any points you leave unspent each week.">Staff auto-recruits</Tip>
        </label>
      </div>

      {picked && <ProspectDetail lg={lg} pr={picked} close={() => setPick(null)} />}

      <div className="flex gap-1">
        {([['board', `Board (${board.length}/${RECRUIT.boardSize})`], ['find', 'Find prospects'], ['class', `My class (${mine.length})`], ['news', 'News']] as const).map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-3 py-1.5 rounded-t text-sm border-b-2 ${tab === k ? 'border-accent text-white' : 'border-transparent text-slate-400'}`}>{label}</button>
        ))}
      </div>

      {tab === 'board' && (
        <Section title="Recruiting board">
          {board.length ? <ProspectTable lg={lg} list={board} onPick={pr => setPick(pr.p.id)} board />
            : <p className="text-sm text-slate-400">Your board is empty. Add prospects from Find prospects, or leave Staff auto-recruits on and your staff will fill it when you play the week.</p>}
        </Section>
      )}
      {tab === 'find' && (
        <Section title="Find prospects" right={<span className="text-xs text-slate-400">Showing the top {found.length}</span>}>
          <div className="flex flex-wrap gap-2 mb-3">
            <select className="input w-auto!" value={pos} onChange={e => setPos(e.target.value)}><option>All</option>{POSITIONS.map(p => <option key={p}>{p}</option>)}</select>
            <select className="input w-auto!" value={stars} onChange={e => setStars(+e.target.value)}>{[0, 2, 3, 4, 5].map(s => <option key={s} value={s}>{s ? `${s}+ stars` : 'Any stars'}</option>)}</select>
            <select className="input w-auto!" value={region} onChange={e => setRegion(e.target.value)}><option>All</option>{Object.keys(REGIONS).map(x => <option key={x}>{x}</option>)}</select>
          </div>
          <ProspectTable lg={lg} list={found} onPick={pr => setPick(pr.p.id)} />
        </Section>
      )}
      {tab === 'class' && (
        <Section title="Your commitments">
          {mine.length ? <ProspectTable lg={lg} list={mine} onPick={pr => setPick(pr.p.id)} /> : <p className="text-sm text-slate-400">No commitments yet. Recruits start committing around week {RECRUIT.commitFromWeek}.</p>}
        </Section>
      )}
      {tab === 'news' && (
        <Section title="Recruiting news">
          {r.log.length ? <ul className="text-sm space-y-1">{[...r.log].reverse().map((x, i) => <li key={i}><span className="text-slate-500 mr-2">{x.week > 14 ? 'Offseason' : `Week ${x.week}`}</span>{x.text}</li>)}</ul>
            : <p className="text-sm text-slate-400">Nothing yet.</p>}
        </Section>
      )}
    </div>
  );
}
