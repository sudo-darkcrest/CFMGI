import { useMemo } from 'react';
import { GAME_PLAN } from '../../data/balance';
import { CONCEPTS } from '../../data/playbook';
import { cleanPlan, isRunType, planConcepts, scoutReport, staffPlan, type UnitGrades } from '../../engine/gamePlan';
import { gamesOf } from '../../engine/schedule';
import { records, recText } from '../../engine/season';
import type { GamePlan, League } from '../../engine/types';
import { weatherText } from '../../engine/weather';
import { Face, Logo, Ovr, Section, Tip } from '../components/common';
import { TeamName, weekLabel } from '../components/Games';
import { useGame, useLeague } from '../store';

type Choice<K extends keyof GamePlan> = { v: GamePlan[K]; label: string; text: string };

const ATTACK: Choice<'attack'>[] = [
  { v: 'run', label: 'Run more', text: 'Your coordinator hands it off more often.' },
  { v: 'balanced', label: 'Balanced', text: 'Your normal mix of run and pass.' },
  { v: 'pass', label: 'Pass more', text: 'Your coordinator throws more often.' },
];
const FOCUS: Choice<'focus'>[] = [
  { v: 'run', label: 'Stop the run', text: 'Tougher against runs, weaker against passes.' },
  { v: 'balanced', label: 'Balanced', text: 'Ready for both, no edge and no weak spot.' },
  { v: 'pass', label: 'Stop the pass', text: 'Tougher against passes, weaker against runs.' },
  { v: 'blitz', label: 'Bring pressure', text: 'More blitzes: more sacks, more big plays given up.' },
];
const TEMPO: Choice<'tempo'>[] = [
  { v: 'slow', label: 'Slow it down', text: 'Fewer plays. Helps an underdog keep it close.' },
  { v: 'normal', label: 'Normal', text: 'Your usual pace.' },
  { v: 'fast', label: 'Hurry up', text: 'More plays and more points for both teams.' },
];
const FOURTH: Choice<'fourth'>[] = [
  { v: 'safe', label: 'Play it safe', text: 'Kick or punt unless you must go for it.' },
  { v: 'normal', label: 'Normal', text: 'Go for it when the odds are good.' },
  { v: 'bold', label: 'Be bold', text: `Go for it with ${GAME_PLAN.boldDist} yards or less from midfield on.` },
];
export const PLAN_LABEL = {
  attack: Object.fromEntries(ATTACK.map(c => [c.v, c.label])), focus: Object.fromEntries(FOCUS.map(c => [c.v, c.label])),
  tempo: Object.fromEntries(TEMPO.map(c => [c.v, c.label])), fourth: Object.fromEntries(FOURTH.map(c => [c.v, c.label])),
};

export function nextOpponent(lg: League) {
  const g = gamesOf(lg, lg.userTeamId).find(x => !x.played);
  return g && lg.phase !== 'offseason' ? { g, opp: g.home === lg.userTeamId ? g.away : g.home } : null;
}

