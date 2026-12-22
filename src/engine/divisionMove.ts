// Moving up a division: a school with a strong record over several seasons, good facilities and enough
// prestige can apply to join a conference in the division above. It pays an entry fee to the division
// and a fee to the conference, and the move happens when the next season starts.
// Computer schools move up too (no fees: they have no books to keep).

import { DIVISIONS, MOVE_DOWN, MOVE_UP } from '../data/balance';
import { clamp, type Rng } from './rng';
import { fmtMoney } from './team';
import type { Conference, League, Team } from './types';
import { hcSalary } from './program';
import { regionOf } from './recruiting';

export interface MoveCheck { label: string; ok: boolean; have: string; need: string }
export interface MoveStatus { target: number | null; checks: MoveCheck[]; ok: boolean; divisionFee: number; conferenceFee: number; conferences: Conference[] }

const facAvg = (t: Team) => { const v = Object.values(t.facilities); return v.reduce((a, b) => a + b, 0) / v.length; };

/** Seasons that count toward a move: the latest ones in the current division. */
function countingSeasons(lg: League, t: Team, years: number) {
  const rows = (lg.teamSeasons?.[t.id] ?? []).filter(r => r[0] > (t.movedUp ?? -Infinity));
  return rows.slice(-years);
}

/** How well a school fits a conference: the share of its schools in the same region (0-1). */
export const regionFit = (lg: League, t: Team, c: Conference) =>
  c.teamIds.filter(id => id !== t.id && regionOf(lg.teams[id - 1].state) === regionOf(t.state)).length / Math.max(1, c.teamIds.length);

/** The school in this conference that would trade places with a riser: the worst one in danger of dropping. */
export function swapPartner(lg: League, c: Conference): Team | null {
  return c.teamIds.map(id => lg.teams[id - 1]).map(t => ({ t, r: dropRisk(lg, t) })).filter(x => x.r.danger && !x.t.pendingMove)
    .sort((a, b) => a.r.pct - b.r.pct)[0]?.t ?? null;
}

/** Conferences in the division above that can take this school: ones with room, or ones with a losing school
 *  that would trade places with it. */
export function openConferences(lg: League, t: Team): Conference[] {
  const target = t.divisionId - 1;
  if (target < 1) return [];
  const pending = (c: Conference) => lg.teams.filter(x => x.pendingMove === c.id).length;
  return lg.conferences.filter(c => c.divisionId === target && (c.teamIds.length + pending(c) < MOVE_UP.maxConference || (!pending(c) && !!swapPartner(lg, c))))
    .sort((a, b) => regionFit(lg, t, b) - regionFit(lg, t, a));
}

/** Everything a school needs to move up, and whether it has it. */
export function moveStatus(lg: League, t: Team): MoveStatus {
  const target = t.divisionId - 1; // the division id above (1 is the top)
  if (target < 1) return { target: null, checks: [], ok: false, divisionFee: 0, conferenceFee: 0, conferences: [] };
  const r = MOVE_UP.rules[target - 1];
  const rows = countingSeasons(lg, t, r.years);
  const w = rows.reduce((a, x) => a + x[1], 0), l = rows.reduce((a, x) => a + x[2], 0);
  const pct = w + l ? w / (w + l) : 0;
  const titles = rows.filter(x => x[8]).length;
  const conferences = openConferences(lg, t);
  const divisionFee = Math.round(t.budget * r.divisionFee / 10_000) * 10_000;
  const conferenceFee = Math.round(t.budget * r.conferenceFee / 10_000) * 10_000;
  const checks: MoveCheck[] = [
    { label: `Seasons in ${DIVISIONS[t.divisionId - 1].name}`, ok: rows.length >= r.years, have: `${rows.length}`, need: `${r.years}` },
    { label: `Record over the last ${r.years} seasons`, ok: rows.length >= r.years && pct >= r.winPct, have: `${w}-${l} (${Math.round(pct * 100)}%)`, need: `${Math.round(r.winPct * 100)}% wins` },
    { label: 'Conference titles in those seasons', ok: titles >= r.titles, have: `${titles}`, need: `${r.titles}` },
    { label: 'School prestige', ok: t.prestige >= r.prestige, have: `${t.prestige}`, need: `${r.prestige}` },
    { label: 'Stadium level', ok: t.facilities.stadium >= r.stadium, have: `${t.facilities.stadium}`, need: `${r.stadium}` },
    { label: 'Average facility level', ok: facAvg(t) >= r.facilities, have: facAvg(t).toFixed(1), need: `${r.facilities}` },
    { label: 'A conference that can take you', ok: conferences.length > 0, have: conferences.length ? `${conferences.length} open` : 'none', need: `room, or a losing school to trade places` },
  ];
  if (t.id === lg.userTeamId) {
    const fees = divisionFee + conferenceFee;
    checks.push({ label: 'Money in the bank for the fees', ok: lg.finance.cash >= fees, have: fmtMoney(Math.max(0, lg.finance.cash)), need: fmtMoney(fees) });
  }
  return { target, checks, ok: checks.every(c => c.ok), divisionFee, conferenceFee, conferences };
}

