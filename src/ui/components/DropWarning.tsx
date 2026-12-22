import { dropWarning } from '../../engine/divisionMove';
import { useLeague } from '../store';

/** A clear warning when your school is at risk of dropping a division. */
export function DropWarning() {
  const lg = useLeague();
  const w = dropWarning(lg, lg.teams[lg.userTeamId - 1]);
  if (!w.level) return null;
  return (
    <div className={`panel px-4 py-3 border-2 ${w.level === 'danger' ? 'border-bad' : 'border-yellow-400'}`} role="alert">
      <div className={`font-display text-lg ${w.level === 'danger' ? 'text-bad' : 'text-yellow-300'}`}>{w.level === 'danger' ? '⚠ In danger of dropping a division' : '⚠ Division warning'}</div>
      <p className="text-sm text-slate-300">{w.text}</p>
    </div>
  );
}
