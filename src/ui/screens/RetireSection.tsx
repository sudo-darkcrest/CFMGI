import { RETIRE } from '../../data/balance';
import { canRetire, chooseSuccessor, yearsToForced } from '../../engine/retirement';
import { userCoach } from '../../engine/program';
import { Section } from '../components/common';
import { useGame, useLeague } from '../store';

/** Retirement: retire when you choose (from RETIRE.minAge) or at RETIRE.forcedAge, then pick who takes over. */
export function RetireSection() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const c = userCoach(lg);
  const job = lg.job;
  if (job.successors?.length) {
    return (
      <Section title="Pick your successor">
        <p className="text-sm text-slate-300 mb-3">Coach {c.first} {c.last} is retiring. Choose who takes over {lg.teams[lg.userTeamId - 1].school}. Your career goes on with him. If you don't pick, <b>{job.successors[0].first} {job.successors[0].last}</b> takes over when the new season starts.</p>
        <div className="grid md:grid-cols-2 gap-3">
          {job.successors.map((s, i) => (
            <div key={i} className="rounded border border-slate-700 bg-slate-800/50 p-3 flex flex-col gap-1">
              <div className="font-display text-lg">{s.first} {s.last}</div>
              <div className="text-xs text-slate-400">Age {s.age} · Level {s.level} · {s.background}</div>
              <p className="text-sm text-slate-300 flex-1">{s.note}</p>
              <button className="btn btn-primary self-start mt-1" onClick={() => touch(l => notify(chooseSuccessor(l, i)))}>Hand over to {s.first}</button>
            </div>
          ))}
        </div>
      </Section>
    );
  }
  const left = yearsToForced(lg);
  return (
    <Section title="Retirement">
      <p className="text-sm text-slate-300">
        Coach {c.first} {c.last} is {c.age}. {left > 0 ? <>He must retire at {RETIRE.forcedAge} ({left} more season{left > 1 ? 's' : ''}).</> : <>This is his last season.</>}{' '}
        When he retires, you pick a successor (one of your coordinators, a former assistant, or a young coach) and keep playing at the same school.
      </p>
      {canRetire(lg) ? (
        <label className="mt-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!job.retire} disabled={job.fired} onChange={e => { const v = e.target.checked; touch(l => { l.job.retire = v; }); }} />
          Retire at the end of this season
        </label>
      ) : <p className="text-xs text-slate-500 mt-2">You can choose to retire from age {RETIRE.minAge}.</p>}
    </Section>
  );
}
