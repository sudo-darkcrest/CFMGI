import { useEffect, useMemo, useRef, useState } from 'react';
import { weatherFor, weatherText } from '../../engine/weather';
import { playSound } from '../sound';
import { CONCEPTS, DEF_CALLS, defCallOf, playOf } from '../../data/playbook';
import { teamBook } from '../../engine/customPlays';
import { aiDefense, aiOffense, downText, gameOf, margin, needsUserCall, spotText } from '../../engine/pbp';
import { makeRng } from '../../engine/rng';
import type { League, LiveGame, PlayLog, Game, LeagueSettings } from '../../engine/types';
import { trophyGame } from '../../engine/rivalry';
import { Logo, rivalryUrl, sceneUrl } from '../components/common';
import { FieldReplay, replayMs } from '../components/Field';
import { useGame, useLeague } from '../store';
import { proGameLeague } from '../../engine/proLive';
import { proLogoUrl } from './ProLeagueScreen';

const clockText = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
const quarterText = (q: number) => (q <= 4 ? `Q${q}` : q === 5 ? 'OT' : `${q - 4}OT`);

/** The stadium picture behind the scoreboard: snow when it snows, otherwise day or night. */
function gameScene(lg: League, g: Game): 'day' | 'night' | 'snow' {
  if (weatherFor(lg, g).kind === 'snow') return 'snow';
  return (g.home * 31 + g.away * 17 + g.week) % 2 ? 'night' : 'day';
}

function Scoreboard({ lg, live }: { lg: League; live: LiveGame }) {
  const g = gameOf(lg, live);
  const side = (id: number, pts: number, tos: number) => {
    const t = lg.teams[id - 1];
    return (
      <div className={`flex items-center gap-3 ${id === g.home ? 'flex-row-reverse text-right' : ''}`}>
        <Logo team={t} size={44} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{t.school} {live.poss === id && live.phase !== 'over' && <span title="Has the ball">🏈</span>}</div>
          <div className="text-xs text-slate-400">{'●'.repeat(tos)}{'○'.repeat(Math.max(0, 3 - tos))} timeouts</div>
        </div>
        <div className="font-display text-4xl w-14 text-center">{pts}</div>
      </div>
    );
  };
  const trophy = trophyGame(lg, g);
  const situation = live.phase === 'over' ? 'FINAL' + (live.q > 4 ? ` (${quarterText(live.q)})` : '')
    : live.phase === 'kickoff' ? 'Kickoff' : live.phase === 'pat' ? (live.q >= 7 ? 'Two-point shootout' : 'Extra point') : `${downText(live.down, live.dist, live.yl)} at ${spotText(lg, g, live.poss, live.yl)}`;
  return (
    <div className="panel p-3 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3"
      style={{ background: `linear-gradient(rgba(11,18,32,0.72), rgba(11,18,32,0.85)), url(${sceneUrl(gameScene(lg, g))}) center 40% / cover` }}>
      {side(g.away, live.away_box.pts, live.timeouts[1])}
      <div className="text-center px-4">
        <div className="font-display text-2xl">{live.phase === 'over' ? 'FINAL' : `${quarterText(live.q)} ${live.q <= 4 ? clockText(live.clock) : ''}`}</div>
        <div className="text-sm text-accent whitespace-nowrap">{live.phase === 'over' ? (live.q > 4 ? quarterText(live.q) : '') : situation}</div>
        <div className="text-xs text-slate-300 mt-0.5">{weatherText(lg, g)}</div>
        {trophy && <div className="text-xs text-slate-200 mt-1 flex items-center justify-center gap-1.5"><img src={rivalryUrl(trophy.art)} alt="" width={28} height={28} />For {trophy.name}</div>}
      </div>
      {side(g.home, live.home_box.pts, live.timeouts[0])}
    </div>
  );
}

