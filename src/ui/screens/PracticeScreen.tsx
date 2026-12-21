import { PRACTICE, RATING_NAMES } from '../../data/balance';
import { xpForNext } from '../../engine/develop';
import { rosterOf } from '../../engine/team';
import { Ovr, Section, Tip } from '../components/common';
import { useGame, useLeague } from '../store';

export function PracticeScreen() {
  const lg = useLeague();
  const { touch, showPlayer } = useGame();
  const pr = lg.practice;
  const roster = rosterOf(lg, lg.teams[lg.userTeamId - 1]);
  const withSp = roster.filter(p => (p.sp ?? 0) > 0).sort((a, b) => (b.sp ?? 0) - (a.sp ?? 0));
  const close = [...roster].sort((a, b) => b.xp / xpForNext(b.level) - a.xp / xpForNext(a.level)).slice(0, 12);
  return (
    <div className="space-y-5 max-w-6xl">
      <Section title="Weekly practice focus" right={
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={pr.auto} onChange={e => touch(l => { l.practice.auto = e.target.checked; })} />
          <Tip tip="Your staff picks the focus each week, working on your weakest unit.">Staff picks the focus</Tip>
        </label>
      }>
        <p className="text-xs text-slate-400 mb-3">Players in the focus group earn 30% more XP and sometimes gain a point in a focus rating. Everyone else still practices normally.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {Object.entries(PRACTICE).map(([k, f]) => (
            <button key={k} disabled={pr.auto} onClick={() => touch(l => { l.practice.focus = k; })}
              className={`text-left rounded-lg border px-3 py-2 ${pr.focus === k ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} ${pr.auto && pr.focus !== k ? 'opacity-50' : 'hover:border-accent'}`}>
              <div className="font-semibold">{f.name}{pr.focus === k && <span className="ml-2 text-[10px] uppercase text-accent">This week</span>}</div>
              <div className="text-xs text-slate-400">{f.desc}</div>
              {f.ratings.length > 0 && <div className="text-[11px] text-slate-500 mt-1">{f.ratings.map(r => RATING_NAMES[r]).join(', ')}</div>}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Skill points" right={
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={pr.autoSkill} onChange={e => touch(l => { l.practice.autoSkill = e.target.checked; })} />
          <Tip tip="Players spend their own skill points on their most important ratings when they level up.">Auto-spend skill points</Tip>
        </label>
      }>
        <p className="text-xs text-slate-400 mb-2">Players earn XP from practice and games. Each level gives {4} skill points. Open a player to spend them by hand. Ratings can't grow past a player's potential.</p>
        {withSp.length ? (
          <table className="grid">
            <thead><tr><th>Name</th><th>Pos</th><th className="text-right">OVR</th><th className="text-right">Level</th><th className="text-right">Skill points</th></tr></thead>
            <tbody>{withSp.slice(0, 20).map(p => (
              <tr key={p.id} className="cursor-pointer" onClick={() => showPlayer(p.id)}>
                <td className="font-semibold">{p.first} {p.last}</td><td>{p.pos}</td><td className="text-right"><Ovr v={p.ovr} /></td><td className="text-right">{p.level}</td><td className="text-right text-accent font-semibold">{p.sp}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="text-sm text-slate-400">No unspent skill points.</p>}
      </Section>

      <Section title="Closest to leveling up">
        <table className="grid">
          <thead><tr><th>Name</th><th>Pos</th><th>Yr</th><th className="text-right">Level</th><th>XP</th></tr></thead>
          <tbody>{close.map(p => (
            <tr key={p.id} className="cursor-pointer" onClick={() => showPlayer(p.id)}>
              <td className="font-semibold">{p.first} {p.last}</td><td>{p.pos}</td><td>{p.year}</td><td className="text-right">{p.level}</td>
              <td><div className="flex items-center gap-2"><div className="w-32 h-2 bg-slate-700 rounded overflow-hidden"><div className="h-full bg-sky-400" style={{ width: `${(p.xp / xpForNext(p.level)) * 100}%` }} /></div><span className="text-xs text-slate-400">{p.xp}/{xpForNext(p.level)}</span></div></td>
            </tr>
          ))}</tbody>
        </table>
      </Section>
    </div>
  );
}
