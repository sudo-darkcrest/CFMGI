import { useEffect } from 'react';
import { RATING_GROUPS, RATING_NAMES } from '../../data/balance';
import { heightText, potentialGrade, rating } from '../../engine/player';
import { useGame } from '../store';
import { Bar, Logo, Ovr, Stars, Tip } from './common';

export function PlayerModal() {
  const { league, playerView, showPlayer, showTeam } = useGame();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && showPlayer(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [showPlayer]);
  if (!league || playerView == null) return null;
  const p = league.players[playerView - 1];
  if (!p) return null;
  const team = league.teams[p.teamId - 1];
  const mine = p.teamId === league.userTeamId;

  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-start md:items-center justify-center p-2 md:p-6 overflow-y-auto" onClick={() => showPlayer(null)}>
      <div className="panel w-full max-w-4xl" onClick={e => e.stopPropagation()} role="dialog" aria-label={`${p.first} ${p.last}`}>
        <div className="flex items-center gap-4 p-4 border-b border-line" style={{ background: `linear-gradient(90deg, ${team.colors[0]}55, transparent)` }}>
          <div className="font-display text-5xl w-16 text-center text-slate-200">{p.num}</div>
          <div className="flex-1 min-w-0">
            <div className="font-display text-3xl leading-tight">{p.first} {p.last}</div>
            <div className="text-slate-300 text-sm">
              {p.pos} · {p.archetype} · {p.year}{p.redshirt ? ' (RS)' : ''} · {heightText(p.heightIn)} {p.weightLb} lb · {p.hometown}, {p.state}
            </div>
            <button className="flex items-center gap-2 mt-1 text-sm text-slate-300 hover:text-white" onClick={() => { showPlayer(null); showTeam(team.id); }}>
              <Logo team={team} size={20} /> {team.school} {team.mascot}
            </button>
          </div>
          <div className="text-center">
            <div className="text-xs text-slate-400 uppercase"><Tip tip="Overall: a position-weighted average of the ratings that matter most at this position.">OVR</Tip></div>
            <Ovr v={p.ovr} big />
          </div>
          <button className="btn" onClick={() => showPlayer(null)} aria-label="Close">✕</button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-6 gap-3 p-4 text-sm">
          <Info label="Potential" tip={mine ? 'How high this player can grow. Your staff knows your own players well.' : 'Scouting reports on other teams are rough until scouting arrives in milestone 4.'}>
            {mine ? potentialGrade(p.potential) : '?'}
          </Info>
          <Info label="Development" tip="How fast ratings grow with practice and games.">{mine ? p.dev : '?'}</Info>
          <Info label="Personality" tip="Affects morale, chemistry and transfer risk.">{p.personality}</Info>
          <Info label="Level" tip="XP level. Each level gives skill points to spend (milestone 4).">{p.level}</Info>
          <Info label="Morale" tip="Happy players play and develop better and rarely transfer.">{p.morale}</Info>
          <Info label="Recruit stars" tip="How highly rated this player was as a recruit."><Stars value={p.stars} /></Info>
        </div>

        <div className="grid md:grid-cols-4 gap-4 p-4 pt-0">
          {RATING_GROUPS.map(g => (
            <div key={g.name} className="bg-panel2 rounded-lg p-3">
              <div className="font-display text-sm uppercase text-slate-300 mb-2">{g.name}</div>
              {g.keys.map(k => {
                const v = rating(p, k);
                return (
                  <div key={k} className="mb-1.5">
                    <div className="flex justify-between text-xs"><span className="text-slate-400">{RATING_NAMES[k]}</span><span className="tabular-nums">{v}</span></div>
                    <Bar v={v} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div className="px-4 pb-4 text-xs text-slate-500">Special abilities, game logs and career stats appear here as those systems arrive.</div>
      </div>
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