function OffensePanel({ lg, live }: { lg: League; live: LiveGame }) {
  const { callPlay } = useGame();
  const team = lg.teams[live.poss - 1];
  const book = useMemo(() => teamBook(lg, team), [lg, team, lg.customPlays.length]);
  const formations = [...new Set(book.map(p => p.formation))];
  const [form, setForm] = useState(formations[0]);
  const suggestion = useMemo(() => aiOffense(lg, live, makeRng(live.rngState ^ 0x5bd1e995)), [lg, live, live.rngState]);
  const fgDist = 117 - live.yl;
  const name = (id: string) => (id === 'PUNT' ? 'Punt' : id === 'FG' ? `Field goal (${fgDist} yds)` : id === 'KNEEL' ? 'Take a knee' : id === 'XP' ? 'Kick extra point' : id === 'TWO' ? 'Go for two' : `${playOf(id).formation}: ${CONCEPTS[playOf(id).concept].name}`);
  if (live.phase === 'pat') {
    const forced = live.q >= 6;
    return (
      <div className="space-y-3">
        <div className="text-sm text-slate-300">Touchdown! {forced ? 'Overtime rules: you must go for two.' : 'Kick the extra point or go for two?'}</div>
        <div className="flex flex-wrap gap-2">
          {!forced && <button className={`btn ${suggestion === 'XP' ? 'btn-primary' : ''}`} onClick={() => callPlay({ off: 'XP' })}>Kick extra point</button>}
          <button className={`btn ${suggestion === 'TWO' ? 'btn-primary' : ''}`} onClick={() => callPlay({ off: 'TWO' })}>Go for two</button>
        </div>
        <div className="text-xs text-slate-500">Highlighted = your coordinator's pick.</div>
      </div>
    );
  }
  const specials = [...(live.down === 4 ? ['PUNT'] : []), ...(fgDist <= 62 && (live.down === 4 || live.clock <= 30) ? ['FG'] : []), ...(live.q === 4 && margin(lg, live, live.poss) > 0 ? ['KNEEL'] : [])];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-300">Coordinator suggests:</span>
        <button className="btn btn-primary" onClick={() => callPlay({ off: suggestion })}>{name(suggestion)} ▸</button>
        {specials.filter(s => s !== suggestion).map(s => <button key={s} className="btn" onClick={() => callPlay({ off: s })}>{name(s)}</button>)}
      </div>
      <div className="flex flex-wrap gap-1">
        {formations.map(f => <button key={f} className={`px-2.5 py-1 rounded text-xs border ${f === form ? 'bg-accent text-black border-accent' : 'border-line text-slate-300'}`} onClick={() => setForm(f)}>{f}</button>)}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {book.filter(p => p.formation === form).map(p => {
          const c = CONCEPTS[p.concept];
          return (
            <button key={p.id} title={c.desc} onClick={() => callPlay({ off: p.id })}
              className={`text-left rounded-lg border px-2.5 py-2 hover:border-accent ${p.id === suggestion ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
              <div className="text-sm font-semibold">{c.name}{live.plans?.[live.poss]?.featured.includes(p.concept) && <span className="ml-1.5 text-[10px] uppercase text-accent" title="In your game plan: practiced this week">Featured</span>}</div>
              <div className="text-[11px] text-slate-400">{TYPE_LABEL[c.type]}{c.depth > 0 ? ` · ${c.depth} yds` : ''}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  run_in: 'Inside run', run_out: 'Outside run', option: 'Option', screen: 'Screen', quick: 'Quick pass', short: 'Short pass',
  medium: 'Medium pass', deep: 'Deep shot', pa_short: 'Play-action', pa_deep: 'Play-action deep',
};

function DefensePanel({ lg, live }: { lg: League; live: LiveGame }) {
  const { callPlay } = useGame();
  const suggestion = useMemo(() => aiDefense(lg, live, makeRng(live.rngState ^ 0x27d4eb2f)), [lg, live, live.rngState]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-300">Coordinator suggests:</span>
        <button className="btn btn-primary" onClick={() => callPlay({ def: suggestion })}>{defCallOf(suggestion).name} ▸</button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DEF_CALLS.map(d => (
          <button key={d.id} title={d.desc} onClick={() => callPlay({ def: d.id })}
            className={`text-left rounded-lg border px-2.5 py-2 hover:border-accent ${d.id === suggestion ? 'border-accent bg-accent/10' : 'border-line bg-panel2'}`}>
            <div className="text-sm font-semibold">{d.name}</div>
            <div className="text-[11px] text-slate-400">{d.rushers} rush · {d.deep} deep · {d.coverage}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

const MODES: [LeagueSettings['gameMode'], string, string][] = [
  ['quick', 'Auto play', 'The coordinators call every play; you watch'],
  ['key', 'Key moments', 'You call third downs, the red zone and the end of each half'],
  ['full', 'Full control', 'You call every play on offense and defense'],
];
const SPEEDS = [0.5, 1, 2, 4];

/** Mode and speed buttons under the field. */
function GameControls({ mode, speed, paused, over, setMode, setSpeed, setPaused, simToEnd }: {
  mode: string; speed: number; paused: boolean; over: boolean;
  setMode(m: LeagueSettings['gameMode']): void; setSpeed(s: number): void; setPaused(p: boolean): void; simToEnd(): void;
}) {
  if (over) return null;
  return (
    <div className="panel p-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex items-center gap-1" role="group" aria-label="Game mode">
        <span className="text-xs text-slate-400 mr-1">Mode</span>
        {MODES.map(([m, label, tip]) => (
          <button key={m} title={tip} className={`btn text-sm px-2.5! py-1! ${mode === m ? 'btn-primary' : ''}`} onClick={() => setMode(m)}>{label}</button>
        ))}
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Game speed">
        <span className="text-xs text-slate-400 mr-1">Speed</span>
        {SPEEDS.map(s => (
          <button key={s} className={`btn text-sm px-2.5! py-1! ${speed === s ? 'btn-primary' : ''}`} onClick={() => setSpeed(s)}>{s === 0.5 ? '½×' : `${s}×`}</button>
        ))}
      </div>
      <div className="flex items-center gap-2 ml-auto">
        <button className="btn text-sm px-2.5! py-1!" onClick={() => setPaused(!paused)}>{paused ? '▶ Resume' : '⏸ Pause'}</button>
        <button className="btn text-sm px-2.5! py-1!" onClick={simToEnd} title="Let the coordinators finish the game right now">Sim to the end</button>
      </div>
    </div>
  );
}

function LogRow({ p, lg, onClick, active }: { p: PlayLog; lg: League; onClick: () => void; active: boolean }) {
  const t = lg.teams[p.off - 1];
  const mine = p.off === lg.userTeamId;
  return (
    <button onClick={onClick} className={`w-full text-left px-3 py-2 border-b border-line/60 hover:bg-panel2 ${active ? 'bg-panel2' : ''} ${p.big ? 'border-l-4 border-l-accent' : 'border-l-4 border-l-transparent'}`}>
      <div className="flex gap-2 text-[11px] text-slate-400">
        <span>{quarterText(p.q)} {p.q <= 4 ? clockText(p.clock) : ''}</span>
        <span className={mine ? 'text-accent' : ''}>{t.abbr}</span>
        {p.down > 0 && <span>{downText(p.down, p.dist, p.yl)}</span>}
        <span className="ml-auto">{p.score[1]}-{p.score[0]}</span>
      </div>
      <div className="text-sm">{p.text}</div>
      {p.why && <div className="text-xs text-slate-400 italic">Why: {p.why}</div>}
    </button>
  );
}

/** the play shown on the field: the newest one that isn't a kickoff */
const onField = (live: LiveGame): PlayLog | null => [...live.log].reverse().find(p => p.call || p.kind !== 'kickoff') ?? live.log[live.log.length - 1] ?? null;

export function LiveGameScreen() {
  const real = useLeague();
  // a pro game runs in its own stand-in league (both teams built for the game engine)
  const lg = real.proCareer?.live ? proGameLeague(real, proLogoUrl) ?? real : real;
  const isPro = lg !== real;
  const { autoPlay, finishLive, replayIndex, showReplay, go, playOne, touch } = useGame();
  const live = lg.live;
  const [paused, setPaused] = useState(false);
  const speed = lg.settings.gameSpeed ?? 1;
  const liveMode = lg.settings.gameMode === 'instant' ? 'quick' : (lg.settings.gameMode ?? 'key');
  const waiting = live ? needsUserCall(lg, live, liveMode) : null;
  const watched = useRef<PlayLog | null>(null);
  // auto play: when no call is needed from you, the next snap starts once this one has been shown
  useEffect(() => {
    if (!live || live.phase === 'over' || paused || waiting || replayIndex !== null) return;
    // a kickoff that isn't shown on the field needs only a short beat
    const now = onField(live), wait = !now ? 400 : (now === watched.current ? 900 / speed : replayMs(now, speed) + 700 / speed);
    const id = window.setTimeout(() => { watched.current = now; playOne(); }, wait);
    return () => window.clearTimeout(id);
  }, [live, live?.log.length, live?.phase, paused, waiting, replayIndex, speed, playOne]);
  const heard = useRef(live?.log.length ?? 0);
  const logLen = live?.log.length ?? 0;
  useEffect(() => {
    if (!live || !lg.settings.sound) { heard.current = logLen; return; }
    const fresh = live.log.slice(heard.current);
    heard.current = logLen;
    if (!fresh.length || fresh.length > 6) return; // no noise for long auto-sims
    const p = fresh[fresh.length - 1];
    const mine = p.off === lg.userTeamId;
    if (p.result === 'td') playSound(mine ? 'cheer' : 'groan');
    else if (p.result === 'int' || p.result === 'fumble' || p.result === 'downs') playSound(mine ? 'groan' : 'cheer');
    else playSound('whistle');
  }, [logLen, live, lg]);
  if (!live) {
    return (
      <div className="panel p-6 text-center space-y-3">
        <div>No game in progress.</div>
        <button className="btn" onClick={() => go('dashboard')}>Back to the office</button>
      </div>
    );
  }
  const mode = liveMode;
  const who = waiting;
  const shown = replayIndex !== null ? live.log[replayIndex] : onField(live);
  const latest = live.log[live.log.length - 1];
  const recent = live.log.map((p, i) => ({ p, i })).reverse().slice(0, 120);
  return (
    <div className="space-y-4 max-w-6xl">
      <Scoreboard lg={lg} live={live} />
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4">
        <div className="space-y-4 min-w-0">
          <FieldReplay lg={lg} play={shown} speed={speed} />
          <GameControls mode={mode} speed={speed} paused={paused} setPaused={setPaused} over={live.phase === 'over'}
            setMode={m => touch(l => { l.settings.gameMode = m; })} setSpeed={x => touch(l => { l.settings.gameSpeed = x; })} simToEnd={() => autoPlay(true)} />
          {shown?.why && <div className="text-sm text-slate-300"><span className="text-accent font-semibold">Why it {shown.yards >= 4 || shown.result === 'td' || shown.result === 'first' ? 'worked' : 'happened'}:</span> {shown.why}</div>}
          {latest && replayIndex === null && <div className="text-sm"><span className="text-slate-400">Last play:</span> {latest.text}</div>}
          <div className="panel p-4">
            {live.phase === 'over' ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="font-display text-xl">Final: {margin(lg, live, lg.userTeamId) > 0 ? 'You win!' : 'You lose.'}</div>
                <button className="btn btn-primary" onClick={() => finishLive()}>{isPro && real.proCareer?.live?.round ? 'Finish game ▸' : 'Finish game and play the rest of the week ▸'}</button>
              </div>
            ) : who === 'offense' ? (
              <><div className="font-display text-lg mb-2">Your call: offense</div><OffensePanel lg={lg} live={live} /></>
            ) : who === 'defense' ? (
              <><div className="font-display text-lg mb-2">Your call: defense</div><DefensePanel lg={lg} live={live} /></>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-slate-300">{paused ? 'Paused.' : mode === 'key' ? 'The coordinators are calling plays until the next key moment.' : 'The coordinators are calling every play. Sit back and watch.'}</span>
                {paused ? <button className="btn btn-primary" onClick={() => setPaused(false)}>Resume ▸</button> : <button className="btn" onClick={() => autoPlay()} title="Skip the replays and jump to your next call">Skip to my next call ⏭</button>}
              </div>
            )}

          </div>
        </div>
        <div className="panel overflow-hidden flex flex-col max-h-[640px]">
          <div className="px-3 py-2 border-b border-line flex items-center">
            <span className="font-display">Play by play</span>
            {replayIndex !== null && <button className="ml-auto text-xs text-accent" onClick={() => showReplay(null)}>Back to live</button>}
          </div>
          <div className="overflow-y-auto">
            {recent.map(({ p, i }) => <LogRow key={i} p={p} lg={lg} active={replayIndex === i} onClick={() => showReplay(i)} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
