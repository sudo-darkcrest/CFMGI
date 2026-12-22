import { COACH_BOOSTS, COACH_ITEMS, COACH_LIFE } from '../../data/balance';
import { autoLife, boostCost, buyBoost, buyItem, donateToProgram, itemCost, lifeBonus, tradeIn } from '../../engine/lifestyle';
import { fmtMoney } from '../../engine/team';
import type { League } from '../../engine/types';
import { Face, lifeUrl, Section, Stat } from '../components/common';
import { useGame, useLeague } from '../store';

const pct = (v: number) => `${Math.round(v * 100)}%`;

function perks(t: { recruit?: number; donors?: number; security?: number; xp?: number }) {
  const out: string[] = [];
  if (t.recruit) out.push(`+${pct(t.recruit)} recruiting`);
  if (t.donors) out.push(`+${pct(t.donors)} donations`);
  if (t.security) out.push(`+${t.security} job security a season`);
  if (t.xp) out.push(`+${pct(t.xp)} coach XP`);
  return out.join(', ');
}

/** The head coach's own money: personal items, one-season boosts and gifts to the program. */
export function LifestyleScreen() {
  const lg = useLeague();
  const { update, notify } = useGame();
  const act = (fn: (l: League) => string | string[]) => {
    let msg = '';
    void update(l => { const r = fn(l); msg = Array.isArray(r) ? (r.join(' ') || 'Nothing worth buying right now.') : r; }).then(() => msg && notify(msg));
  };
  const c = lg.coaches.find(x => x.id === lg.userCoachId)!;
  const wallet = c.wallet ?? 0;
  const perSeason = lg.job.salary * COACH_LIFE.saveShare;
  const owned = Object.keys(c.items ?? {}).length;
  const gifts = [0.05, 0.1, 0.25].map(s => Math.round(lg.job.salary * s / 1000) * 1000);
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Your money" value={<span className="text-good">{fmtMoney(wallet)}</span>} tip="Your own savings, separate from the school's budget." />
        <Stat label="You save each season" value={fmtMoney(perSeason)} tip={`About ${pct(COACH_LIFE.saveShare)} of your salary (${fmtMoney(lg.job.salary)}) goes into savings, paid each week of the season.`} />
        <Stat label="Coaching prestige" value={c.prestige} tip="How the coaching world sees you. Big purchases raise it. Better schools only hire coaches with enough prestige." />
        <Stat label="Things you own" value={`${owned} of ${Object.keys(COACH_ITEMS).length}`} />
      </div>

      <Section title="Let your agent handle it" right={<Face kind="coach" id={c.id} face={c.face} size={40} />}>
        <p className="text-sm text-slate-300 mb-3">Your agent books the season boosts and buys the best-value upgrade you can afford, always keeping {pct(COACH_LIFE.autoCushion)} of a salary in the bank.</p>
        <div className="flex flex-wrap gap-2 items-center">
          <button className="btn btn-primary" onClick={() => act(l => autoLife(l))}>Spend for me now</button>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!c.autoLife} onChange={e => { const v = e.target.checked; void update(l => { l.coaches.find(x => x.id === l.userCoachId)!.autoLife = v; }); }} />
            Do this automatically at the end of every regular season
          </label>
        </div>
        <p className="text-xs text-slate-400 mt-3">Your bonuses right now: {perks({ recruit: lifeBonus(lg, c, 'recruit'), donors: lifeBonus(lg, c, 'donors'), security: lifeBonus(lg, c, 'security'), xp: lifeBonus(lg, c, 'xp') }) || 'none yet'}.</p>
      </Section>

      <Section title="Personal items">
        <p className="text-sm text-slate-400 mb-3">Items are yours for life and move with you to a new job. Buying raises your coaching prestige. Upgrading trades in what you have for {pct(COACH_LIFE.tradeIn)} of its price.</p>
        <div className="grid md:grid-cols-2 gap-3">
          {Object.entries(COACH_ITEMS).map(([cat, info]) => {
            const cur = c.items?.[cat];
            const next = (cur ?? -1) + 1;
            const credit = tradeIn(lg, cat, c);
            return (
              <div key={cat} className="card p-3 flex gap-3">
                <img src={lifeUrl(cat, Math.max(0, cur ?? 0))} width={88} height={88} alt="" className={`shrink-0 self-start ${cur == null ? 'opacity-50' : ''}`} />
                <div className="flex-1 min-w-0">
                  <div className="font-semibold">{info.name} <span className="text-xs font-normal text-slate-400">{cur != null ? `· You own: ${info.tiers[cur].name}` : '· None yet'}</span></div>
                  <div className="text-xs text-slate-400 mb-2">{info.desc}</div>
                  <div className="space-y-1">
                    {info.tiers.map((t, i) => {
                      const have = cur != null && i <= cur;
                      const price = itemCost(lg, cat, i) - (i === next ? credit : 0);
                      return (
                        <div key={i} className={`flex items-center gap-2 text-sm ${have ? 'text-slate-500' : ''}`}>
                          <div className="flex-1 min-w-0">
                            <span className={i === cur ? 'text-good font-semibold' : ''}>{t.name}</span>
                            <span className="text-xs text-slate-400"> · prestige +{t.prestige}{perks(t) ? `, ${perks(t)}` : ''}</span>
                          </div>
                          {have ? <span className="text-xs">{i === cur ? 'Owned' : '-'}</span>
                            : <button className="btn text-xs py-0.5!" disabled={i !== next || wallet < price}
                                title={i !== next ? 'Buy the one before it first.' : wallet < price ? `You need ${fmtMoney(price)}.` : credit ? `Includes ${fmtMoney(credit)} trade-in.` : ''}
                                onClick={() => act(l => buyItem(l, cat, i))}>{fmtMoney(price)}</button>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      <div className="grid md:grid-cols-2 gap-5">
        <Section title={`Season boosts (${lg.season})`}>
          <p className="text-sm text-slate-400 mb-3">These last one season. Buy them again next year.</p>
          <div className="space-y-2">
            {Object.entries(COACH_BOOSTS).map(([id, b]) => {
              const have = c.boosts?.some(x => x.id === id && x.season === lg.season);
              const price = boostCost(lg, id);
              return (
                <div key={id} className="flex items-center gap-2">
                  <div className="flex-1"><div className="font-semibold text-sm">{b.name}</div><div className="text-xs text-slate-400">{b.desc}</div></div>
                  {have ? <span className="text-good text-sm">Booked</span>
                    : <button className="btn text-xs" disabled={wallet < price} onClick={() => act(l => buyBoost(l, id))}>{fmtMoney(price)}</button>}
                </div>
              );
            })}
          </div>
        </Section>
        <Section title="Give to your program">
          <p className="text-sm text-slate-400 mb-3">Your money goes into the school's bank. Boosters love it: every 10% of your salary you give adds +1 coaching prestige and +1 job security.</p>
          <div className="flex flex-wrap gap-2">
            {gifts.map(g => <button key={g} className="btn" disabled={wallet < g} onClick={() => act(l => donateToProgram(l, g))}>Give {fmtMoney(g)}</button>)}
          </div>
        </Section>
      </div>
    </div>
  );
}
