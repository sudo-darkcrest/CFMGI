import { useState } from 'react';
import { STAFF, STAFF_ORDER, STAFF_ROLES, type StaffRole } from '../../data/balance';
import { askingSalary, buyPerk, canHire, fire, hire, staffOfTeam, staffPayroll, staffPool, staffXpNext } from '../../engine/staff';
import { answerStaffOffer } from '../../engine/program';
import { extendBlocked, staffTalk, startExtension } from '../../engine/staffTalks';
import { fmtMoney } from '../../engine/team';
import type { Staff } from '../../engine/types';
import { Face, Section, Stat, Tip } from '../components/common';
import { useGame, useLeague } from '../store';
import { StaffTalkCard } from './StaffTalkCard';

const R_NAMES: Record<string, string> = { call: 'Play calling', dev: 'Development', rec: 'Recruiting', scout: 'Scouting', mot: 'Motivation', loy: 'Loyalty', amb: 'Ambition' };
const R_SHORT: Record<string, string> = { call: 'CALL', dev: 'DEV', rec: 'REC', scout: 'SCT', mot: 'MOT', loy: 'LOY', amb: 'AMB' };

function rColor(v: number) { return v >= 80 ? 'text-emerald-300' : v >= 65 ? 'text-lime-300' : v >= 50 ? 'text-yellow-200' : v >= 35 ? 'text-orange-300' : 'text-red-300'; }

function Ratings({ s }: { s: Staff }) {
  const keys = STAFF_ROLES[s.role].keys;
  return (
    <span className="flex gap-2 text-xs">
      {keys.map(k => <span key={k} title={R_NAMES[k]}><span className="text-slate-500">{R_SHORT[k]}</span> <span className={`font-semibold ${rColor(s.r[k])}`}>{s.r[k]}</span></span>)}
    </span>
  );
}

function Perks({ s, mine }: { s: Staff; mine: boolean }) {
  const { touch, notify } = useGame();
  const perks = STAFF_ROLES[s.role].perks;
  return (
    <span className="flex flex-wrap gap-1">
      {perks.map(p => {
        const rank = s.perks[p.id] ?? 0;
        const canBuy = mine && s.perkPts > 0 && rank < STAFF.maxPerkRank;
        return (
          <button key={p.id} title={`${p.name}: ${p.desc}${canBuy ? ' (click to add a rank)' : ''}`} disabled={!canBuy}
            onClick={() => touch(l => { const x = l.staff.find(y => y.id === s.id); if (x && buyPerk(x, p.id)) notify(`${p.name} is now rank ${rank + 1}.`); })}
            className={`rounded px-1.5 py-0.5 text-[11px] border ${rank ? 'border-accent/60 bg-accent/10 text-slate-100' : 'border-line text-slate-500'} ${canBuy ? 'ring-1 ring-accent cursor-pointer hover:bg-accent/20' : ''}`}>
            {p.name}{rank ? ` ${'I'.repeat(rank)}` : ''}
          </button>
        );
      })}
      {mine && s.perkPts > 0 && <span className="text-[11px] text-accent self-center">{s.perkPts} perk pt{s.perkPts > 1 ? 's' : ''}</span>}
    </span>
  );
}

