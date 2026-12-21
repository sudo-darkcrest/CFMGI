import { gamesOf } from '../../engine/schedule';
import { records, recText } from '../../engine/season';
import { useLeague } from '../store';
import { Section } from '../components/common';
import { GameLine } from '../components/Games';

export function ScheduleTable({ teamId }: { teamId: number }) {
  const lg = useLeague();
  const games = gamesOf(lg, teamId);
  const weeks = new Set(games.map(g => g.week));
  const byes = Array.from({ length: 13 }, (_, i) => i + 1).filter(w => !weeks.has(w));
  return (
    <>
      <div className="overflow-x-auto">
        <table className="grid">
          <tbody>{games.map(g => <GameLine key={g.id} lg={lg} g={g} teamId={teamId} />)}</tbody>
        </table>
      </div>
      {byes.length > 0 && <p className="text-xs text-slate-500 mt-2">Bye: week {byes.join(', ')}</p>}
    </>
  );
}

export function ScheduleScreen() {
  const lg = useLeague();
  const rec = records(lg).get(lg.userTeamId)!;
  return (
    <Section title={`${lg.season} schedule`} className="max-w-4xl" right={<span className="text-sm text-slate-400">{recText(rec)} · {rec.cw}-{rec.cl} conference · click a result for the box score</span>}>
      <ScheduleTable teamId={lg.userTeamId} />
    </Section>
  );
}
