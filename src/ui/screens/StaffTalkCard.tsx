import { useState } from 'react';
import { STAFF_ROLES, STAFF_TALKS } from '../../data/balance';
import { askingSalary } from '../../engine/staff';
import { acceptStaffTalk, counterStaffTalk, endStaffTalk, fmtPay, staffRoom } from '../../engine/staffTalks';
import type { Staff, StaffTalk } from '../../engine/types';
import { Face } from '../components/common';
import { useGame, useLeague } from '../store';

const SHARES = [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.8, 0.75];
const yrs = (y: number) => `${y} year${y === 1 ? '' : 's'}`;

/** Contract talks with one assistant: meet his ask, offer something else, or let him go. */
export function StaffTalkCard({ t, s }: { t: StaffTalk; s: Staff }) {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const [share, setShare] = useState(0.94);
  const [years, setYears] = useState(t.years);
  const offer = lg.staffOffers.find(o => o.staffId === s.id);
  const going = askingSalary(s, lg.teams[lg.userTeamId - 1].divisionId);
  const pay = (f: number) => Math.round(t.salary * f / 1000) * 1000;
  const roomAsk = staffRoom(lg, s, t.salary), roomOffer = staffRoom(lg, s, pay(share));
  const why = t.kind === 'expiring' ? 'His contract ran out.' : t.kind === 'extension' ? 'Early talks: he has a year left.' : `${offer ? lg.teams[offer.teamId - 1].school : 'Another school'} wants him.`;
  const box = 'rounded border bg-slate-800/50 p-2';
  return (
    <div className="rounded border border-line p-3 space-y-3">
      <div className="flex items-center gap-3">
        <Face kind="coach" id={`s${s.id}`} size={40} />
        <div>
          <div className="font-semibold">{s.first} {s.last}</div>
          <div className="text-xs text-slate-400">{STAFF_ROLES[s.role].name}, level {s.level}, age {s.age}. {why}</div>
        </div>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className={`${box} border-accent/60`}><div className="text-xs text-slate-400">He asks for</div><div className="font-display text-lg text-accent">{fmtPay(t.salary)} <span className="text-sm text-slate-300">x {yrs(t.years)}</span></div></div>
        <div className={`${box} border-slate-700`}><div className="text-xs text-slate-400">He makes now</div><div className="font-display text-lg">{fmtPay(s.salary)}</div></div>
        <div className={`${box} border-slate-700`} title="What a coach with his job, level and ratings usually earns in your division."><div className="text-xs text-slate-400">Going rate</div><div className="font-display text-lg">{fmtPay(going)}</div></div>
        <div className={`${box} border-slate-700`}><div className="text-xs text-slate-400">His patience</div><div className="font-display text-lg">{t.patience > 0 ? `${t.patience} more offer${t.patience > 1 ? 's' : ''}` : 'Final ask'}</div></div>
      </div>
      <ul className="text-sm text-slate-400 space-y-0.5">{t.log.slice(-3).map((l, i) => <li key={i}>• {l}</li>)}</ul>
      <div className="flex flex-wrap items-end gap-3">
        <button className="btn btn-primary" disabled={!roomAsk} title={roomAsk ? '' : 'Not enough room in your staff salary pool'} onClick={() => touch(l => notify(acceptStaffTalk(l, s.id)))}>
          {t.kind === 'poach' && t.patience === STAFF_TALKS.patience ? 'Match it' : 'Pay what he asks'}
        </button>
        {t.patience > 0 && <>
          <label className="text-sm">Offer
            <select className="input block mt-1" value={share} onChange={e => setShare(+e.target.value)}>
              {SHARES.map(f => <option key={f} value={f}>{fmtPay(pay(f))}{f < 1 ? ` (${Math.round((1 - f) * 100)}% less)` : ''}</option>)}
            </select>
          </label>
          <label className="text-sm">For
            <select className="input block mt-1" value={years} onChange={e => setYears(+e.target.value)}>
              {Array.from({ length: STAFF_TALKS.maxYears - STAFF_TALKS.minYears + 1 }, (_, k) => k + STAFF_TALKS.minYears).map(y => <option key={y} value={y}>{yrs(y)}</option>)}
            </select>
          </label>
          <button className="btn" disabled={!roomOffer} title={roomOffer ? '' : 'Not enough room in your staff salary pool'} onClick={() => touch(l => notify(counterStaffTalk(l, s.id, pay(share), years)))}>Make this offer</button>
        </>}
        <button className="btn" onClick={() => touch(l => notify(endStaffTalk(l, s.id)))}>{t.kind === 'extension' ? 'Not now' : 'Let him go'}</button>
      </div>
      {!roomAsk && <p className="text-xs text-bad">His ask doesn't fit your staff salary pool. Offer less, or make room by letting someone else go.</p>}
    </div>
  );
}
