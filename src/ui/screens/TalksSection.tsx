import { useState } from 'react';
import { TALKS } from '../../data/balance';
import { acceptTalks, counterOffer, walkAway } from '../../engine/contract';
import { fmtMoney } from '../../engine/team';
import { Section } from '../components/common';
import { useGame, useLeague } from '../store';

/** Contract talks with your school: take its offer, counter, or walk away. */
export function TalksSection() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const t = lg.job.talks;
  const [raise, setRaise] = useState(25);
  const [years, setYears] = useState(t?.years ?? 4);
  if (!t) return null;
  const now = lg.job.salary;
  const ask = Math.round(now * (1 + raise / 100) / 10_000) * 10_000;
  const school = lg.teams[lg.userTeamId - 1].school;
  return (
    <Section title={t.expiring ? 'Contract talks: your contract has run out' : 'Contract talks: an extension'}>
      <p className="text-sm text-slate-300">{school} wants to keep you. {t.expiring ? 'Sign a new deal, counter, or walk away and take another job.' : 'You can extend now, counter, or keep your current deal.'} If you do nothing, you sign the school's offer when the season starts.</p>
      <div className="grid sm:grid-cols-3 gap-3 my-3">
        <div className="rounded border border-slate-700 bg-slate-800/50 p-3"><div className="text-xs text-slate-400">Your salary now</div><div className="font-display text-xl">{fmtMoney(now)}</div></div>
        <div className="rounded border border-accent/60 bg-slate-800/50 p-3"><div className="text-xs text-slate-400">The school offers</div><div className="font-display text-xl text-accent">{fmtMoney(t.salary)} <span className="text-sm text-slate-300">x {t.years} yrs</span></div></div>
        <div className="rounded border border-slate-700 bg-slate-800/50 p-3"><div className="text-xs text-slate-400">The AD's patience</div><div className="font-display text-xl">{t.patience > 0 ? `${t.patience} more counter${t.patience > 1 ? 's' : ''}` : 'Final offer'}</div></div>
      </div>
      <ul className="text-sm text-slate-400 mb-3 space-y-0.5">{t.log.slice(-4).map((l, i) => <li key={i}>• {l}</li>)}</ul>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Ask for a raise of
          <select className="input block mt-1" value={raise} onChange={e => setRaise(+e.target.value)}>
            {Array.from({ length: 13 }, (_, k) => k * 5).map(v => <option key={v} value={v}>+{v}% ({fmtMoney(Math.round(now * (1 + v / 100) / 10_000) * 10_000)})</option>)}
          </select>
        </label>
        <label className="text-sm">Years
          <select className="input block mt-1" value={years} onChange={e => setYears(+e.target.value)}>
            {Array.from({ length: TALKS.maxYears - TALKS.minYears + 1 }, (_, k) => k + TALKS.minYears).map(y => <option key={y} value={y}>{y} year{y > 1 ? 's' : ''}</option>)}
          </select>
        </label>
        <button className="btn" disabled={t.patience <= 0} onClick={() => touch(l => notify(counterOffer(l, ask, years)))}>Counter: {fmtMoney(ask)} x {years}</button>
        <button className="btn btn-primary" onClick={() => touch(l => notify(acceptTalks(l)))}>Sign the offer</button>
        <button className="btn" onClick={() => touch(l => notify(walkAway(l)))}>{t.expiring ? 'Walk away' : 'Keep my current deal'}</button>
      </div>
      <p className="text-xs text-slate-500 mt-2">Winning, titles and offers from other schools give you leverage. Longer deals are riskier for the school, so it pays a little less a year past 4 years.</p>
    </Section>
  );
}