export function GamePlanScreen() {
  const lg = useLeague();
  const { touch, showPlayer, showTeam, go, rev } = useGame();
  const next = nextOpponent(lg);
  const opp = next?.opp ?? 0;
  // grading every team in the division takes a moment, so only redo it when something changed
  const rep = useMemo(() => (opp ? scoutReport(lg, opp) : null), [lg, opp, lg.week, rev]);
  const staff = useMemo(() => (opp ? staffPlan(lg, lg.userTeamId, opp) : null), [lg, opp, lg.week, rev]);
  if (!next || !rep || !staff) {
    return <Section title="Game plan" className="max-w-3xl"><p className="text-sm text-slate-400">No game to plan for right now. The next opponent shows up here once your next game is set.</p></Section>;
  }
  const auto = !lg.gamePlan || lg.gamePlan.auto;
  const plan = auto ? staff : cleanPlan(lg, lg.gamePlan!.plan);
  const started = lg.live?.gameId === next.g.id;
  const locked = auto || started;
  const set = (p: Partial<GamePlan>) => touch(l => { l.gamePlan = { auto: false, plan: { ...plan, ...p } }; });
  const t = lg.teams[opp - 1];
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  const pick = <K extends 'attack' | 'focus' | 'tempo' | 'fourth'>(title: string, key: K, list: Choice<K>[]) => (
    <div>
      <div className="text-sm font-semibold text-slate-300 mb-1.5">{title}</div>
      <div className={`grid gap-2 grid-cols-1 sm:grid-cols-2 ${list.length === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`} role="group" aria-label={title}>
        {list.map(c => (
          <button key={c.v as string} disabled={locked} aria-pressed={plan[key] === c.v} onClick={() => set({ [key]: c.v } as Partial<GamePlan>)}
            className={`text-left rounded-lg border px-3 py-2 ${plan[key] === c.v ? 'border-accent bg-accent/10' : `border-line bg-panel2 ${locked ? 'opacity-50' : 'hover:border-accent'}`}`}>
            <div className="font-semibold text-sm">{c.label}{!auto && staff[key] === c.v && <span className="ml-2 text-[11px] text-emerald-300">staff pick</span>}</div>
            <div className="text-xs text-slate-400">{c.text}</div>
          </button>
        ))}
      </div>
    </div>
  );

  const toggle = (c: string) => set({ featured: plan.featured.includes(c) ? plan.featured.filter(x => x !== c) : [...plan.featured, c].slice(-GAME_PLAN.featuredMax) });
  const concepts = planConcepts(lg, lg.userTeamId).filter(c => CONCEPTS[c]);

  return (
    <div className="space-y-5 max-w-6xl">
      <Section title={`Scouting report · ${weekLabel(next.g.week)}`}>
        <div className="flex items-center gap-4 mb-4">
          <button onClick={() => showTeam(opp)} aria-label={`Open ${t.school}`}><Logo team={t} size={56} /></button>
          <div className="min-w-0">
            <div className="font-display text-2xl"><TeamName lg={lg} id={opp} /></div>
            <div className="text-sm text-slate-400">{recText(records(lg).get(opp)!)} · {t.offScheme} offense · {t.defScheme} defense</div>
            <div className="text-sm text-slate-300">{next.g.neutral ? 'Neutral site' : next.g.home === lg.userTeamId ? 'Home game' : 'Away game'} · Forecast: {weatherText(lg, next.g)}</div>
          </div>
        </div>
        <ul className="text-sm space-y-1 mb-4">{rep.tips.map(x => <li key={x} className="border-l-2 border-accent pl-3">{x}</li>)}</ul>
        <div className="grid md:grid-cols-2 gap-5">
          <div>
            <div className="text-sm font-semibold text-slate-300 mb-2"><Tip tip={`Rank among the ${rep.opp.of} teams in the division, from the players who would start today.`}>Matchups (rank in division)</Tip></div>
            <Match a="Your passing" b="Their pass defense" me={rep.me} opp={rep.opp} k1="passOff" k2="passDef" />
            <Match a="Your running" b="Their run defense" me={rep.me} opp={rep.opp} k1="runOff" k2="runDef" />
            <Match a="Your pass defense" b="Their passing" me={rep.me} opp={rep.opp} k1="passDef" k2="passOff" />
            <Match a="Your run defense" b="Their running" me={rep.me} opp={rep.opp} k1="runDef" k2="runOff" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-300 mb-2"><Tip tip="How often their coordinator usually calls a pass. The rest are runs.">How often they throw</Tip></div>
            <dl className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1.5 items-center text-sm">
              {([['1st down', rep.pass.first], ['3rd and short', rep.pass.short], ['3rd and long', rep.pass.long]] as const).map(([k, v]) => (
                <div key={k} className="contents"><dt className="text-slate-400">{k}</dt><dd className="h-2 rounded bg-slate-700 overflow-hidden"><div className="h-full bg-accent" style={{ width: pct(v) }} /></dd><dd className="tabular-nums text-right">{pct(v)}</dd></div>
              ))}
            </dl>
            <p className="text-sm text-slate-300 mt-3">Favorite defenses: {rep.calls.map(c => `${c.name} (${pct(c.share)})`).join(', ')}. They blitz on about {pct(rep.blitz)} of plays.</p>
            <p className="text-sm text-slate-300 mt-2">{rep.games ? `Per game: ${rep.passYds} passing and ${rep.runYds} rushing yards. They allow ${rep.allowedPass} passing and ${rep.allowedRun} rushing.` : 'They have not played yet this season.'}</p>
          </div>
        </div>
        <div className="text-sm font-semibold text-slate-300 mt-4 mb-2">Players to watch</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {rep.stars.map(p => (
            <button key={p.id} onClick={() => showPlayer(p.id)} className="flex items-center gap-2 bg-panel2 rounded-lg px-3 py-2 text-left hover:ring-1 hover:ring-accent">
              <Face kind="player" id={p.id} newFrom={lg.newFacesFrom} size={32} />
              <div className="flex-1 min-w-0"><div className="font-semibold text-sm truncate">{p.first} {p.last}</div><div className="text-xs text-slate-400">{p.pos} · {p.year}</div></div>
              <Ovr v={p.ovr} />
            </button>
          ))}
        </div>
      </Section>

      <Section title="Your game plan" right={
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={auto} disabled={started} onChange={e => { const v = e.target.checked; touch(l => { l.gamePlan = { auto: v, plan: { ...plan } }; }); }} />
          <Tip tip="Your staff studies each opponent and picks the plan every week.">Staff picks the plan</Tip>
        </label>
      }>
        <p className="text-sm text-slate-400 mb-4">
          {started ? <>This game has started, so its plan is locked. <button className="text-accent" onClick={() => go('live')}>Back to the game</button></>
            : auto ? 'Your staff picked this plan. Untick the box to make your own.'
              : 'Your plan stays the same each week until you change it. The other team brings a plan for you too.'}
        </p>
        <div className="space-y-4">
          {pick('Offense', 'attack', ATTACK)}
          {pick('Defense', 'focus', FOCUS)}
          {pick('Pace', 'tempo', TEMPO)}
          {pick('4th downs', 'fourth', FOURTH)}
          <div>
            <div className="text-sm font-semibold text-slate-300">Featured plays ({plan.featured.length} of {GAME_PLAN.featuredMax})</div>
            <p className="text-xs text-slate-400 mb-2">Practiced all week, so they work a little better and get called more. The edge wears off after about {GAME_PLAN.featuredFresh} calls each, once the defense catches on.</p>
            {([['Runs', true], ['Passes', false]] as const).map(([label, run]) => (
              <div key={label} className="flex flex-wrap items-center gap-1.5 mb-2" role="group" aria-label={`Featured ${label.toLowerCase()}`}>
                <span className="text-xs text-slate-400 w-14">{label}</span>
                {concepts.filter(c => isRunType(CONCEPTS[c].type) === run).map(c => {
                  const on = plan.featured.includes(c);
                  return <button key={c} disabled={locked} aria-pressed={on} title={CONCEPTS[c].desc} onClick={() => toggle(c)}
                    className={`px-2.5 py-1.5 rounded text-xs border ${on ? 'bg-accent text-black border-accent font-semibold' : `border-line text-slate-300 ${locked ? 'opacity-50' : 'hover:border-accent'}`}`}>{CONCEPTS[c].name}</button>;
                })}
              </div>
            ))}
          </div>
          {!locked && <button className="btn" onClick={() => set(staff)}>Copy my staff's plan</button>}
        </div>
      </Section>
    </div>
  );
}

function Match({ a, b, me, opp, k1, k2 }: { a: string; b: string; me: UnitGrades; opp: UnitGrades; k1: keyof UnitGrades['rank']; k2: keyof UnitGrades['rank'] }) {
  const gap = me.z[k1] - opp.z[k2];
  const [text, tone] = gap > 0.5 ? ['Edge: you', 'text-good'] : gap < -0.5 ? ['Edge: them', 'text-bad'] : ['Even', 'text-slate-400'];
  return (
    <div className="flex items-center gap-3 text-sm py-1.5 border-b border-line/50">
      <div className="flex-1 min-w-0">{a} <b>#{me.rank[k1]}</b> <span className="text-slate-400">vs {b.toLowerCase()}</span> <b>#{opp.rank[k2]}</b></div>
      <span className={`font-semibold whitespace-nowrap ${tone}`}>{text}</span>
    </div>
  );
}
