import { useState } from 'react';
import { DIVISIONS, MOVE_UP } from '../../data/balance';
import { applyToMoveUp, moveStatus, swapPartner } from '../../engine/divisionMove';
import { fmtMoney } from '../../engine/team';
import { Section } from '../components/common';
import { useGame, useLeague } from '../store';

/** Your school's path up to the next division: what it needs, the fees, and the application. */
export function MoveUpSection() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const t = lg.teams[lg.userTeamId - 1];
  const st = moveStatus(lg, t);
  const [pick, setPick] = useState(0);
  if (!st.target) return null;
  const div = DIVISIONS[st.target - 1].name;
  if (t.pendingMove) {
    return (
      <Section title={`Moving up to ${div}`}>
        <p className="text-sm">You were accepted into the <b>{lg.conferences[t.pendingMove - 1].name}</b>. You move up when the next season starts. Your budget and stadium grow, but the competition gets much tougher.</p>
      </Section>
    );
  }
  const conf = st.conferences.find(c => c.id === pick) ?? st.conferences[0];
  const offseason = lg.phase === 'offseason';
  return (
    <Section title={`Move up to ${div}`}>
      <p className="text-sm text-slate-400 mb-3">Build a winner, then apply to join a conference in {div}. You pay an entry fee to {div} and a joining fee to the conference. When you move, your budget and stadium grow, but your players have to rise to a tougher level. Seasons from before a move don't count toward the next one.</p>
      <div className="grid md:grid-cols-2 gap-4">
        <table className="grid">
          <thead><tr><th>Requirement</th><th className="text-right">You</th><th className="text-right">Needed</th><th /></tr></thead>
          <tbody>
            {st.checks.map(c => (
              <tr key={c.label}><td>{c.label}</td><td className="text-right">{c.have}</td><td className="text-right text-slate-400">{c.need}</td><td className={c.ok ? 'text-good' : 'text-bad'}>{c.ok ? '✓' : '✗'}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-3 text-sm">
          <div>Entry fee to {div}: <b>{fmtMoney(st.divisionFee)}</b></div>
          <div>Joining fee to the conference: <b>{fmtMoney(st.conferenceFee)}</b></div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!!t.savingForMove} onChange={e => { const v = e.target.checked; touch(l => { l.teams[l.userTeamId - 1].savingForMove = v; }); }} />
            Saving for the move: ask the university not to take your surplus cash at the end of the season
          </label>
          {st.conferences.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <select className="input" value={conf?.id ?? 0} onChange={e => setPick(Number(e.target.value))}>
                {st.conferences.map(c => { const sw = swapPartner(lg, c); return <option key={c.id} value={c.id}>{c.name} ({c.teamIds.length} schools){sw ? `, take ${sw.short}'s place` : ''}</option>; })}
              </select>
              <button className="btn btn-primary" disabled={!st.ok || !offseason || !conf}
                title={!offseason ? 'Apply in the offseason, after the season is over.' : st.ok ? '' : 'You don\'t meet every requirement yet.'}
                onClick={() => conf && touch(l => notify(applyToMoveUp(l, conf.id)))}>Apply and pay {fmtMoney(st.divisionFee + st.conferenceFee)}</button>
            </div>
          )}
          {conf && swapPartner(lg, conf) && <p className="text-xs text-slate-300">{swapPartner(lg, conf)!.school} keeps losing, so you would trade places: you take their spot in the {conf.name} and they drop into your conference.</p>}
          <p className="text-xs text-slate-400">Applications open in the offseason. Computer schools move up too, at most {MOVE_UP.cpuPerSeason} into each division a season. A conference takes up to {MOVE_UP.maxConference} schools. A losing school only drops when a school from below takes its place.</p>
        </div>
      </div>
    </Section>
  );
}
