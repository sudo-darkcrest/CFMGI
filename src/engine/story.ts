// Story events: press conferences after your games and off-field player events. Each has 2-3 choices with
// real trade-offs. The first choice is the safe one: the auto helper (or an unanswered event) takes it.

import { STORY } from '../data/balance';
import type { Rng } from './rng';
import { rankOf } from './season';
import { rosterOf } from './team';
import type { Game, League, Player, StoryEvent, StoryFx, StoryState } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export function story(lg: League): StoryState {
  return (lg.story ??= { pending: [], mood: 0, nextId: 1, log: [] });
}
const nm = (p: Player) => `${p.pos} ${p.first} ${p.last}`;
const money = (n: number) => `$${n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1000) + 'K'}`;

/** Game-day rating points from team mood (your team only). */
export const moodEdge = (lg: League, teamId: number) => (teamId === lg.userTeamId && lg.story ? lg.story.mood * STORY.moodPoints : 0);
/** Extra recruiting points share from a story boost. */
export const storyRecruit = (lg: League) => (lg.story?.recruit && lg.story.recruit.until >= lg.week ? lg.story.recruit.pct : 0);

/* ---------------- effects ---------------- */

function apply(lg: League, rng: Rng, fx: StoryFx[], out: string[]) {
  const st = story(lg);
  for (const f of fx) {
    switch (f.k) {
      case 'mood': st.mood = clamp(st.mood + f.v, -STORY.maxMood, STORY.maxMood); break;
      case 'security': lg.job.security = clamp(lg.job.security + f.v, 0, 100); break;
      case 'recruit': st.recruit = { pct: f.v, until: lg.week + (f.n ?? 3) }; break;
      case 'cash':
        lg.finance.cash += f.v;
        if (f.v > 0) lg.finance.rev['Gifts and events'] = (lg.finance.rev['Gifts and events'] ?? 0) + f.v;
        else lg.finance.exp['Team services'] = (lg.finance.exp['Team services'] ?? 0) - f.v;
        break;
      case 'suspend': { const p = f.pid ? lg.players[f.pid] : undefined; if (p) p.injury = { type: 'Suspended', weeks: Math.max(p.injury?.weeks ?? 0, f.n ?? 1) }; break; }
      case 'morale': { const p = f.pid ? lg.players[f.pid] : undefined; if (p) p.morale = clamp(p.morale + f.v, 1, 99); break; }
      case 'stake': (st.stakes ??= []).push({ team: f.team!, v: f.v }); break;
      case 'risk': if (rng.chance(f.v)) { if (f.text) out.push(f.text); apply(lg, rng, f.then ?? [], out); } break;
    }
  }
}

/** Answer an event. Returns the news line. */
export function answerStory(lg: League, rng: Rng, id: number, choice: number, byStaff = false): string {
  const st = story(lg);
  const ev = st.pending.find(e => e.id === id);
  if (!ev) return 'That has already been answered.';
  const o = ev.options[choice] ?? ev.options[0];
  st.pending = st.pending.filter(e => e !== ev);
  const extra: string[] = [];
  apply(lg, rng, o.fx, extra);
  const text = `${ev.title}: ${byStaff ? 'your staff chose' : 'you chose'} "${o.label}". ${extra.join(' ')}`.trim();
  st.log.push({ season: lg.season, week: lg.week, text });
  if (st.log.length > 60) st.log.splice(0, st.log.length - 60);
  lg.news.push({ season: lg.season, week: lg.week, text, teamIds: [lg.userTeamId] });
  return text;
}

/** Before the week's games: anything still unanswered gets the safe choice. */
export function resolvePending(lg: League, rng: Rng): string[] {
  const st = story(lg);
  return [...st.pending].map(e => answerStory(lg, rng, e.id, 0, true));
}

/* ---------------- making events ---------------- */

