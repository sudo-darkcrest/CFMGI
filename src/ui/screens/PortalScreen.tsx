import { useState } from 'react';
import { PORTAL, POSITIONS } from '../../data/balance';
import {
  atRisk, nilChemistry, nilOn, nilPrice, portalAction, portalLeaning, portalOpen, retainNilCost, retentionMeeting, retentionNil, rosterRoom, starsOf,
} from '../../engine/portal';
import { fmtMoney } from '../../engine/team';
import type { League, PortalEntry } from '../../engine/types';
import { Logo, Ovr, Section, Stat, Tip } from '../components/common';
import { useGame, useLeague } from '../store';

export function NilCard({ lg }: { lg: League }) {
  if (!nilOn(lg)) return null;
  const { budget, spent } = lg.nil;
  const chem = nilChemistry(lg);
  return (
    <Stat label="NIL budget" tip="Money from your collective for recruits, transfers and keeping your stars. If a player signs somewhere else, his NIL money comes back. You can go up to 50% over, but the extra comes out of the bank and hurts team chemistry."
      value={<span className={spent > budget ? 'text-bad' : ''}>{fmtMoney(Math.max(0, budget - spent))} left{chem > 0 && <span className="text-xs font-sans ml-2">chemistry -{chem.toFixed(1)}</span>}</span>} />
  );
}

const fog = (e: PortalEntry, ovr: number) => (e.scouted ? null : [ovr - 3 - (e.pid % 4), ovr + 3 + (e.pid % 3)]);

