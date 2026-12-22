// The head coach's own money: a slice of every paycheck goes into a wallet, and he can spend it
// on personal items (house, car, watch...) that raise his prestige and give small lasting boosts,
// on one-season boosts, or give it to his program.

import { COACH_BOOSTS, COACH_ITEMS, COACH_LIFE } from '../data/balance';
import type { Coach, League } from './types';
import { fmtMoney } from './team';

const userCoachOf = (lg: League) => lg.coaches.find(c => c.id === lg.userCoachId)!;
const round = (v: number) => Math.round(v / 1000) * 1000;

/** Price of an item tier or a boost for this coach (scales with salary). */
export const itemCost = (lg: League, cat: string, tier: number) => round(COACH_ITEMS[cat].tiers[tier].cost * lg.job.salary);
export const boostCost = (lg: League, id: string) => round(COACH_BOOSTS[id].cost * lg.job.salary);
/** What the current item is worth as a trade-in. */
export const tradeIn = (lg: League, cat: string, c = userCoachOf(lg)) => {
  const t = c.items?.[cat];
  return t == null ? 0 : round(itemCost(lg, cat, t) * COACH_LIFE.tradeIn);
};

/** Total lasting + this season's bonus of one kind for a coach. */
export function lifeBonus(lg: League, c: Coach | undefined, kind: 'recruit' | 'donors' | 'security' | 'xp'): number {
  if (!c?.isUser) return 0;
  let v = 0;
  for (const [cat, t] of Object.entries(c.items ?? {})) v += (COACH_ITEMS[cat]?.tiers[t] as unknown as Record<string, number> | undefined)?.[kind] ?? 0;
  for (const b of c.boosts ?? []) if (b.season === lg.season) v += (COACH_BOOSTS[b.id] as unknown as Record<string, number> | undefined)?.[kind] ?? 0;
  return v;
}

/** One week of savings from the paycheck (14 weeks a season). */
export function payday(lg: League) {
  const c = userCoachOf(lg);
  c.wallet = Math.round((c.wallet ?? 0) + lg.job.salary * COACH_LIFE.saveShare / 14);
  if (c.autoLife && lg.week === 13) autoLife(lg);
}

/** Auto helper: the agent books next-season boosts and buys the best-value upgrade, keeping a cushion. */
export function autoLife(lg: League): string[] {
  const c = userCoachOf(lg);
  const out: string[] = [];
  const cushion = () => (c.wallet ?? 0) - lg.job.salary * COACH_LIFE.autoCushion;
  for (const id of Object.keys(COACH_BOOSTS)) {
    if (c.boosts?.some(x => x.id === id && x.season === lg.season)) continue;
    if (boostCost(lg, id) <= cushion()) out.push(buyBoost(lg, id));
  }
  for (;;) {
    let best: [string, number, number] | null = null;
    for (const [cat, info] of Object.entries(COACH_ITEMS)) {
      const next = (c.items?.[cat] ?? -1) + 1;
      if (!info.tiers[next]) continue;
      const price = itemCost(lg, cat, next) - tradeIn(lg, cat, c);
      if (price > cushion()) continue;
      const t = info.tiers[next];
      const value = (t.prestige + (t.recruit ?? 0) * 60 + (t.donors ?? 0) * 40 + (t.security ?? 0) + (t.xp ?? 0) * 20) / Math.max(1, price);
      if (!best || value > best[2]) best = [cat, next, value];
    }
    if (!best) break;
    out.push(buyItem(lg, best[0], best[1]));
  }
  return out;
}

export function buyItem(lg: League, cat: string, tier: number): string {
  const c = userCoachOf(lg);
  const info = COACH_ITEMS[cat];
  if (!info || !info.tiers[tier]) return 'That item does not exist.';
  const cur = c.items?.[cat];
  if (cur != null && cur >= tier) return `You already have ${cur === tier ? 'that' : 'something better'}.`;
  const credit = tradeIn(lg, cat, c);
  const price = itemCost(lg, cat, tier) - credit;
  if ((c.wallet ?? 0) < price) return `You need ${fmtMoney(price)} and have ${fmtMoney(c.wallet ?? 0)}.`;
  c.wallet = (c.wallet ?? 0) - price;
  const gain = info.tiers[tier].prestige - (cur != null ? info.tiers[cur].prestige : 0);
  c.prestige = Math.min(100, c.prestige + gain);
  (c.items ??= {})[cat] = tier;
  lg.news.push({ season: lg.season, week: lg.week, text: `Coach ${c.last} made a big purchase: ${info.tiers[tier].name}.`, teamIds: [lg.userTeamId] });
  return `Bought: ${info.tiers[tier].name}${credit ? ` (trade-in ${fmtMoney(credit)})` : ''}. Coaching prestige ${gain >= 0 ? '+' : ''}${gain}.`;
}

export function buyBoost(lg: League, id: string): string {
  const c = userCoachOf(lg);
  const b = COACH_BOOSTS[id];
  if (!b) return 'That boost does not exist.';
  if (c.boosts?.some(x => x.id === id && x.season === lg.season)) return 'You already have that this season.';
  const price = boostCost(lg, id);
  if ((c.wallet ?? 0) < price) return `You need ${fmtMoney(price)} and have ${fmtMoney(c.wallet ?? 0)}.`;
  c.wallet = (c.wallet ?? 0) - price;
  c.boosts = [...(c.boosts ?? []).filter(x => x.season >= lg.season), { id, season: lg.season }];
  return `${b.name} booked for the ${lg.season} season.`;
}

/** Give personal money to the program: it goes into the school's bank, and boosters love it. */
export function donateToProgram(lg: League, amount: number): string {
  const c = userCoachOf(lg);
  amount = Math.min(Math.round(amount), c.wallet ?? 0);
  if (amount <= 0) return 'Nothing to give.';
  c.wallet = (c.wallet ?? 0) - amount;
  lg.finance.cash += amount;
  lg.finance.rev['Coach donation'] = (lg.finance.rev['Coach donation'] ?? 0) + amount;
  const share = amount / Math.max(1, lg.job.salary) * 10; // tenths of a salary
  const p = Math.floor(share * COACH_LIFE.donatePrestigePer10Pct);
  const s = Math.floor(share * COACH_LIFE.donateSecurityPer10Pct);
  c.prestige = Math.min(100, c.prestige + p);
  lg.job.security = Math.min(100, lg.job.security + s);
  lg.news.push({ season: lg.season, week: lg.week, text: `Coach ${c.last} donated ${fmtMoney(amount)} of personal money to the program.`, teamIds: [lg.userTeamId] });
  return `You gave ${fmtMoney(amount)} to the program.${p ? ` Coaching prestige +${p}.` : ''}${s ? ` Job security +${s}.` : ''}`;
}