function press(lg: League, rng: Rng, g: Game): Omit<StoryEvent, 'id' | 'season' | 'week' | 'kind'> | null {
  const me = lg.userTeamId;
  const home = g.home === me;
  const us = home ? g.home_box!.pts : g.away_box!.pts, them = home ? g.away_box!.pts : g.home_box!.pts;
  const opp = lg.teams[(home ? g.away : g.home) - 1];
  const t = lg.teams[me - 1];
  const next = lg.games.find(x => !x.played && x.week > g.week && (x.home === me || x.away === me));
  const nextOpp = next ? lg.teams[(next.home === me ? next.away : next.home) - 1] : null;
  const star = [...rosterOf(lg, t)].filter(p => !p.injury).sort((a, b) => b.ovr - a.ovr)[0];
  const opts: (() => ReturnType<typeof press>)[] = [];
  if (us < them) opts.push(() => ({
    title: 'Press conference', text: `Reporters ask about the ${them}-${us} loss to ${opp.school}. What do you say?`,
    options: [
      { label: 'Take the blame myself', effect: 'Players rally around you: mood +1, job security +1.', fx: [{ k: 'mood', v: 1 }, { k: 'security', v: 1 }] },
      { label: 'The players have to play better', effect: 'Fans like the honesty (job security +3), but the locker room sulks (mood -2).', fx: [{ k: 'security', v: 3 }, { k: 'mood', v: -2 }] },
      { label: 'Blame the officials', effect: 'The team feels backed (mood +2), but the conference fines the school $25K and fans roll their eyes (job security -2).', fx: [{ k: 'mood', v: 2 }, { k: 'cash', v: -25_000 }, { k: 'security', v: -2 }] },
    ],
  }));
  if (us - them >= 17) opts.push(() => ({
    title: 'Press conference', text: `After the ${us}-${them} win over ${opp.school}, a reporter asks: is ${t.school} the team to beat?`,
    options: [
      { label: 'One game at a time', effect: 'Keeps the team hungry: mood +1.', fx: [{ k: 'mood', v: 1 }] },
      { label: "Yes, we're the team to beat", effect: 'Recruits notice (+15% recruiting points for 4 weeks), but the team gets comfortable (mood -1).', fx: [{ k: 'recruit', v: 0.15, n: 4 }, { k: 'mood', v: -1 }] },
      ...(star ? [{ label: `Praise ${star.first} ${star.last} by name`, effect: `${star.first}'s morale +12, the rest feel overlooked (mood -1), recruits notice (+8% points for 3 weeks).`, fx: [{ k: 'morale', v: 12, pid: star.id }, { k: 'mood', v: -1 }, { k: 'recruit', v: 0.08, n: 3 }] as StoryFx[] }] : []),
    ],
  }));
  if (nextOpp && t.rivals.includes(nextOpp.id)) opts.push(() => ({
    title: 'Rivalry week', text: `Next up is ${nextOpp.school}, your rival. A reporter asks what you think of them.`,
    options: [
      { label: 'Show them respect', effect: 'No bulletin board material: mood +1.', fx: [{ k: 'mood', v: 1 }] },
      { label: 'Talk trash', effect: 'Fans love it (mood +2). Win and job security +5; lose and -5.', fx: [{ k: 'mood', v: 2 }, { k: 'stake', v: 5, team: nextOpp.id }] },
    ],
  }));
  if (nextOpp && (rankOf(lg, nextOpp.id) ?? 99) <= 10) opts.push(() => ({
    title: 'Press conference', text: `Next week is No. ${rankOf(lg, nextOpp.id)} ${nextOpp.school}. Can your team pull the upset?`,
    options: [
      { label: "We'll be ready", effect: 'Calm and confident: mood +1.', fx: [{ k: 'mood', v: 1 }] },
      { label: 'Guarantee a win', effect: 'Fires the team up (mood +2). Win and job security +8 and +10% recruiting points; lose and job security -6.', fx: [{ k: 'mood', v: 2 }, { k: 'stake', v: 7, team: nextOpp.id }] },
    ],
  }));
  if (lg.job.security < 45) opts.push(() => ({
    title: 'Hot seat', text: `With job security at ${lg.job.security}, a reporter asks if you're worried about your job.`,
    options: [
      { label: 'Focus on my players', effect: 'The team respects it: mood +1.', fx: [{ k: 'mood', v: 1 }] },
      { label: 'Ask the fans for patience', effect: 'Buys time (job security +3), but recruits worry (-10% recruiting points for 3 weeks).', fx: [{ k: 'security', v: 3 }, { k: 'recruit', v: -0.1, n: 3 }] },
      ...(nextOpp ? [{ label: 'Promise a win next week', effect: `Win against ${nextOpp.school} and job security +6; lose and -6.`, fx: [{ k: 'stake', v: 6, team: nextOpp.id }] as StoryFx[] }] : []),
    ],
  }));
  if (!opts.length) return null;
  return rng.pick(opts)();
}

