import { useMemo, useState } from 'react';
import { COACH_BACKGROUNDS } from '../../data/balance';
import { PLACES } from '../../data/names';
import { teamRatings } from '../../engine/team';
import type { CareerMode, CoachBackground, League } from '../../engine/types';
import { useGame } from '../store';
import { Logo, Ovr, PrestigeStars, Section, SortTable, Tip } from '../components/common';

type Step = 'coach' | 'career' | 'school';

export function NewGameScreen() {
  const { go, createLeague, startCareer, notify } = useGame();
  const [step, setStep] = useState<Step>('coach');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [age, setAge] = useState(38);
  const [hometown, setHometown] = useState(PLACES[0]);
  const [background, setBackground] = useState<CoachBackground>('Recruiter');
  const [mode, setMode] = useState<CareerMode>('coach');
  const [start, setStart] = useState<'pick' | 'climb'>('pick');
  const [league, setLeague] = useState<League | null>(null);
  const [div, setDiv] = useState(1);
  const [busy, setBusy] = useState(false);

  const coachOk = first.trim() && last.trim() && age >= 25 && age <= 75;

  const build = () => {
    setBusy(true);
    // let the button show "Building..." before the (half-second) generation runs
    setTimeout(async () => {
      const lg = createLeague({ coach: { first: first.trim(), last: last.trim(), age, hometown, background }, careerMode: mode, start });
      if (start === 'climb') {
        await startCareer(lg, lg.userTeamId);
        notify(`Welcome to ${lg.teams[lg.userTeamId - 1].school}, Coach ${last.trim()}.`);
      } else {
        setLeague(lg);
        setStep('school');
        setBusy(false);
      }
    }, 30);
  };

  return (
    <div className="min-h-full px-4 py-8 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-3xl">New career</h1>
        <button className="btn" onClick={() => go('title')}>Cancel</button>
      </div>
      <div className="flex gap-2 mb-6 text-sm">
        {(['coach', 'career', 'school'] as Step[]).map((s, i) => (
          <div key={s} className={`px-3 py-1 rounded-full ${step === s ? 'bg-accent text-slate-900 font-semibold' : 'bg-panel2 text-slate-400'}`}>
            {i + 1}. {s === 'coach' ? 'Your coach' : s === 'career' ? 'Career' : 'School'}
          </div>
        ))}
      </div>

      {step === 'coach' && (
        <Section title={mode === 'program' ? 'Your first head coach' : 'Create your coach'}>
          <div className="grid md:grid-cols-4 gap-3 mb-5">
            <label className="text-sm">First name<input className="input mt-1" value={first} onChange={e => setFirst(e.target.value)} maxLength={20} /></label>
            <label className="text-sm">Last name<input className="input mt-1" value={last} onChange={e => setLast(e.target.value)} maxLength={20} /></label>
            <label className="text-sm">Age<input className="input mt-1" type="number" min={25} max={75} value={age} onChange={e => setAge(+e.target.value)} /></label>
            <label className="text-sm">Hometown
              <select className="input mt-1" value={hometown} onChange={e => setHometown(e.target.value)}>
                {[...PLACES].sort().map(p => <option key={p}>{p}</option>)}
              </select>
            </label>
          </div>
          <div className="text-sm text-slate-400 mb-2">Background <span className="text-slate-500">(sets your starting perk)</span></div>
          <div className="grid md:grid-cols-4 gap-3">
            {(Object.keys(COACH_BACKGROUNDS) as CoachBackground[]).map(b => (
              <button key={b} onClick={() => setBackground(b)}
                className={`text-left rounded-lg p-3 border ${background === b ? 'border-accent bg-panel2' : 'border-line hover:border-slate-500'}`}>
                <div className="font-semibold">{b}</div>
                <div className="text-xs text-slate-400 mt-1">{COACH_BACKGROUNDS[b]}</div>
              </button>
            ))}
          </div>
          <div className="mt-6 flex justify-end">
            <button className="btn btn-primary" disabled={!coachOk} onClick={() => setStep('career')}>Next ▸</button>
          </div>
        </Section>
      )}

      {step === 'career' && (
        <Section title="Career setup">
          <div className="text-sm text-slate-400 mb-2">Who are you?</div>
          <div className="grid md:grid-cols-2 gap-3 mb-6">
            <Choice on={mode === 'coach'} onClick={() => setMode('coach')} title="Coach mode"
              text="You are the head coach. You can be hired, fired and poached. When your coach retires, you continue as a successor from your coaching tree or a new coach, so the career never ends." />
            <Choice on={mode === 'program'} onClick={() => setMode('program')} title="Program mode"
              text="You are the school. You hire head coaches and they come and go, but you steer the program for as many seasons as you like." />
          </div>
          <div className="text-sm text-slate-400 mb-2">Where do you start?</div>
          <div className="grid md:grid-cols-2 gap-3">
            <Choice on={start === 'pick'} onClick={() => setStart('pick')} title="Pick any school"
              text="Choose any program from the three divisions, from powerhouse to rebuild." />
            <Choice on={start === 'climb'} onClick={() => setStart('climb')} title="Start at the bottom"
              text="Take over one of the weakest Division III programs and earn better jobs by winning." />
          </div>
          <div className="mt-6 flex justify-between">
            <button className="btn" onClick={() => setStep('coach')}>◂ Back</button>
            <button className="btn btn-primary" disabled={busy} onClick={build}>{busy ? 'Building the league...' : start === 'climb' ? 'Start career ▸' : 'Build league ▸'}</button>
          </div>
        </Section>
      )}

      {step === 'school' && league && <PickSchool league={league} div={div} setDiv={setDiv} onBack={() => setStep('career')} onPick={id => startCareer(league, id)} />}
    </div>
  );
}