export function PortalScreen() {
  const lg = useLeague();
  const { touch, notify, showPlayer } = useGame();
  const [pos, setPos] = useState('all');
  const open = portalOpen(lg);
  const risk = atRisk(lg);
  const entries = lg.portal.entries.filter(e => e.from !== lg.userTeamId && (pos === 'all' || lg.players[e.pid]?.pos === pos));
  const offers = lg.portal.entries.filter(e => e.offered).length;
  const act = (pid: number, a: Parameters<typeof portalAction>[2]) => touch(l => notify(portalAction(l, pid, a)));
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Portal" value={lg.settings.portal === false ? 'Turned off' : open ? `Open: ${lg.portal.entries.length} players` : 'Closed'} tip="The portal opens at the Departures step of the offseason and closes at the next step." />
        <Stat label="Your offers" value={`${offers} / ${PORTAL.maxOffers}`} />
        <Stat label="Roster room" value={rosterRoom(lg)} tip="85 minus your roster, your committed recruits and your portal offers." />
        <NilCard lg={lg} />
      </div>

      <Section title="Players who might transfer">
        <p className="text-xs text-slate-400 mb-2">Players who don't play enough, have low morale, a new head coach or a difficult personality may enter the portal when the season ends. Meet with them (once each season) or keep them with an NIL deal.</p>
        {risk.length ? (
          <table className="grid">
            <thead><tr><th>Player</th><th>Pos</th><th>Yr</th><th className="text-right">OVR</th><th>Chance he leaves</th><th /></tr></thead>
            <tbody>{risk.slice(0, 15).map(({ p, risk: r }) => {
              const met = lg.portal.met[p.id];
              return (
                <tr key={p.id}>
                  <td><button className="font-semibold hover:underline" onClick={() => showPlayer(p.id)}>{p.first} {p.last}</button> <span className="text-xs text-slate-500">{p.personality}</span></td>
                  <td>{p.pos}</td><td>{p.year}</td><td className="text-right"><Ovr v={p.ovr} /></td>
                  <td><div className="flex items-center gap-2"><div className="w-24 h-2 bg-slate-700 rounded overflow-hidden"><div className="h-full bg-red-400" style={{ width: `${r / 0.6 * 100}%` }} /></div><span className="text-xs">{Math.round(r * 100)}%</span></div></td>
                  <td className="whitespace-nowrap">
                    {met === 'leaving' && <span className="text-xs text-bad mr-2">Still unhappy</span>}
                    {!met && <button className="btn text-xs py-0.5! mr-1" onClick={() => touch(l => notify(retentionMeeting(l, p.id)))}>Meet with him</button>}
                    {nilOn(lg) && <button className="btn text-xs py-0.5!" onClick={() => touch(l => notify(retentionNil(l, p.id)))} title="Pay him NIL money to stay">NIL deal {fmtMoney(retainNilCost(lg, p))}</button>}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
        ) : <p className="text-sm text-slate-400">Nobody looks likely to leave right now.</p>}
      </Section>

      <Section title={open ? 'The transfer portal is open' : 'Transfer portal'} right={open && (
        <select className="input w-auto!" value={pos} onChange={e => setPos(e.target.value)}>
          <option value="all">All positions</option>
          {POSITIONS.map(p => <option key={p}>{p}</option>)}
        </select>
      )}>
        {open ? (
          <>
            <p className="text-xs text-slate-400 mb-2">Scout a transfer to see his true ratings (5 scouting hours, {lg.recruiting.hours} left). Offer a spot, and add NIL money to tip the scales. Everyone signs when you press <b>Close the transfer portal</b>. {lg.recruiting.auto ? 'Auto-recruit is on, so your staff will add a few offers at positions you need.' : ''}</p>
            <div className="overflow-x-auto">
              <table className="grid">
                <thead><tr><th>Player</th><th>Pos</th><th>Yr</th><th className="text-right"><Tip tip="A range until you scout him">OVR</Tip></th><th>From</th><th>Leaning</th><th /></tr></thead>
                <tbody>{entries.slice(0, 120).map(e => {
                  const p = lg.players[e.pid];
                  if (!p) return null;
                  const f = fog(e, p.ovr);
                  const lean = e.offered ? portalLeaning(lg, e) : null;
                  return (
                    <tr key={e.pid} className={e.offered ? 'bg-accent/5' : ''}>
                      <td className="font-semibold whitespace-nowrap">{p.first} {p.last}{p.abilities?.length ? <span className="text-[10px] text-accent ml-1" title={p.abilities.map(a => a.id).join(', ')}>★{p.abilities.length}</span> : null}</td>
                      <td>{p.pos}</td><td>{p.year}</td>
                      <td className="text-right">{f ? <span className="text-slate-300">{f[0]}-{f[1]}</span> : <Ovr v={p.ovr} />}</td>
                      <td><span className="flex items-center gap-1.5 text-sm"><Logo team={lg.teams[e.from - 1]} size={16} />{lg.teams[e.from - 1].short}</span></td>
                      <td className="text-xs">{lean ? (lean.mine >= lean.best ? <span className="text-good">Leaning your way</span> : <span className="text-bad">Leaning {lean.team?.short ?? 'elsewhere'}</span>) : <span className="text-slate-500">-</span>}{e.nil ? <span className="text-slate-400"> · NIL {fmtMoney(e.nil)}</span> : null}</td>
                      <td className="whitespace-nowrap">
                        {!e.scouted && <button className="btn text-xs py-0.5! mr-1" onClick={() => act(e.pid, 'scout')}>Scout</button>}
                        {e.offered ? <button className="btn text-xs py-0.5! mr-1" onClick={() => act(e.pid, 'withdraw')}>Withdraw</button>
                          : <button className="btn btn-primary text-xs py-0.5! mr-1" onClick={() => act(e.pid, 'offer')}>Offer</button>}
                        {nilOn(lg) && e.offered && !e.nil && <button className="btn text-xs py-0.5!" onClick={() => act(e.pid, 'nil')}>NIL {fmtMoney(nilPrice(lg, starsOf(lg, p, e.from)))}</button>}
                      </td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-400">The portal opens in the offseason at the Departures step. Players from every school enter, and you can offer them a spot for one step before everyone signs.</p>
            {lg.portal.log.length > 0 && <><div className="text-xs uppercase tracking-wider text-slate-400 mt-3 mb-1">Last window</div><ul className="text-sm list-disc pl-5">{lg.portal.log.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
          </>
        )}
      </Section>
    </div>
  );
}