function playerEvent(lg: League, rng: Rng): Omit<StoryEvent, 'id' | 'season' | 'week' | 'kind'> | null {
  const t = lg.teams[lg.userTeamId - 1];
  const roster = rosterOf(lg, t).filter(p => !p.injury);
  if (roster.length < 30) return null;
  const sorted = [...roster].sort((a, b) => b.ovr - a.ovr);
  const starter = rng.pick(sorted.slice(0, 22));
  const anyone = rng.pick(roster);
  const tutor = Math.round(t.budget * STORY.tutorCost / 1000) * 1000;
  const gift = Math.round(t.budget * STORY.boosterGift / 1000) * 1000;
  const list: (() => ReturnType<typeof playerEvent>)[] = [
    () => ({ title: 'Grades', text: `${nm(anyone)} is failing two classes and could become ineligible.`,
      options: [
        { label: `Hire tutors (${money(tutor)})`, effect: 'He stays eligible.', fx: [{ k: 'cash', v: -tutor }] },
        { label: 'Sit him one game to study', effect: 'Out 1 week. The athletic director approves (job security +1).', fx: [{ k: 'suspend', v: 0, n: 1, pid: anyone.id }, { k: 'security', v: 1 }] },
        { label: 'Look the other way', effect: 'Free, but a 35% chance he is ruled ineligible for 3 weeks and the school is embarrassed (job security -3).', fx: [{ k: 'risk', v: 0.35, text: `${anyone.first} ${anyone.last} was ruled academically ineligible for 3 weeks.`, then: [{ k: 'suspend', v: 0, n: 3, pid: anyone.id }, { k: 'security', v: -3 }] }] },
      ] }),
    () => ({ title: 'Off-field trouble', text: `${nm(starter)} was cited by police after a fight at an off-campus party.`,
      options: [
        { label: 'Suspend him two games', effect: 'Out 2 weeks. Shows discipline (job security +2).', fx: [{ k: 'suspend', v: 0, n: 2, pid: starter.id }, { k: 'security', v: 2 }] },
        { label: 'Handle it internally', effect: 'He keeps playing and the team appreciates it (mood +1), but fans and media are not happy (job security -4).', fx: [{ k: 'mood', v: 1 }, { k: 'security', v: -4 }] },
        { label: 'Suspend him for the season', effect: 'Out for the season. A strong message (job security +4, mood -1).', fx: [{ k: 'suspend', v: 0, n: 20, pid: starter.id }, { k: 'security', v: 4 }, { k: 'mood', v: -1 }] },
      ] }),
    () => ({ title: 'Community hero', text: `${nm(anyone)} has been reading to kids at the children's hospital every week. A TV station wants a story.`,
      options: [
        { label: 'Promote it with the media', effect: 'Great press: +10% recruiting points for 4 weeks, his morale +5.', fx: [{ k: 'recruit', v: 0.1, n: 4 }, { k: 'morale', v: 5, pid: anyone.id }] },
        { label: 'Keep it low-key, as he asked', effect: 'He appreciates it: morale +12, mood +1.', fx: [{ k: 'morale', v: 12, pid: anyone.id }, { k: 'mood', v: 1 }] },
      ] }),
    () => ({ title: 'Homesick', text: `${nm(starter)} is homesick and has been quiet in meetings. Teammates think he may enter the transfer portal.`,
      options: [
        { label: 'Meet with him and his family', effect: 'His morale +15.', fx: [{ k: 'morale', v: 15, pid: starter.id }] },
        { label: 'Promise him a bigger role', effect: 'His morale +25, but others grumble (mood -1).', fx: [{ k: 'morale', v: 25, pid: starter.id }, { k: 'mood', v: -1 }] },
        { label: 'Tell him to tough it out', effect: 'His morale -15 (more likely to transfer); the team respects toughness (mood +1).', fx: [{ k: 'morale', v: -15, pid: starter.id }, { k: 'mood', v: 1 }] },
      ] }),
    () => ({ title: 'Endorsement offer', text: `A local car dealer wants ${nm(sorted[0])} in TV commercials during the season.`,
      options: [
        { label: 'Let him do it', effect: 'His morale +10, small distraction (mood -1).', fx: [{ k: 'morale', v: 10, pid: sorted[0].id }, { k: 'mood', v: -1 }] },
        { label: 'Ask him to wait until the season ends', effect: 'Focus stays on football (mood +1), his morale -8.', fx: [{ k: 'mood', v: 1 }, { k: 'morale', v: -8, pid: sorted[0].id }] },
      ] }),
    () => ({ title: 'Booster offer', text: `A big booster offers ${money(gift)} for the program, if you name his nephew a team captain.`,
      options: [
        { label: 'Politely decline', effect: 'Nothing changes.', fx: [] },
        { label: 'Take the money', effect: `Program gets ${money(gift)}, the locker room hates it (mood -2), and a 25% chance it leaks (job security -6).`, fx: [{ k: 'cash', v: gift }, { k: 'mood', v: -2 }, { k: 'risk', v: 0.25, text: 'The booster deal leaked to the press.', then: [{ k: 'security', v: -6 }] }] },
      ] }),
    () => { const b = rng.pick(roster.filter(p => p.id !== starter.id)); return { title: 'Practice fight', text: `${nm(starter)} and ${nm(b)} got into a fight at practice.`,
      options: [
        { label: 'Extra conditioning for both', effect: 'Settles it: mood +1, both lose 5 morale.', fx: [{ k: 'mood', v: 1 }, { k: 'morale', v: -5, pid: starter.id }, { k: 'morale', v: -5, pid: b.id }] },
        { label: 'Suspend both one game', effect: 'Both out 1 week. Discipline (job security +1, mood +1).', fx: [{ k: 'suspend', v: 0, n: 1, pid: starter.id }, { k: 'suspend', v: 0, n: 1, pid: b.id }, { k: 'security', v: 1 }, { k: 'mood', v: 1 }] },
        { label: 'Let them sort it out', effect: 'Nothing now, but the team splits (mood -2).', fx: [{ k: 'mood', v: -2 }] },
      ] }; },
  ];
  return rng.pick(list)();
}

