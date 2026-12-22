import { FACILITY, FACILITY_INFO } from '../../data/balance';
import { buildWeeks, startUpgrade, upgradeBlocked, upgradeCost } from '../../engine/program';
import { fmtMoney } from '../../engine/team';
import type { Facilities } from '../../engine/types';
import { FACILITY_STAGE_START, facilityUrl, Section, Stat, Tip } from '../components/common';
import { useGame, useLeague } from '../store';

export function FacilitiesScreen() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const t = lg.teams[lg.userTeamId - 1];
  const b = lg.build;
  const keys = Object.keys(FACILITY_INFO) as (keyof Facilities)[];
  const avg = keys.reduce((a, k) => a + t.facilities[k], 0) / keys.length;
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Money in the bank" value={<span className={lg.finance.cash < 0 ? 'text-bad' : ''}>{lg.finance.cash < 0 ? '-' : ''}{fmtMoney(Math.abs(lg.finance.cash))}</span>} />
        <Stat label="Average level" value={avg.toFixed(1)} tip="Facility levels run from 1 to 10." />
        <Stat label="Stadium" value={`${t.stadiumCapacity.toLocaleString()} seats`} />
        <Stat label="Under construction" value={b ? `${FACILITY_INFO[b.fac].name}` : 'Nothing'} tip={b ? `${b.weeksLeft} weeks left. Each offseason step counts as 2 weeks.` : 'Start an upgrade below.'} />
      </div>

      <Section title="Facilities" right={
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={lg.finance.auto !== false} onChange={e => touch(l => { l.finance.auto = e.target.checked; })} />
          <Tip tip="Each offseason the athletic director starts one upgrade if there's money to spare, keeping a cushion in the bank.">Athletic director picks upgrades</Tip>
        </label>
      }>
        <p className="text-xs text-slate-400 mb-3">One project at a time. You pay up front from the bank, and the new level kicks in when construction finishes. Facilities also cost upkeep every year, and they impress recruits.</p>
        {b && (
          <div className="mb-3 rounded-lg border border-accent/50 bg-accent/10 px-3 py-2 text-sm">
            Building: <b>{FACILITY_INFO[b.fac].name}</b> to level {b.toLevel}. {b.weeksLeft} week{b.weeksLeft === 1 ? '' : 's'} left.
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-2">
          {keys.map(k => {
            const lvl = t.facilities[k];
            const why = upgradeBlocked(lg, k);
            const max = lvl >= FACILITY.maxLevel;
            return (
              <div key={k} className="rounded-lg border border-line bg-panel2 px-3 py-2.5 flex gap-3">
                <img src={facilityUrl(k, lvl)} alt={`${FACILITY_INFO[k].name}, level ${lvl}`} width={104} height={104} className="shrink-0 self-center" style={{ width: 104, height: 104 }} />
                <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <div className="font-semibold flex-1">{FACILITY_INFO[k].name}</div>
                  <div className="font-display text-lg">{lvl}<span className="text-xs text-slate-500">/10</span></div>
                </div>
                <div className="flex gap-0.5 my-1.5">
                  {Array.from({ length: 10 }, (_, i) => <div key={i} className={`h-1.5 flex-1 rounded ${i < lvl ? 'bg-accent' : b?.fac === k && i === lvl ? 'bg-accent/40 animate-pulse' : 'bg-slate-700'}`} />)}
                </div>
                <div className="text-xs text-slate-400">{FACILITY_INFO[k].effect}</div>
                <div className="flex items-center gap-2 mt-2">
                  <div className="text-xs text-slate-300 flex-1">{max ? 'Top of the line' : `Level ${lvl + 1}: ${fmtMoney(upgradeCost(lg, k))}, ${buildWeeks(lvl + 1)} weeks`}</div>
                  {!max && <button className="btn btn-primary text-xs py-0.5!" disabled={!!why} title={why || 'Start construction'} onClick={() => touch(l => notify(startUpgrade(l, k)))}>Upgrade</button>}
                </div>
                {!max && <div className="text-[11px] text-slate-500 mt-1">{FACILITY_STAGE_START.includes(lvl + 1) ? '✨ The next level gives it a whole new look.' : `New look at level ${FACILITY_STAGE_START.find(x => x > lvl)}.`}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </Section>
    </div>
  );
}