/** The user's school applies to move up (offseason only). Fees are paid now; the move happens at the next season start. */
export function applyToMoveUp(lg: League, conferenceId: number): string {
  const t = lg.teams[lg.userTeamId - 1];
  if (lg.phase !== 'offseason') return 'You can apply in the offseason, after the season is over.';
  if (t.pendingMove) return 'You already applied. The move happens when the next season starts.';
  const st = moveStatus(lg, t);
  if (!st.target) return 'You are already in the top division.';
  if (!st.ok) return `Not yet: ${st.checks.filter(c => !c.ok).map(c => c.label.toLowerCase()).join(', ')}.`;
  const conf = st.conferences.find(c => c.id === conferenceId);
  if (!conf) return 'That conference has no room.';
  const div = DIVISIONS[st.target - 1].name;
  lg.finance.cash -= st.divisionFee + st.conferenceFee;
  lg.finance.exp[`${div} entry fee`] = (lg.finance.exp[`${div} entry fee`] ?? 0) + st.divisionFee;
  lg.finance.exp[`${conf.abbr} joining fee`] = (lg.finance.exp[`${conf.abbr} joining fee`] ?? 0) + st.conferenceFee;
  t.pendingMove = conf.id;
  t.savingForMove = false;
  lg.news.push({ season: lg.season, week: lg.week, text: `${t.school} were accepted into the ${conf.name} and move up to ${div} next season.`, teamIds: [t.id] });
  return `Accepted! You paid ${fmtMoney(st.divisionFee)} to ${div} and ${fmtMoney(st.conferenceFee)} to the ${conf.name}. You move up when the next season starts.`;
}

/** Take a school out of its conference and put it in the new one. */
function moveTeam(lg: League, t: Team, conf: Conference) {
  const old = lg.conferences[t.conferenceId - 1];
  old.teamIds = old.teamIds.filter(id => id !== t.id);
  conf.teamIds.push(t.id);
  t.conferenceId = conf.id;
  t.divisionId = conf.divisionId;
  t.movedUp = lg.season;
  delete t.pendingMove;
  const d = DIVISIONS[conf.divisionId - 1];
  const tierBudget = (d.tier === 1 ? 40 : d.tier === 2 ? 8 : 2) * (0.5 + t.prestige / 100) * 1e6;
  t.budget = Math.max(t.budget, Math.round(tierBudget * MOVE_UP.newcomerBudget / 10_000) * 10_000);
  const seats = d.tier === 1 ? 25000 + t.prestige * 800 : d.tier === 2 ? 6000 + t.prestige * 150 : 2000 + t.prestige * 80;
  t.stadiumCapacity = Math.max(t.stadiumCapacity, Math.round(seats * MOVE_UP.newcomerStadium / 500) * 500);
  t.prestige = clamp(t.prestige + MOVE_UP.prestigeBoost, 1, 100);
  delete t.depth;
  lg.news.push({ season: lg.season, week: 0, text: `${t.school} move up to ${d.name} and join the ${conf.name}.`, teamIds: [t.id] });
}

/** Is this school in danger of dropping a division? (it drops only by trading places with a school that earned a move up) */
export function dropRisk(lg: League, t: Team): { danger: boolean; pct: number; seasons: number } {
  const d = DIVISIONS[t.divisionId - 1];
  if (t.divisionId >= DIVISIONS.length) return { danger: false, pct: 1, seasons: 0 };
  const rows = countingSeasons(lg, t, MOVE_DOWN.years);
  const w = rows.reduce((a, x) => a + x[1], 0), l = rows.reduce((a, x) => a + x[2], 0);
  const pct = w + l ? w / (w + l) : 1;
  const danger = rows.length >= MOVE_DOWN.years && pct < MOVE_DOWN.winPct && t.prestige < (d.prestige as number[])[0] + MOVE_DOWN.prestigeMargin;
  return { danger, pct, seasons: rows.length };
}

