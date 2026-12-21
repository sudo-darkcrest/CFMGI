import { useEffect, useState } from 'react';
import * as acc from '../../data/account';
import { useGame } from '../store';

/** Log in / sign up, and the list of cloud saves on the DL380 server. */
export function AccountPanel() {
  const { user, setUser, notify, refreshSaves, saves } = useGame();
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cloud, setCloud] = useState<acc.CloudSave[] | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => { void acc.serverHealthy().then(setOnline); }, []);
  useEffect(() => {
    if (!user) { setCloud(null); return; }
    acc.listCloud().then(setCloud).catch(e => setErr((e as Error).message));
  }, [user, saves]);

  const submit = async (create: boolean) => {
    setBusy(true); setErr('');
    try {
      await acc.login(name.trim(), pass, create);
      setUser(acc.account().user);
      setPass('');
      notify(create ? 'Account created. Your careers will now back up to the cloud.' : `Welcome back, ${acc.account().user}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally { setBusy(false); }
  };

  if (!user) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-400">
          Optional. Log in to back up your careers and continue them on any device.
          {online === false && <span className="block text-orange-300 mt-1">The save server can't be reached right now. You can still play; everything saves on this device.</span>}
        </p>
        <input className="input" placeholder="Name (3-20 letters, numbers or _)" value={name} onChange={e => setName(e.target.value)} autoComplete="username" />
        <input className="input" type="password" placeholder="Password (8+ characters)" value={pass} onChange={e => setPass(e.target.value)} autoComplete="current-password"
          onKeyDown={e => e.key === 'Enter' && submit(false)} />
        {err && <div className="text-sm text-bad">{err}</div>}
        <div className="flex gap-2">
          <button className="btn btn-primary" disabled={busy || !name || !pass} onClick={() => submit(false)}>Log in</button>
          <button className="btn" disabled={busy || !name || !pass} onClick={() => submit(true)}>Create account</button>
        </div>
      </div>
    );
  }

  const localIds = new Set(saves.map(s => s.id));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="text-sm">Logged in as <span className="font-semibold text-accent">{user}</span></div>
        <button className="btn" onClick={async () => { await acc.logout(); setUser(null); }}>Log out</button>
      </div>
      {err && <div className="text-sm text-bad">{err}</div>}
      <div className="text-xs uppercase tracking-wider text-slate-400">Cloud saves</div>
      {cloud === null ? <div className="text-sm text-slate-500">Loading...</div> : cloud.length === 0 ? (
        <div className="text-sm text-slate-500">None yet. Your careers upload automatically when you save.</div>
      ) : (
        <ul className="space-y-2">
          {cloud.map(c => (
            <li key={c.id} className="flex items-center gap-2 bg-panel2 rounded-lg px-3 py-2 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-semibold truncate">{c.meta.name}</div>
                <div className="text-xs text-slate-400 truncate">{c.meta.team} · {c.meta.season} · {new Date(c.updated).toLocaleString()}</div>
              </div>
              <button className="btn" onClick={async () => {
                if (localIds.has(c.id) && !confirm('Replace the copy on this device with the cloud copy?')) return;
                try { await acc.download(c); await refreshSaves(); notify('Downloaded from the cloud'); } catch (e) { setErr((e as Error).message); }
              }}>{localIds.has(c.id) ? 'Use cloud copy' : 'Download'}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
