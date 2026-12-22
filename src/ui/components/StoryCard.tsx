import { answerStory } from '../../engine/story';
import { makeRng } from '../../engine/rng';
import { useGame, useLeague } from '../store';

/** Press conferences and off-field events waiting for your answer. */
export function StoryCard() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const st = lg.story;
  const pending = st?.pending ?? [];
  const mood = st?.mood ?? 0;
  const auto = (
    <div className="flex flex-wrap items-center justify-end gap-4">
    {mood !== 0 && <span className={`text-xs font-semibold ${mood > 0 ? 'text-emerald-300' : 'text-red-300'}`} title="From your press and player choices. Each step is worth half a rating point on game day, and it fades a step each week.">Team mood {mood > 0 ? '+' : ''}{mood}</span>}
    <label className="text-xs text-slate-400 flex items-center gap-2">
      <input type="checkbox" checked={!!st?.auto} onChange={e => { const v = e.target.checked; touch(l => { l.story ??= { pending: [], mood: 0, nextId: 1, log: [] }; l.story.auto = v; }); }} />
      Let my staff answer press and player events
    </label>
    </div>
  );
  if (!pending.length) return lg.phase === 'regular' ? <div className="flex justify-end">{auto}</div> : null;
  return (
    <div className="space-y-3">
      {pending.map(ev => (
        <div key={ev.id} className="panel border-accent/60 p-4">
          <div className="flex flex-wrap items-baseline gap-2">
            <span className="rounded bg-accent/20 px-2 py-0.5 text-xs font-semibold text-accent uppercase">{ev.kind === 'press' ? 'Press conference' : 'Off the field'}</span>
            <span className="font-display text-lg">{ev.title}</span>
          </div>
          <p className="text-sm text-slate-200 mt-1">{ev.text}</p>
          <div className="grid md:grid-cols-3 gap-2 mt-3">
            {ev.options.map((o, i) => (
              <button key={i} className="rounded border border-line bg-slate-800/60 hover:ring-1 hover:ring-accent p-2 text-left"
                onClick={() => touch(l => notify(answerStory(l, makeRng((l.rngState ^ Math.imul(ev.id, 2654435761)) >>> 0), ev.id, i)))}>
                <div className="font-semibold text-sm">{o.label}{i === 0 && <span className="ml-1 text-[11px] text-emerald-300">(safe pick)</span>}</div>
                <div className="text-xs text-slate-400 mt-0.5">{o.effect}</div>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-2">If you don't answer, your staff takes the safe pick when you play the next week.</p>
        </div>
      ))}
      <div className="flex justify-end">{auto}</div>
    </div>
  );
}
