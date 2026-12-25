import { rivalrySeries, streakText } from '../../engine/rivalry';
import type { League } from '../../engine/types';
import { useGame } from '../store';
import { Logo, rivalryUrl } from './common';

/** A rival, the trophy the two play for, and the running record from one school's side. */
export function RivalryCard({ lg, team, rival }: { lg: League; team: number; rival: number }) {
  const { showTeam } = useGame();
  const t = lg.teams[rival - 1];
  const s = rivalrySeries(lg, team, rival);
  return (
    <button className="w-full flex items-center gap-3 text-sm text-left hover:text-accent" onClick={() => showTeam(rival)}>
      {s && <img src={rivalryUrl(s.r.art)} alt="" width={56} height={56} className="shrink-0" />}
      <span className="min-w-0">
        <span className="flex items-center gap-2 font-semibold"><Logo team={t} size={24} /> {t.school} {t.mascot}</span>
        {s && <><span className="block text-slate-200">{s.r.name}</span>
          <span className="block text-xs text-slate-400">{s.w + s.l ? `Series ${s.w}-${s.l} · ` : ''}{streakText(lg, s.r)}</span></>}
      </span>
    </button>
  );
}
