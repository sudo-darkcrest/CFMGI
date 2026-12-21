import { ACADEMY } from '../../data/balance';
import { academyCandidates, academyOf, academyOpen, academyPlayers, academySlots, promote, sendToAcademy, upgradeAcademy, upgradeCost } from '../../engine/academy';
import { potentialGrade } from '../../engine/player';
import { fmtMoney } from '../../engine/team';
import { Ovr, Section, Stat, Tip } from '../components/common';
import { useGame, useLeague } from '../store';
import type { League } from '../../engine/types';

export function AcademyScreen() {
  const lg = useLeague();
  const { update, notify, showPlayer } = useGame();
  const a = academyOf(lg);
  const players = academyPlayers(lg).sort((x, y) => y.ovr - x.ovr);
  const cands = academyCandidates(lg).sort((x, y) => (y.potential - y.ovr) - (x.potential - x.ovr));
  const open = academyOpen(lg);
  const t = lg.teams[lg.userTeamId - 1];
  const act = (fn: (l: League) => string) => { let msg = ''; void update(l => { msg = fn(l); }).then(() => msg && notify(msg)); };

  return (
    <div className="space-y-5 max-w-6xl">
      <Section title="Player academy">
        <p className="text-sm text-slate-300">
          Your prep program. Young players train here for up to {ACADEMY.maxYears} seasons before they join the team.
          They grow faster, they don't count against the {85}-man roster, and they don't use a year of eligibility. They can't play in games while they're here.
          Each year the academy also finds some local players with big upside.
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
          <Stat label="Level" value={`${a.level} / ${ACADEMY.maxLevel}`} tip="Higher levels mean more spots, faster growth and more home-grown finds" />
          <Stat label="Spots" value={`${players.length} / ${academySlots(a)}`} />
          <Stat label="Growth" value={`×${(ACADEMY.xpMult + ACADEMY.xpPerLevel * a.level).toFixed(1)}`} tip="Weekly practice XP compared with a player on the roster" />
          <Stat label="Roster" value={`${t.roster.length} / 85`} tip="Promoting a player needs a free roster spot" />
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-4">
          {a.level < ACADEMY.maxLevel && (
            <button className="btn btn-primary" onClick={() => act(l => upgradeAcademy(l))}>
              Upgrade to level {a.level + 1} ({fmtMoney(upgradeCost(lg, a))})
            </button>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={a.auto} onChange={e => update(l => { academyOf(l).auto = e.target.checked; })} />
            <Tip tip="At Signing Day and training camp your staff sends raw freshmen here, and moves players up when they're ready or their time is up">Staff runs the academy for me</Tip>
          </label>
          {!open && <span className="text-xs text-slate-400">Players can be moved in or out between seasons (offseason and preseason).</span>}
        </div>
      </Section>

      <Section title={`In the academy (${players.length})`}>
        {!players.length ? <p className="text-sm text-slate-400">Nobody yet. Send a raw freshman below, or let your staff do it at Signing Day.</p> : (
          <div className="overflow-x-auto">
            <table className="grid">
              <thead><tr><th>Name</th><th>Pos</th><th className="text-right">OVR</th><th>Potential</th><th>Level</th><th>Seasons here</th><th></th></tr></thead>
              <tbody>
                {players.map(p => (
                  <tr key={p.id}>
                    <td><button className="font-semibold hover:underline" onClick={() => showPlayer(p.id)}>{p.first} {p.last}</button> <span className="text-xs text-slate-400">{p.hometown}, {p.state}</span></td>
                    <td>{p.pos}</td>
                    <td className="text-right"><Ovr v={p.ovr} /></td>
                    <td>{potentialGrade(p.potential)}</td>
                    <td>{p.level}</td>
                    <td>{p.academy ?? 0} of {ACADEMY.maxYears}</td>
                    <td><button className="btn" disabled={!open} onClick={() => act(l => promote(l, p.id))}>Promote to team</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section title="Freshmen who could go to the academy">
        <p className="text-sm text-slate-400 mb-2">First-year players who haven't played yet. Best fits are raw players with lots of room to grow.</p>
        {!cands.length ? <p className="text-sm text-slate-400">No eligible freshmen right now. New ones arrive on National Signing Day.</p> : (
          <div className="overflow-x-auto">
            <table className="grid">
              <thead><tr><th>Name</th><th>Pos</th><th className="text-right">OVR</th><th>Potential</th><th className="text-right"><Tip tip="Potential minus OVR, roughly">Room to grow</Tip></th><th></th></tr></thead>
              <tbody>
                {cands.slice(0, 30).map(p => (
                  <tr key={p.id}>
                    <td><button className="font-semibold hover:underline" onClick={() => showPlayer(p.id)}>{p.first} {p.last}</button></td>
                    <td>{p.pos}</td>
                    <td className="text-right"><Ovr v={p.ovr} /></td>
                    <td>{potentialGrade(p.potential)}</td>
                    <td className="text-right tabular-nums">{Math.max(0, p.potential - p.ovr)}</td>
                    <td><button className="btn" disabled={!open || players.length >= academySlots(a)} onClick={() => act(l => sendToAcademy(l, p.id))}>Send to academy</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      {a.log.length > 0 && (
        <Section title="Academy log">
          <ul className="text-sm text-slate-300 space-y-1">{[...a.log].reverse().slice(0, 15).map((l, i) => <li key={i}>{l}</li>)}</ul>
        </Section>
      )}
    </div>
  );
}