function Choice({ on, onClick, title, text }: { on: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button onClick={onClick} className={`text-left rounded-lg p-4 border ${on ? 'border-accent bg-panel2' : 'border-line hover:border-slate-500'}`}>
      <div className="font-display text-lg">{title}</div>
      <div className="text-sm text-slate-400 mt-1">{text}</div>
    </button>
  );
}

function PickSchool({ league, div, setDiv, onBack, onPick }: { league: League; div: number; setDiv: (d: number) => void; onBack: () => void; onPick: (id: number) => void }) {
  const rows = useMemo(() => league.teams.filter(t => t.divisionId === div).map(t => ({ t, r: teamRatings(league, t) })), [league, div]);
  const conf = (id: number) => league.conferences[id - 1];
  return (
    <Section title="Pick your school" right={<button className="btn" onClick={onBack}>◂ Back</button>}>
      <div className="flex gap-2 mb-4">
        {league.divisions.map(d => (
          <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>
        ))}
      </div>
      <div className="rounded-lg border border-line bg-panel2 p-3 mb-3 text-sm">
        <div className="font-semibold">New to the game?</div>
        <p className="text-slate-400 mt-1">A school with 3 or 4 stars is a good first job: good enough to win, with room to build. 5 stars means you are expected to win it all right away. Fewer stars means a rebuild.</p>
        <button className="btn btn-primary mt-2" onClick={() => {
          const good = rows.filter(x => x.t.prestige >= 55 && x.t.prestige <= 84);
          const pool = good.length ? good : rows;
          onPick(pool[Math.floor(Math.random() * pool.length)].t.id);
        }}>Pick a good first job for me</button>
      </div>
      <p className="text-sm text-slate-400 mb-3"><span className="max-md:hidden">Click a school to take the job. Sort by any column.</span><span className="md:hidden">Tap a school to take the job. Swipe the table sideways for more columns.</span></p>
      <SortTable rowKey={x => x.t.id} rows={rows} initial={{ key: 'pres', desc: true }} onRow={x => onPick(x.t.id)} cols={[
        { key: 'school', label: 'School', value: x => x.t.school, render: x => <span className="flex items-center gap-2"><Logo team={x.t} size={24} /> <span>{x.t.school} <span className="text-slate-500">{x.t.mascot}</span>
          {/* phones can't see the other columns without swiping, so the key facts go under the name */}
          <span className="md:hidden flex items-center gap-2 text-xs text-slate-400 mt-0.5"><PrestigeStars prestige={x.t.prestige} /> OVR {x.r.ovr}</span></span></span> },
        { key: 'conf', label: 'Conference', value: x => conf(x.t.conferenceId).name },
        { key: 'pres', label: 'Prestige', tip: 'Program prestige drives recruiting, budget and expectations.', value: x => x.t.prestige, render: x => <PrestigeStars prestige={x.t.prestige} /> },
        { key: 'ovr', label: 'Team OVR', align: 'right', value: x => x.r.ovr, render: x => <Ovr v={x.r.ovr} /> },
        { key: 'off', label: 'OFF', align: 'right', value: x => x.r.off },
        { key: 'def', label: 'DEF', align: 'right', value: x => x.r.def },
        { key: 'scheme', label: 'Scheme', value: x => `${x.t.offScheme} / ${x.t.defScheme}` },
      ]} />
      <p className="text-xs text-slate-500 mt-3"><Tip tip="Team OVR averages the best starter at each spot, weighted 46% offense, 46% defense, 8% kickers.">How is Team OVR worked out?</Tip></p>
    </Section>
  );
}
