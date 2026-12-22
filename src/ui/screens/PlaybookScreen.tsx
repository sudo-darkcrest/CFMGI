import { DEF_SCHEMES, OFF_SCHEMES } from '../../data/balance';
import { CONCEPTS, DEF_CALLS, DEF_STYLE, SCHEME_BOOKS } from '../../data/playbook';
import { FormationDiagram } from '../components/Field';
import { Section } from '../components/common';
import { useGame, useLeague } from '../store';
import { useState } from 'react';
import { PlayDesigner } from '../components/PlayDesigner';
import { DefenseDesigner } from '../components/DefenseDesigner';

const TYPE_LABEL: Record<string, string> = {
  run_in: 'Inside run', run_out: 'Outside run', option: 'Option', screen: 'Screen', quick: 'Quick pass', short: 'Short pass',
  medium: 'Medium pass', deep: 'Deep shot', pa_short: 'Play-action', pa_deep: 'Play-action deep',
};

export function PlaybookScreen() {
  const lg = useLeague();
  const [tab, setTab] = useState<'book' | 'designer' | 'defense'>('book');
  const tabs = (
    <div className="flex flex-wrap gap-2">
      <button className={`btn ${tab === 'book' ? 'btn-primary' : ''}`} onClick={() => setTab('book')}>Playbook</button>
      <button className={`btn ${tab === 'designer' ? 'btn-primary' : ''}`} onClick={() => setTab('designer')}>Play designer & sandbox</button>
      <button className={`btn ${tab === 'defense' ? 'btn-primary' : ''}`} onClick={() => setTab('defense')}>Defense designer</button>
    </div>
  );
  if (tab === 'defense') return <div className="space-y-4 max-w-6xl">{tabs}<DefenseDesigner lg={lg} /></div>;
  if (tab === 'designer') return <div className="space-y-4 max-w-6xl">{tabs}<PlayDesigner lg={lg} /></div>;
  return <div className="space-y-4 max-w-6xl">{tabs}<Book /></div>;
}

function Book() {
  const lg = useLeague();
  const { update, notify } = useGame();
  const team = lg.teams[lg.userTeamId - 1];
  const book = SCHEME_BOOKS[team.offScheme] ?? SCHEME_BOOKS['Pro Style'];
  const style = DEF_STYLE[team.defScheme] ?? {};
  const setScheme = (k: 'offScheme' | 'defScheme', v: string) =>
    update(l => { l.teams[l.userTeamId - 1][k] = v; }).then(() => notify(`${k === 'offScheme' ? 'Offense' : 'Defense'} is now ${v}`));
  return (
    <div className="space-y-5 max-w-6xl">
      <div className="flex flex-wrap gap-4 items-end">
        <div>
          <div className="text-xs text-slate-400 mb-1">Offensive scheme</div>
          <select className="input w-auto!" value={team.offScheme} onChange={e => setScheme('offScheme', e.target.value)}>
            {OFF_SCHEMES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <div className="text-xs text-slate-400 mb-1">Defensive scheme</div>
          <select className="input w-auto!" value={team.defScheme} onChange={e => setScheme('defScheme', e.target.value)}>
            {DEF_SCHEMES.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <p className="text-xs text-slate-500 max-w-md">Your scheme decides which plays your coordinators can call and which ones you see on game day. Pick one that suits your players.</p>
      </div>

      <Section title={`Formations (${team.offScheme})`}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {[...book.formations, 'Goal Line'].map(f => (
            <div key={f}>
              <FormationDiagram formation={f} color={team.colors[0]} />
              <div className="text-sm mt-1 text-center">{f}</div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`Plays (${book.concepts.length} concepts × ${book.formations.length} formations)`}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {book.concepts.map(c => {
            const x = CONCEPTS[c];
            return (
              <div key={c} className="rounded-lg border border-line bg-panel2 px-3 py-2">
                <div className="flex items-baseline gap-2"><span className="font-semibold">{x.name}</span><span className="text-[11px] text-slate-400">{TYPE_LABEL[x.type]}{x.depth > 0 ? ` · ${x.depth} yds` : ''}</span></div>
                <div className="text-xs text-slate-400">{x.desc}</div>
              </div>
            );
          })}
        </div>
      </Section>

      <Section title={`Defensive calls (${team.defScheme})`}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {DEF_CALLS.map(d => (
            <div key={d.id} className="rounded-lg border border-line bg-panel2 px-3 py-2">
              <div className="flex items-baseline gap-2">
                <span className="font-semibold">{d.name}</span>
                {(style[d.id] ?? 1) > 1 && <span className="text-[10px] uppercase text-accent">Favorite</span>}
              </div>
              <div className="text-[11px] text-slate-400">{d.box} in box · {d.rushers} rush · {d.deep} deep · {d.coverage}</div>
              <div className="text-xs text-slate-400 mt-1">{d.desc}</div>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