/** Plain-words warning for your school, shown well before a drop. '' = safe. */
export function dropWarning(lg: League, t: Team): { level: '' | 'watch' | 'danger'; text: string } {
  if (t.divisionId >= DIVISIONS.length) return { level: '', text: '' };
  const d = DIVISIONS[t.divisionId - 1];
  const r = dropRisk(lg, t);
  const lowPrestige = t.prestige < (d.prestige as number[])[0] + MOVE_DOWN.prestigeMargin;
  const crowded = `You would trade places with a school from ${DIVISIONS[t.divisionId].name} if one earns a move up and picks your conference.`;
  const need = `Win more than ${Math.round(MOVE_DOWN.winPct * 100)}% of your games over ${MOVE_DOWN.years} seasons, or raise your prestige to ${(d.prestige as number[])[0] + MOVE_DOWN.prestigeMargin}, to be safe.`;
  if (r.danger) return { level: 'danger', text: `Your school could drop down a division when the next season starts. You won ${Math.round(r.pct * 100)}% over the last ${MOVE_DOWN.years} seasons. ${crowded} ${need}` };
  if (lowPrestige && r.seasons >= 2 && r.pct < MOVE_DOWN.winPct + 0.1) return { level: 'watch', text: `Warning: if this keeps up your school could drop a division. You've won ${Math.round(r.pct * 100)}% over the last ${r.seasons} season${r.seasons > 1 ? 's' : ''}. ${need}` };
  return { level: '', text: '' };
}

/** Two schools trade places: the riser takes the dropper's conference, the dropper takes the riser's. */
function swapTeams(lg: League, riser: Team, dropper: Team) {
  const up = lg.conferences[dropper.conferenceId - 1], down = lg.conferences[riser.conferenceId - 1];
  const d = DIVISIONS[down.divisionId - 1];
  moveTeam(lg, riser, up);
  up.teamIds = up.teamIds.filter(id => id !== dropper.id);
  down.teamIds.push(dropper.id);
  dropper.conferenceId = down.id;
  dropper.divisionId = down.divisionId;
  dropper.movedUp = lg.season;
  dropper.prestige = clamp(dropper.prestige - MOVE_DOWN.prestigeLoss, 1, 100);
  dropper.budget = Math.round((d.tier === 1 ? 40 : d.tier === 2 ? 8 : 2) * (0.5 + dropper.prestige / 100) * 1e6 / 10_000) * 10_000;
  delete dropper.depth;
  delete dropper.pendingMove;
  if (dropper.id === lg.userTeamId && lg.job) lg.job.salary = Math.min(lg.job.salary, hcSalary(dropper));
  lg.news.push({ season: lg.season, week: 0, text: `${dropper.school} drop down to ${d.name} and take ${riser.school}'s place in the ${down.name}.`, teamIds: [dropper.id, riser.id] });
}

/** Season start: the user's accepted move happens, and a few strong computer schools move up. */
export function runMoves(lg: League, rng: Rng) {
  const me = lg.teams[lg.userTeamId - 1];
  const moved: string[] = [];
  const done = new Set<number>();
  /** Move a riser into a conference: join if there's room, else trade places with its losing school. */
  const place = (t: Team, conf: Conference) => {
    // trade places with a losing school when there is one (keeps division sizes steady), else join if there's room
    const p0 = swapPartner(lg, conf);
    const partner = p0 && !done.has(p0.id) ? p0 : null;
    if (conf.teamIds.length >= MOVE_UP.maxConference && !partner) return false;
    if (partner) { swapTeams(lg, t, partner); done.add(partner.id); moved.push(partner.school); }
    else moveTeam(lg, t, conf);
    done.add(t.id); moved.push(t.school);
    return true;
  };
  if (me?.pendingMove) {
    const conf = lg.conferences[me.pendingMove - 1];
    if (!place(me, conf)) delete me.pendingMove;
    if (lg.job && me.divisionId === conf.divisionId) lg.job.salary = Math.max(lg.job.salary, hcSalary(me));
  }
  for (const target of [1, 2]) {
    let n = 0;
    const candidates = lg.teams
      .filter(t => t.id !== lg.userTeamId && t.divisionId === target + 1 && !done.has(t.id))
      .sort((a, b) => b.prestige - a.prestige);
    for (const t of candidates) {
      if (n >= MOVE_UP.cpuPerSeason) break;
      const st = moveStatus(lg, t);
      if (!st.ok || !rng.chance(MOVE_UP.cpuChance)) continue;
      // pick the conference that suits both schools best: a trade with a losing school when one fits,
      // judged by region for the riser and for the school that would drop into the riser's old conference
      const oldConf = lg.conferences[t.conferenceId - 1];
      const score = (c: Conference) => {
        const partner = swapPartner(lg, c);
        if (partner && !done.has(partner.id)) return 1 + regionFit(lg, t, c) + regionFit(lg, partner, oldConf);
        return c.teamIds.length < MOVE_UP.maxConference ? regionFit(lg, t, c) : -1;
      };
      const conf = [...st.conferences].sort((a, b) => score(b) - score(a))[0];
      if (!conf || score(conf) < 0) continue;
      if (!place(t, conf)) continue;
      n++;
    }
  }
  return moved;
}