/** After the week's games: settle stakes, fade the mood, and maybe start new events. Returns headline lines. */
export function storyWeek(lg: League, rng: Rng, games: Game[]): string[] {
  const st = story(lg);
  const out: string[] = [];
  const me = lg.userTeamId;
  const g = games.find(x => x.played && (x.home === me || x.away === me));
  // the mood fades a step toward calm each week
  st.mood = st.mood > 0 ? st.mood - 1 : st.mood < 0 ? st.mood + 1 : 0;
  if (g && st.stakes?.length) {
    const opp = g.home === me ? g.away : g.home;
    const won = (g.home === me) === (g.home_box!.pts > g.away_box!.pts);
    for (const s of st.stakes.filter(x => x.team === opp)) {
      apply(lg, rng, [{ k: 'security', v: won ? s.v + (s.v >= 7 ? 1 : 0) : -s.v + (s.v >= 7 ? 1 : 0) }, ...(won && s.v >= 7 ? [{ k: 'recruit', v: 0.1, n: 3 } as StoryFx] : [])], out);
      out.push(won ? `You backed up your words against ${lg.teams[opp - 1].school}: job security up.` : `Your words came back to bite you against ${lg.teams[opp - 1].school}: job security down.`);
    }
    st.stakes = st.stakes.filter(x => x.team !== opp);
  }
  if (lg.phase !== 'regular' || lg.week > 13) return out;
  const make = (kind: 'press' | 'player', e: ReturnType<typeof press>) => {
    if (!e) return;
    const ev: StoryEvent = { id: st.nextId++, season: lg.season, week: lg.week, kind, ...e };
    st.pending.push(ev);
    if (st.auto) out.push(answerStory(lg, rng, ev.id, 0, true));
    else out.push(`${ev.title}: ${ev.text} (answer on the Dashboard)`);
  };
  if (g && rng.chance(STORY.pressChance)) make('press', press(lg, rng, g));
  if (rng.chance(STORY.playerChance)) make('player', playerEvent(lg, rng));
  return out;
}

/** A new season: clear what's left over. */
export function storySeasonStart(lg: League) {
  const st = story(lg);
  st.pending = []; st.mood = 0; st.recruit = undefined; st.stakes = [];
}
