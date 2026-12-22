import { useRef, useState } from 'react';
import { musicPref, saveMusicPref, setMusic } from '../music';
import { useGame } from '../store';
import { AccountPanel } from '../components/AccountPanel';
import { sceneUrl, Section } from '../components/common';

export function TitleScreen() {
  const { saves, open, remove, go, importFile, notify } = useGame();
  const fileRef = useRef<HTMLInputElement>(null);
  const [music, setMusicOn] = useState(musicPref());

  return (
    <div className="min-h-full flex flex-col items-center px-4 py-10"
      style={{ background: `linear-gradient(180deg, rgba(11,18,32,0.55) 0%, rgba(11,18,32,0.92) 45%, #0b1220 75%), url(${sceneUrl('night')}) center top / cover no-repeat` }}>
      <button className="btn fixed top-3 right-3 z-10 text-sm" onClick={() => { const v = !music; setMusicOn(v); saveMusicPref(v); setMusic(v); }}>{music ? '♪ Music on' : '♪ Music off'}</button>
      <div className="text-center mb-10">
        <div className="font-display text-6xl md:text-7xl text-accent leading-none drop-shadow">GRIDIRON</div>
        <div className="font-display text-2xl md:text-3xl tracking-[0.5em] text-slate-200 mt-1">DYNASTY</div>
        <p className="text-slate-400 mt-4 max-w-md mx-auto">Build a college football program one week at a time. Recruit, develop, call the plays, and chase titles for as many seasons as you like.</p>
      </div>

      <div className="w-full max-w-5xl grid md:grid-cols-5 gap-5">
        <div className="md:col-span-3 space-y-5">
          <button className="btn btn-primary w-full justify-center text-lg py-4" onClick={() => go('newgame')}>Start a new career</button>

          <Section title="Your careers" right={
            <>
              <button className="btn" onClick={() => fileRef.current?.click()}>Import file</button>
              <input ref={fileRef} type="file" accept=".gdsave,application/gzip" className="hidden" onChange={async e => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) try { await importFile(f); } catch (err) { notify((err as Error).message); }
              }} />
            </>
          }>
            {saves.length === 0 ? (
              <p className="text-sm text-slate-500">No careers yet. Start one above, or log in to download one from the cloud.</p>
            ) : (
              <ul className="space-y-2">
                {saves.map(s => (
                  <li key={s.id} className="flex items-center gap-3 bg-panel2 rounded-lg px-3 py-2.5">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{s.name}</div>
                      <div className="text-xs text-slate-400 truncate">
                        {s.coach} · {s.team} · {s.season}{s.week ? ` week ${s.week}` : ' preseason'} · {new Date(s.updated).toLocaleString()}
                        {s.cloudRev > 0 && !s.dirty ? ' · ☁ synced' : ''}
                      </div>
                    </div>
                    <button className="btn btn-primary" onClick={() => open(s.id).catch(e => notify((e as Error).message))}>Continue</button>
                    <button className="btn" title="Delete this career from this device" onClick={() => {
                      if (confirm(`Delete "${s.name}" from this device? Cloud copies are kept.`)) void remove(s.id);
                    }}>🗑</button>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <Section title="Account" className="md:col-span-2 self-start">
          <AccountPanel />
        </Section>
      </div>
    </div>
  );
}