export function StaffScreen() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const [tab, setTab] = useState<'mine' | 'market' | 'offers' | 'tree'>('mine');
  const [role, setRole] = useState<StaffRole | 'all'>('all');
  const me = lg.teams[lg.userTeamId - 1];
  const mine = staffOfTeam(lg, me.id);
  const payroll = staffPayroll(lg, me.id), pool = staffPool(lg, me);
  const market = lg.staff.filter(s => s.teamId === null && (role === 'all' || s.role === role))
    .sort((a, b) => STAFF_ORDER.indexOf(a.role) - STAFF_ORDER.indexOf(b.role) || b.level - a.level);
  const byId = (id: number) => lg.staff.find(x => x.id === id);
  const talks = lg.staffTalks.flatMap(t => { const s = byId(t.staffId); return s ? [{ t, s }] : []; });
  const hcOffers = lg.staffOffers.filter(o => o.hc).flatMap(o => { const s = byId(o.staffId); return s ? [{ o, s }] : []; });
  const nTalks = talks.length + hcOffers.length;
  const lastYear = mine.filter(s => !extendBlocked(lg, s)).length;
  const tabs = [
    ['mine', 'Your staff'], ['market', `Hiring market (${lg.staff.filter(s => s.teamId === null).length})`],
    ['offers', `Contract talks${nTalks ? ` (${nTalks})` : ''}`], ['tree', `Coaching tree (${lg.job.tree.length})`],
  ] as const;

  return (
    <div className="space-y-5 max-w-6xl">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Staff" value={`${mine.length} people`} />
        <Stat label="Payroll" value={fmtMoney(payroll)} tip="What your assistants and support staff earn each year." />
        <Stat label="Salary pool" value={<span className={payroll > pool ? 'text-bad' : ''}>{fmtMoney(pool)}</span>} tip="The most the athletic director lets you spend on staff salaries. It grows with your school's budget." />
        <Stat label="Room left" value={<span className={pool - payroll < 0 ? 'text-bad' : 'text-good'}>{fmtMoney(Math.max(0, pool - payroll))}</span>} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} className={`btn ${tab === k ? 'btn-primary' : ''}`} onClick={() => setTab(k)}>{label}</button>
        ))}
        <div className="flex-1" />
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={lg.staffAuto} onChange={e => touch(l => { l.staffAuto = e.target.checked; })} />
          <Tip tip="Your staff spends its own perk points, handles contract talks (re-signs people whose contracts run out and answers offers from other schools at a fair price, never past your salary pool), and fills empty jobs from the market each offseason.">Auto-manage staff</Tip>
        </label>
      </div>

      {tab === 'mine' && (
        <Section title="Your staff">
          <p className="text-xs text-slate-400 mb-3">Assistants earn XP from wins and signed recruits. Each level adds a perk point (click a lit perk to spend it) and sharpens their key ratings. An empty job counts as an average coach.{lastYear > 0 && ` ${lastYear} ${lastYear === 1 ? 'contract is' : 'contracts are'} in the last year: press Talk to sign early. It costs a little less, and other schools leave him alone this offseason.`}</p>
          <div className="overflow-x-auto">
            <table className="grid">
              <thead><tr><th>Job</th><th>Name</th><th className="text-right">Age</th><th>Level</th><th>Key ratings</th><th>Perks</th><th className="text-right">Salary</th><th className="text-right">Yrs</th><th /></tr></thead>
              <tbody>
                {STAFF_ORDER.flatMap(r => {
                  const people = mine.filter(s => s.role === r);
                  const rows = people.map(s => (
                    <tr key={s.id}>
                      <td className="text-xs text-slate-300" title={STAFF_ROLES[r].effect}>{STAFF_ROLES[r].name}</td>
                      <td className="font-semibold whitespace-nowrap"><span className="inline-flex items-center gap-2"><Face kind="coach" id={`s${s.id}`} size={28} />{s.first} {s.last}</span></td>
                      <td className="text-right">{s.age}</td>
                      <td title={`${s.xp}/${staffXpNext(s.level)} XP to the next level`}>
                        <div className="flex items-center gap-2"><span className="font-semibold">{s.level}</span><div className="w-14 h-1.5 bg-slate-700 rounded overflow-hidden"><div className="h-full bg-sky-400" style={{ width: `${s.xp / staffXpNext(s.level) * 100}%` }} /></div></div>
                      </td>
                      <td><Ratings s={s} /></td>
                      <td><Perks s={s} mine /></td>
                      <td className="text-right">{fmtMoney(s.salary)}</td>
                      <td className={`text-right ${s.years <= 1 ? 'text-accent font-semibold' : ''}`}>{s.years}</td>
                      <td><div className="flex flex-col items-start gap-1">{staffTalk(lg, s.id)
                        ? <button className="btn btn-primary text-xs py-0.5! whitespace-nowrap" onClick={() => setTab('offers')}>Talks</button>
                        : !extendBlocked(lg, s) && <button className="btn text-xs py-0.5!" title="Talk about a new deal before his contract runs out" onClick={() => { touch(l => notify(startExtension(l, s.id))); setTab('offers'); }}>Talk</button>}<button className="btn text-xs py-0.5!" title={`Fire him. You pay half of what's left on his contract: ${fmtMoney(Math.round(s.salary * s.years * STAFF.buyout))}.`}
                        onClick={() => touch(l => { const b = fire(l, s.id); notify(`${s.first} ${s.last} was let go${b ? ` (buyout ${fmtMoney(b)})` : ''}.`); })}>Fire</button></div></td>
                    </tr>
                  ));
                  for (let i = people.length; i < STAFF_ROLES[r].count; i++) rows.push(
                    <tr key={`${r}-empty-${i}`} className="opacity-70">
                      <td className="text-xs text-slate-300">{STAFF_ROLES[r].name}</td>
                      <td colSpan={7} className="text-slate-500 italic">Empty: counts as average</td>
                      <td><button className="btn text-xs py-0.5!" onClick={() => { setRole(r); setTab('market'); }}>Hire</button></td>
                    </tr>,
                  );
                  return rows;
                })}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      {tab === 'market' && (
        <Section title="Hiring market" right={
          <select className="input w-auto!" value={role} onChange={e => setRole(e.target.value as StaffRole | 'all')}>
            <option value="all">Every job</option>
            {STAFF_ORDER.map(r => <option key={r} value={r}>{STAFF_ROLES[r].name}</option>)}
          </select>
        }>
          <p className="text-xs text-slate-400 mb-3">New coaches come onto the market every offseason. To replace someone, fire him first, then hire here. Contracts are 3 years.</p>
          <div className="overflow-x-auto">
            <table className="grid">
              <thead><tr><th>Job</th><th>Name</th><th className="text-right">Age</th><th className="text-right">Level</th><th>Key ratings</th><th>Perks</th><th className="text-right">Asks</th><th /></tr></thead>
              <tbody>{market.slice(0, 80).map(s => {
                const why = canHire(lg, s);
                return (
                  <tr key={s.id}>
                    <td className="text-xs text-slate-300">{STAFF_ROLES[s.role].name}</td>
                    <td className="font-semibold whitespace-nowrap"><span className="inline-flex items-center gap-2"><Face kind="coach" id={`s${s.id}`} size={28} />{s.first} {s.last}</span></td>
                    <td className="text-right">{s.age}</td>
                    <td className="text-right">{s.level}</td>
                    <td><Ratings s={s} /></td>
                    <td><Perks s={s} mine={false} /></td>
                    <td className="text-right">{fmtMoney(askingSalary(s, me.divisionId))}</td>
                    <td><button className="btn btn-primary text-xs py-0.5!" disabled={!!why} title={why || 'Hire him for 3 years'}
                      onClick={() => touch(l => notify(hire(l, s.id)))}>Hire</button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {!market.length && <p className="text-sm text-slate-400">Nobody available for that job right now.</p>}
        </Section>
      )}

      {tab === 'offers' && (
        <Section title="Contract talks">
          <p className="text-xs text-slate-400 mb-3">
            Talks open when a contract runs out or another school makes an offer. Loyal assistants settle for less, ambitious ones ask for more, and a safe job for you helps. An offer far below what he wants is an insult and costs patience.
            If you do nothing by the next offseason step, a coach whose contract ran out signs for what he asks (if it fits your salary pool), and a coach with an offer from another school leaves. Nobody turns down a head coaching job.
          </p>
          <div className="space-y-3">
            {hcOffers.map(({ o, s }) => (
              <div key={o.staffId} className="rounded border border-line p-3 flex flex-wrap items-center gap-3">
                <Face kind="coach" id={`s${s.id}`} size={40} />
                <div className="flex-1 min-w-48">
                  <div className="font-semibold">{s.first} {s.last} <span className="text-xs text-slate-400">({STAFF_ROLES[s.role].name})</span></div>
                  <div className="text-sm text-slate-300">{lg.teams[o.teamId - 1].school} wants him as head coach for {fmtMoney(o.salary)} a year. He joins your coaching tree.</div>
                </div>
                <button className="btn" onClick={() => touch(l => notify(answerStaffOffer(l, o.staffId, false)))}>Wish him luck</button>
              </div>
            ))}
            {talks.map(({ t, s }) => <StaffTalkCard key={s.id} t={t} s={s} />)}
          </div>
          {!nTalks && <p className="text-sm text-slate-400">No talks right now. In the last year of a contract you can talk early from the Your staff tab.</p>}
        </Section>
      )}

      {tab === 'tree' && (
        <Section title="Your coaching tree">
          <p className="text-xs text-slate-400 mb-3">Assistants of yours who became head coaches. Coordinators at level {STAFF.poachLevel} or higher get noticed.</p>
          {lg.job.tree.length ? (
            <table className="grid">
              <thead><tr><th>Coach</th><th>Was your</th><th>Now head coach at</th><th className="text-right">Season</th></tr></thead>
              <tbody>{lg.job.tree.map((x, i) => (
                <tr key={i}><td className="font-semibold">{x.name}</td><td>{x.from}</td><td>{lg.teams[x.teamId - 1].school}</td><td className="text-right">{x.season}</td></tr>
              ))}</tbody>
            </table>
          ) : <p className="text-sm text-slate-400">Nobody yet. Develop your coordinators and they'll get head coaching jobs.</p>}
        </Section>
      )}
    </div>
  );
}
