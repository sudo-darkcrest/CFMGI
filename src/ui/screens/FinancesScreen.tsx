import { goalReward, yearlyCosts } from '../../engine/program';
import { fmtMoney } from '../../engine/team';
import { Section, Stat } from '../components/common';
import { useLeague } from '../store';

const money = (n: number) => `${n < 0 ? '-' : ''}${fmtMoney(Math.abs(n))}`;

function Ledger({ rows, color }: { rows: Record<string, number>; color: string }) {
  const list = Object.entries(rows).sort((a, b) => b[1] - a[1]);
  const total = list.reduce((a, [, v]) => a + v, 0);
  if (!list.length) return <p className="text-sm text-slate-400">Nothing yet this season.</p>;
  return (
    <table className="grid">
      <tbody>
        {list.map(([k, v]) => (
          <tr key={k}>
            <td>{k}</td>
            <td className="w-1/3"><div className="h-2 rounded bg-slate-700 overflow-hidden"><div className={`h-full ${color}`} style={{ width: `${total ? v / total * 100 : 0}%` }} /></div></td>
            <td className="text-right">{fmtMoney(v)}</td>
          </tr>
        ))}
        <tr className="font-semibold"><td>Total</td><td /><td className="text-right">{fmtMoney(total)}</td></tr>
      </tbody>
    </table>
  );
}

export function FinancesScreen() {
  const lg = useLeague();
  const t = lg.teams[lg.userTeamId - 1];
  const f = lg.finance;
  const rev = Object.values(f.rev).reduce((a, b) => a + b, 0);
  const exp = Object.values(f.exp).reduce((a, b) => a + b, 0);
  const costs = yearlyCosts(lg);
  const b = f.booster;
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Money in the bank" value={<span className={f.cash < 0 ? 'text-bad' : 'text-good'}>{money(f.cash)}</span>} tip="Ending a season in the red costs you job security." />
        <Stat label="Athletic budget" value={fmtMoney(t.budget)} tip="The size of your athletic department. Most money in and out scales with it." />
        <Stat label="This season so far" value={<span className={rev - exp < 0 ? 'text-bad' : 'text-good'}>{money(rev - exp)}</span>} />
        <Stat label="Booster challenge" value={b ? (b.done ? 'Done ✓' : fmtMoney(b.amount)) : 'None'} tip={b ? `${b.text} this season and a booster gives ${fmtMoney(b.amount)}.` : ''} />
      </div>
      {b && (
        <div className={`panel px-4 py-3 text-sm ${b.done ? 'border-good' : ''}`}>
          <b>Booster challenge:</b> {b.text} this season and a booster donates {fmtMoney(b.amount)}. {b.done ? 'Done! The money is in the bank.' : ''}
        </div>
      )}
      <Section title="Gifts, grants and rewards">
        <p className="text-xs text-slate-400 mb-2">During the season, donors, sponsors, the booster club and grant programs sometimes send money, more often after a win and especially after beating a rival. At the end of the season the booster club pays its dues and a reward if you met your season goal{lg.job.goal ? ` (${fmtMoney(goalReward(lg, lg.job.goal))} this year)` : ''}, and grants come in for a strong academic center and training room.</p>
        {f.gifts?.length ? (
          <ul className="space-y-1 text-sm">{[...f.gifts].reverse().map((x, i) => <li key={i} className="flex gap-2"><span className="text-slate-500 w-16 shrink-0">Week {x.week}</span><span className="flex-1">{x.text}</span><span className="text-good tabular-nums">+{fmtMoney(x.amount)}</span></li>)}</ul>
        ) : <p className="text-sm text-slate-500">No gifts yet this season.</p>}
      </Section>
      <div className="grid md:grid-cols-2 gap-5">
        <Section title="Money in (this season)"><Ledger rows={f.rev} color="bg-emerald-400" /></Section>
        <Section title="Money out (this season)"><Ledger rows={f.exp} color="bg-red-400" /></Section>
      </div>
      <Section title="Yearly costs">
        <p className="text-xs text-slate-400 mb-2">Charged a little each week of the season. Tickets come in on home game weeks, TV, merchandise and university support every week (the university helps smaller programs more), and donors give at the end of the season (more after winning).</p>
        <Ledger rows={costs} color="bg-orange-400" />
      </Section>
      <Section title="History">
        {f.history.length ? (
          <table className="grid">
            <thead><tr><th>Season</th><th className="text-right">Money in</th><th className="text-right">Money out</th><th className="text-right">Profit</th><th className="text-right">Bank</th></tr></thead>
            <tbody>{[...f.history].reverse().map(h => (
              <tr key={h.season}><td>{h.season}</td><td className="text-right">{fmtMoney(h.rev)}</td><td className="text-right">{fmtMoney(h.exp)}</td>
                <td className={`text-right ${h.rev - h.exp < 0 ? 'text-bad' : 'text-good'}`}>{money(h.rev - h.exp)}</td><td className="text-right">{money(h.cash)}</td></tr>
            ))}</tbody>
          </table>
        ) : <p className="text-sm text-slate-400">Your first season's books close at the end of the season.</p>}
      </Section>
    </div>
  );
}
