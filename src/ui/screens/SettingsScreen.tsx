import { useRef } from 'react';
import { GAME_MODES } from '../../data/balance';
import type { LeagueSettings } from '../../engine/types';
import { useGame, useLeague } from '../store';
import { AccountPanel } from '../components/AccountPanel';
import { Logo, Section, Tip } from '../components/common';

export function SettingsScreen() {
  const lg = useLeague();
  const { update, exportFile, save, syncNow, sync, syncMsg, user, notify } = useGame();
  const s = lg.settings;
  const set = <K extends keyof LeagueSettings>(k: K, v: LeagueSettings[K]) => update(l => { l.settings[k] = v; });
  const team = lg.teams[lg.userTeamId - 1];
  const fileRef = useRef<HTMLInputElement>(null);

  const uploadLogo = (f: File) => {
    if (f.size > 400_000) { notify('Please use an image under 400 KB.'); return; }
    const reader = new FileReader();
    reader.onload = () => update(l => { l.teams[l.userTeamId - 1].logo.customDataUrl = String(reader.result); }).then(() => notify('Logo updated'));
    reader.readAsDataURL(f);
  };

  return (
    <div className="grid lg:grid-cols-2 gap-5 max-w-6xl">
      <Section title="Gameplay">
        <label className="flex items-center justify-between gap-3 py-2 text-sm">
          <Tip tip="How your own games are played when you press Advance">Game-day mode</Tip>
          <select className="input w-auto!" value={s.gameMode ?? 'key'} onChange={e => set('gameMode', e.target.value as LeagueSettings['gameMode'])}>
            {Object.entries(GAME_MODES).map(([k, v]) => <option key={k} value={k}>{v.split(':')[0]}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500 -mt-1 mb-2">{GAME_MODES[s.gameMode ?? 'key']}</p>
        <label className="flex items-center justify-between gap-3 py-2 text-sm">
          <Tip tip="How fast each play runs on the live game screen. You can also change it during a game.">Game speed</Tip>
          <select className="input w-auto!" value={s.gameSpeed ?? 1} onChange={e => set('gameSpeed', Number(e.target.value))}>
            <option value={0.5}>Slow (½×)</option><option value={1}>Normal (1×)</option><option value={2}>Fast (2×)</option><option value={4}>Very fast (4×)</option>
          </select>
        </label>
        <Slider label="Realism" tip="Left: arcade, more big plays. Right: realistic simulation." value={s.realism} onChange={v => set('realism', v)} left="Arcade" right="Realistic" />
        <Slider label="Injuries" tip="How often and how badly players get hurt. Right end includes season-ending injuries." value={s.injuries} onChange={v => set('injuries', v)} left="Off" right="Realistic" />
        <Toggle label="NIL and collectives" tip="Name, image and likeness money in recruiting and retention." on={s.nil} set={v => set('nil', v)} />
        <Toggle label="Transfer portal" tip="Players can transfer between schools in the portal windows." on={s.portal} set={v => set('portal', v)} />
        <label className="flex items-center justify-between py-2 text-sm">
          <Tip tip="Number of teams in each division's playoff">Playoff size</Tip>
          <select className="input w-28!" value={s.playoffSize} onChange={e => set('playoffSize', +e.target.value as LeagueSettings['playoffSize'])}>
            {[4, 12, 16, 24].map(n => <option key={n} value={n}>{n} teams</option>)}
          </select>
        </label>
      </Section>

      <Section title="Sound">
        <Toggle label="Sound effects" tip="Crowd, whistles and the band" on={s.sound} set={v => set('sound', v)} />
        <Toggle label="Menu music" tip="Background music on menus" on={s.music} set={v => set('music', v)} />
        <p className="text-xs text-slate-500 mt-2">Game sounds play on the live game screen. Menu music plays everywhere else (original marching band tunes) and pauses during live games.</p>
      </Section>

      <Section title="Your logo">
        <div className="flex items-center gap-4">
          <Logo team={team} size={72} />
          <div className="space-y-2">
            <button className="btn" onClick={() => fileRef.current?.click()}>Upload your own logo</button>
            {team.logo.customDataUrl && <button className="btn ml-2" onClick={() => update(l => { delete l.teams[l.userTeamId - 1].logo.customDataUrl; })}>Use generated logo</button>}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadLogo(f); }} />
            <p className="text-xs text-slate-500">PNG, JPG, SVG or WebP under 400 KB. Square images look best.</p>
          </div>
        </div>
      </Section>

      <Section title="Save">
        <div className="flex flex-wrap gap-2 mb-3">
          <button className="btn btn-primary" onClick={() => save().then(() => notify('Saved'))}>Save now</button>
          <button className="btn" onClick={exportFile}>Export save file</button>
          {user && <button className="btn" onClick={() => syncNow()}>Sync to cloud</button>}
        </div>
        <p className="text-sm text-slate-400">The game saves on this device automatically. An export file is a backup you can keep anywhere and import from the title screen.</p>
        {user && <p className={`text-sm mt-2 ${sync === 'conflict' || sync === 'error' ? 'text-bad' : 'text-slate-400'}`}>{syncMsg}</p>}
        {sync === 'conflict' && (
          <div className="mt-3 rounded-lg border border-bad/50 p-3 text-sm">
            <p className="mb-2">The cloud copy of this career was changed on another device. Which one do you want to keep?</p>
            <button className="btn btn-primary" onClick={() => syncNow(true)}>Keep this device's copy</button>
            <span className="text-xs text-slate-500 ml-2">To keep the cloud copy instead, exit and use "Use cloud copy" in the account panel.</span>
          </div>
        )}
      </Section>

      <Section title="Account" className="lg:col-span-2">
        <AccountPanel />
      </Section>
    </div>
  );
}

function Slider({ label, tip, value, onChange, left, right }: { label: string; tip: string; value: number; onChange: (v: number) => void; left: string; right: string }) {
  return (
    <div className="py-2">
      <div className="flex justify-between text-sm mb-1"><Tip tip={tip}>{label}</Tip><span className="tabular-nums text-slate-400">{value}</span></div>
      <input type="range" min={0} max={100} value={value} onChange={e => onChange(+e.target.value)} className="w-full accent-amber-400" />
      <div className="flex justify-between text-xs text-slate-500"><span>{left}</span><span>{right}</span></div>
    </div>
  );
}

function Toggle({ label, tip, on, set }: { label: string; tip: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between py-2 text-sm cursor-pointer">
      <Tip tip={tip}>{label}</Tip>
      <button role="switch" aria-checked={on} onClick={() => set(!on)} className={`w-11 h-6 rounded-full relative transition ${on ? 'bg-accent' : 'bg-slate-700'}`}>
        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all ${on ? 'left-5.5' : 'left-0.5'}`} />
      </button>
    </label>
  );
}
