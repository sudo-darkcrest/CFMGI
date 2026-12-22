import { useMemo, useRef, useState } from 'react';
import type { League, Team } from '../../engine/types';
import { assignUniqueMascots, ICONS, Logo, LogoPreview, logoMarkup, MASCOTS, mascotChoices, Section, SHAPES, type LogoSpec } from '../components/common';
import { useGame, useLeague } from '../store';
import { STATES } from '../../data/names';
import { createBlocked, createSchool, prestigeRange, validateSpec, type SchoolSpec } from '../../engine/createSchool';

/** Every generated design for one team's colors: shapes x (letter styles + picture marks). */
function sheetFor(t: Pick<Team, 'abbr' | 'colors'>, taken?: Set<number>): LogoSpec[] {
  const out: LogoSpec[] = [];
  // drawn mascots first, on a circle and a shield (drawings another school uses are left out: every school's drawing is its own)
  for (const shape of [1, 0]) for (let m = 0; m < MASCOTS.length; m++) if (!taken?.has(m)) out.push({ abbr: t.abbr, colors: t.colors, logo: { shape, mark: 0, mascot: m } });
  for (let shape = 0; shape < SHAPES.length; shape++) {
    for (let mark = 0; mark < 4; mark++) out.push({ abbr: t.abbr, colors: t.colors, logo: { shape, mark } });
    for (let icon = 0; icon < ICONS.length; icon++) out.push({ abbr: t.abbr, colors: t.colors, logo: { shape, mark: 0, icon } });
  }
  return out;
}

/** Drawings used by other schools. */
const takenBy = (lg: { teams: Team[] }, except?: number) => new Set(lg.teams.filter(t => t.id !== except && !t.logo.customDataUrl && t.logo.mascot != null).map(t => t.logo.mascot!));

const sameLogo = (a: Team['logo'], b: LogoSpec['logo']) => a.shape === b.shape && (a.icon ?? -1) === (b.icon ?? -1) && (a.mascot ?? -1) === (b.mascot ?? -1)
  && (b.icon != null || b.mascot != null || a.mark === b.mark);

/** Shrink an uploaded picture to 128px so saves stay small. */
function shrinkImage(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const k = Math.min(1, 128 / Math.max(img.width, img.height));
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/png'));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(f);
  });
}

/** One big printable sheet with every team's logo, to download and cut out. */
function downloadSheet(lg: League, which: 'league' | 'designs', team: Team) {
  const items = which === 'league'
    ? lg.teams.map(t => ({ spec: t as LogoSpec, label: t.abbr, custom: t.logo.customDataUrl }))
    : sheetFor(team).map((spec, i) => ({ spec, label: `#${i + 1}`, custom: undefined }));
  const cols = 16, cell = 110;
  const rows = Math.ceil(items.length / cols);
  const parts = items.map((it, i) => {
    const x = (i % cols) * cell + 5, y = Math.floor(i / cols) * cell + 5;
    const inner = it.custom ? `<image href="${it.custom}" width="100" height="100"/>` : logoMarkup(it.spec);
    return `<g transform="translate(${x} ${y}) scale(0.85)">${inner}</g><text x="${x + 42}" y="${y + 100}" font-size="9" text-anchor="middle" fill="#333" font-family="Arial">${it.label}</text>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * cell}" height="${rows * cell}" viewBox="0 0 ${cols * cell} ${rows * cell}"><rect width="100%" height="100%" fill="#fff"/>${parts.join('')}</svg>`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  a.download = which === 'league' ? 'gridiron-league-logos.svg' : `gridiron-logo-designs-${team.abbr}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function TeamEditor({ lg, team, onClose }: { lg: League; team: Team; onClose: () => void }) {
  const { update, notify } = useGame();
  const [draft, setDraft] = useState({ school: team.school, short: team.short, mascot: team.mascot, abbr: team.abbr, city: team.city, c1: team.colors[0], c2: team.colors[1] });
  const fileRef = useRef<HTMLInputElement>(null);
  const preview = { ...team, abbr: draft.abbr || team.abbr, colors: [draft.c1, draft.c2] as [string, string] };
  const sheet = useMemo(() => sheetFor(preview, takenBy(lg, team.id)), [preview.abbr, draft.c1, draft.c2, lg, team.id]);
  const conf = lg.conferences[team.conferenceId - 1];
  const others = lg.teams.filter(t => t.divisionId === team.divisionId && t.conferenceId !== team.conferenceId).sort((a, b) => a.school.localeCompare(b.school));
  const canMove = lg.phase === 'offseason';

  const saveText = () => update(l => {
    const t = l.teams[team.id - 1];
    t.school = draft.school.trim() || t.school; t.short = draft.short.trim() || t.short; t.mascot = draft.mascot.trim() || t.mascot;
    t.abbr = (draft.abbr.trim() || t.abbr).slice(0, 4).toUpperCase(); t.city = draft.city.trim() || t.city;
    t.colors = [draft.c1, draft.c2];
  }).then(() => notify(`${draft.school} saved`));

  const pickLogo = (spec: LogoSpec) => update(l => {
    const t = l.teams[team.id - 1];
    t.colors = [draft.c1, draft.c2];
    t.logo = { shape: spec.logo.shape, mark: spec.logo.mark, ...(spec.logo.icon != null ? { icon: spec.logo.icon } : {}), ...(spec.logo.mascot != null ? { mascot: spec.logo.mascot } : {}) };
  }).then(() => notify('Logo updated'));

  const upload = async (f: File) => {
    try {
      const url = await shrinkImage(f);
      await update(l => { l.teams[team.id - 1].logo.customDataUrl = url; });
      notify('Custom logo saved');
    } catch { notify('That file could not be read as a picture.'); }
  };

  const swap = (otherId: number) => update(l => {
    const a = l.teams[team.id - 1], b = l.teams[otherId - 1];
    const ca = l.conferences[a.conferenceId - 1], cb = l.conferences[b.conferenceId - 1];
    ca.teamIds = ca.teamIds.map(id => (id === a.id ? b.id : id));
    cb.teamIds = cb.teamIds.map(id => (id === b.id ? a.id : id));
    [a.conferenceId, b.conferenceId] = [b.conferenceId, a.conferenceId];
  }).then(() => notify('Conferences swapped. It takes effect with next season\'s schedule.'));

  const field = (k: keyof typeof draft, label: string, max = 40) => (
    <label className="block text-sm">
      <span className="text-slate-400">{label}</span>
      <input className="input mt-1" value={draft[k]} maxLength={max} onChange={e => setDraft(d => ({ ...d, [k]: e.target.value }))} />
    </label>
  );

  return (
    <Section title={`Edit ${team.school}`} right={<button className="btn" onClick={onClose}>Done</button>}>
      <div className="grid lg:grid-cols-[1fr_2fr] gap-5">
        <div className="space-y-3">
          <div className="flex items-center gap-4"><Logo team={{ ...team, colors: preview.colors, abbr: preview.abbr }} size={84} /><div className="text-sm text-slate-400">Changes show here first. Press Save to keep them.</div></div>
          {field('school', 'School name')}
          {field('short', 'Short name (used in tables)', 20)}
          {field('mascot', 'Mascot')}
          {field('abbr', 'Abbreviation (up to 4 letters)', 4)}
          {field('city', 'City')}
          <div className="flex gap-4">
            <label className="text-sm"><span className="text-slate-400 block">Main color</span><input type="color" value={draft.c1} onChange={e => setDraft(d => ({ ...d, c1: e.target.value }))} className="h-10 w-20 mt-1 bg-transparent" /></label>
            <label className="text-sm"><span className="text-slate-400 block">Second color</span><input type="color" value={draft.c2} onChange={e => setDraft(d => ({ ...d, c2: e.target.value }))} className="h-10 w-20 mt-1 bg-transparent" /></label>
          </div>
          <button className="btn btn-primary w-full" onClick={saveText}>Save names and colors</button>
          <div className="border-t border-line pt-3 space-y-2">
            <div className="text-sm text-slate-400">Your own logo (PNG or JPG; it is shrunk to 128 px)</div>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => e.target.files?.[0] && upload(e.target.files[0])} />
            <div className="flex gap-2">
              <button className="btn" onClick={() => fileRef.current?.click()}>Upload a logo</button>
              {team.logo.customDataUrl && <button className="btn" onClick={() => update(l => { delete l.teams[team.id - 1].logo.customDataUrl; })}>Remove upload</button>}
            </div>
          </div>
          <div className="border-t border-line pt-3 space-y-2">
            <div className="text-sm">Conference: <b>{conf.name}</b></div>
            {canMove ? (
              <select className="input" value="" onChange={e => e.target.value && swap(Number(e.target.value))}>
                <option value="">Swap conferences with...</option>
                {others.map(t => <option key={t.id} value={t.id}>{t.school} ({lg.conferences[t.conferenceId - 1].abbr})</option>)}
              </select>
            ) : <p className="text-xs text-slate-500">Conference moves can be made in the offseason, so this season's schedule isn't broken. Teams swap places so every conference keeps its size.</p>}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm text-slate-300">Logo sheet: {sheet.length} designs in these colors. Click one to use it.</div>
            <button className="btn" onClick={() => downloadSheet(lg, 'designs', { ...team, colors: preview.colors, abbr: preview.abbr })}>Download this sheet</button>
          </div>
          <div className="grid grid-cols-8 sm:grid-cols-10 xl:grid-cols-14 gap-1 max-h-[560px] overflow-y-auto pr-1">
            {sheet.map((spec, i) => {
              const on = !team.logo.customDataUrl && sameLogo(team.logo, spec.logo);
              return (
                <button key={i} title={spec.logo.mascot != null ? MASCOTS[spec.logo.mascot].label : `Design ${i + 1}`} onClick={() => pickLogo(spec)} className={`rounded p-0.5 hover:bg-panel2 ${on ? 'ring-2 ring-accent' : ''}`}>
                  <LogoPreview spec={spec} size={40} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </Section>
  );
}

function CreateSchool({ lg, onDone }: { lg: League; onDone: () => void }) {
  const { update, notify } = useGame();
  const me = lg.teams[lg.userTeamId - 1];
  const [mode, setMode] = useState<'add' | 'replace'>('add');
  const [replaceId, setReplaceId] = useState(me.id);
  const [confId, setConfId] = useState(me.conferenceId);
  const [f, setF] = useState({ school: '', short: '', mascot: '', abbr: '', city: '', state: 'TX', c1: '#1e3a8a', c2: '#f59e0b' });
  const [logo, setLogo] = useState<Team['logo']>({ shape: 0, mark: 0 });
  const [newRoster, setNewRoster] = useState(true);
  const [autoLogo, setAutoLogo] = useState(true);
  const divId = mode === 'replace' ? lg.teams[replaceId - 1].divisionId : lg.conferences[confId - 1].divisionId;
  const [lo, hi] = prestigeRange(divId);
  const [prestige, setPrestige] = useState(Math.round((lo + hi) / 2));
  const p = Math.max(lo, Math.min(hi, prestige));
  const spec: SchoolSpec = {
    school: f.school, short: f.short, mascot: f.mascot, abbr: f.abbr, city: f.city, state: f.state, colors: [f.c1, f.c2], logo,
    prestige: p, conferenceId: confId, ...(mode === 'replace' ? { replaceId, newRoster } : {}),
  };
  const blocked = createBlocked(lg, mode === 'replace');
  const invalid = validateSpec(lg, spec);
  const preview = { abbr: (f.abbr || '??').toUpperCase(), colors: [f.c1, f.c2] as [string, string], logo };
  const taken = useMemo(() => takenBy(lg, mode === 'replace' ? replaceId : undefined), [lg, mode, replaceId]);
  const designs = useMemo(() => sheetFor({ abbr: preview.abbr, colors: preview.colors }, taken).filter((d, i) => d.logo.mascot != null ? d.logo.shape === 1 : i % 3 === 0), [preview.abbr, f.c1, f.c2, taken]);
  const teams = useMemo(() => [...lg.teams].sort((a, b) => a.school.localeCompare(b.school)), [lg]);
  const input = (k: keyof typeof f, label: string, max = 40, ph = '') => (
    <label className="block text-sm"><span className="text-slate-400">{label}</span>
      <input className="input mt-1" value={f[k]} maxLength={max} placeholder={ph} onChange={e => {
        const v = e.target.value; setF(x => ({ ...x, [k]: v }));
        if (k === 'mascot' && autoLogo) { const m = mascotChoices(v).find(i => !taken.has(i)); if (m != null) setLogo({ shape: 1, mark: 0, mascot: m }); }
      }} /></label>
  );
  const go = () => {
    let msg = '';
    void update(l => { msg = createSchool(l, spec); }).then(() => { notify(msg); if (msg.includes('joined the') || msg.includes('takes the place')) onDone(); });
  };
  return (
    <Section title="Create a school" right={<button className="btn" onClick={onDone}>Close</button>}>
      <div className="flex flex-wrap gap-2 mb-4">
        <button className={`btn ${mode === 'add' ? 'btn-primary' : ''}`} onClick={() => setMode('add')}>Add a new school</button>
        <button className={`btn ${mode === 'replace' ? 'btn-primary' : ''}`} onClick={() => setMode('replace')}>Replace a school</button>
      </div>
      <div className="grid lg:grid-cols-[1fr_1fr] gap-5">
        <div className="space-y-3">
          {mode === 'add' ? (
            <label className="block text-sm"><span className="text-slate-400">Conference it joins</span>
              <select className="input mt-1" value={confId} onChange={e => setConfId(Number(e.target.value))}>
                {lg.divisions.map(d => <optgroup key={d.id} label={d.name}>{lg.conferences.filter(c => c.divisionId === d.id).map(c => <option key={c.id} value={c.id}>{c.name} ({c.teamIds.length} schools)</option>)}</optgroup>)}
              </select></label>
          ) : (
            <>
              <label className="block text-sm"><span className="text-slate-400">School to replace (your new school takes its place, conference and schedule)</span>
                <select className="input mt-1" value={replaceId} onChange={e => setReplaceId(Number(e.target.value))}>
                  {teams.map(t => <option key={t.id} value={t.id}>{t.school}{t.id === lg.userTeamId ? ' (your school)' : ''} · {lg.divisions[t.divisionId - 1].name}</option>)}
                </select></label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={newRoster} onChange={e => setNewRoster(e.target.checked)} />
                <span>Build a new roster that fits the prestige{replaceId === lg.userTeamId ? <b className="text-red-300"> (this replaces your current players)</b> : ''}</span></label>
            </>
          )}
          <div className="grid grid-cols-2 gap-3">
            {input('school', 'School name', 40, 'e.g. Iron Mountain State')}
            {input('mascot', 'Mascot', 30, 'e.g. Miners')}
            {input('short', 'Short name', 20, 'e.g. Iron Mountain')}
            {input('abbr', 'Abbreviation (2-4 letters)', 4, 'e.g. IMS')}
            {input('city', 'City', 30, 'e.g. Iron Mountain')}
            <label className="block text-sm"><span className="text-slate-400">State</span>
              <select className="input mt-1" value={f.state} onChange={e => setF(x => ({ ...x, state: e.target.value }))}>{STATES.map(st => <option key={st}>{st}</option>)}</select></label>
          </div>
          <div className="flex gap-4">
            <label className="text-sm"><span className="text-slate-400 block">Main color</span><input type="color" value={f.c1} onChange={e => setF(x => ({ ...x, c1: e.target.value }))} className="h-10 w-20 mt-1 bg-transparent" /></label>
            <label className="text-sm"><span className="text-slate-400 block">Second color</span><input type="color" value={f.c2} onChange={e => setF(x => ({ ...x, c2: e.target.value }))} className="h-10 w-20 mt-1 bg-transparent" /></label>
          </div>
          <label className="block text-sm">
            <span className="text-slate-400">Prestige: <b className="text-slate-100">{p}</b> (this division allows {lo} to {hi})</span>
            <input type="range" min={lo} max={hi} value={p} onChange={e => setPrestige(Number(e.target.value))} className="w-full mt-1" />
            <span className="text-xs text-slate-500">Prestige sets the roster's talent, budget, stadium, facilities and how recruits see the school. It moves with results after that.</span>
          </label>
        </div>
        <div>
          <div className="flex items-center gap-4 mb-3">
            <LogoPreview spec={preview} size={84} />
            <div>
              <div className="font-display text-xl">{f.school || 'Your school'} {f.mascot}</div>
              <div className="text-sm text-slate-400">{f.city || 'City'}, {f.state}</div>
            </div>
          </div>
          <div className="text-sm text-slate-300 mb-1">Pick a logo (you can upload your own afterwards in the editor)</div>
          <div className="grid grid-cols-8 sm:grid-cols-10 gap-1 max-h-64 overflow-y-auto pr-1">
            {designs.map((d, i) => (
              <button key={i} title={d.logo.mascot != null ? MASCOTS[d.logo.mascot].label : undefined} onClick={() => { setLogo({ ...d.logo }); setAutoLogo(false); }} className={`rounded p-0.5 hover:bg-panel2 ${sameLogo(logo, d.logo) ? 'ring-2 ring-accent' : ''}`}>
                <LogoPreview spec={d} size={36} />
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {(blocked || invalid) && <p className="text-sm text-amber-300">{blocked || invalid}</p>}
            <button className="btn btn-primary w-full" disabled={!!blocked || !!invalid} onClick={go}>
              {mode === 'add' ? 'Add this school to the league' : `Replace ${lg.teams[replaceId - 1].school}`}
            </button>
          </div>
        </div>
      </div>
    </Section>
  );
}

export function EditorScreen() {
  const lg = useLeague();
  const { update, notify } = useGame();
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  const [div, setDiv] = useState(myDiv);
  const [editing, setEditing] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const confs = lg.conferences.filter(c => c.divisionId === div);
  const d = lg.divisions[div - 1];
  const renameConf = (id: number, name: string, abbr: string) => update(l => { const c = l.conferences[id - 1]; c.name = name.trim() || c.name; c.abbr = (abbr.trim() || c.abbr).slice(0, 8); });
  const giveMascots = () => {
    let n = 0;
    void update(l => { n = assignUniqueMascots(l.teams); }).then(() => notify(n ? `${n} schools got their own mascot drawing` : 'Every school already has its own drawing'));
  };
  return (
    <div className="space-y-5 max-w-7xl">
      <Section title="League editor" right={<div className="flex flex-wrap gap-2"><button className="btn btn-primary" onClick={() => setCreating(true)}>＋ Create a school</button><button className="btn" title="Every school gets a mascot drawing nobody else uses. Uploaded logos are kept." onClick={giveMascots}>Give every school its own drawing</button><button className="btn" onClick={() => downloadSheet(lg, 'league', lg.teams[lg.userTeamId - 1])}>Download every team's logo (print sheet)</button></div>}>
        <p className="text-sm text-slate-400">Rename schools, conferences and divisions, change colors and logos, and swap teams between conferences. The editor never changes ratings or results, except the prestige you pick for a school you create.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          {lg.divisions.map(x => <button key={x.id} className={`btn ${div === x.id ? 'btn-primary' : ''}`} onClick={() => { setDiv(x.id); setEditing(null); }}>{x.name}</button>)}
          <div className="flex-1" />
          <label className="text-sm flex items-center gap-2">Division name
            <input className="input w-48!" defaultValue={d.name} key={d.id} maxLength={30}
              onBlur={e => e.target.value.trim() && e.target.value !== d.name && update(l => { l.divisions[div - 1].name = e.target.value.trim(); }).then(() => notify('Division renamed'))} />
          </label>
        </div>
      </Section>
      {creating && <CreateSchool lg={lg} onDone={() => setCreating(false)} />}
      {editing && <TeamEditor key={editing} lg={lg} team={lg.teams[editing - 1]} onClose={() => setEditing(null)} />}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {confs.map(c => (
          <section key={c.id} className="panel p-4">
            <div className="flex gap-2 mb-3">
              <input className="input flex-1" defaultValue={c.name} key={`n${c.id}${c.name}`} maxLength={40} title="Conference name"
                onBlur={e => e.target.value !== c.name && renameConf(c.id, e.target.value, c.abbr)} />
              <input className="input w-24!" defaultValue={c.abbr} key={`a${c.id}${c.abbr}`} maxLength={8} title="Short name"
                onBlur={e => e.target.value !== c.abbr && renameConf(c.id, c.name, e.target.value)} />
            </div>
            <div className="space-y-1">
              {c.teamIds.map(id => lg.teams[id - 1]).sort((a, b) => a.school.localeCompare(b.school)).map(t => (
                <button key={t.id} onClick={() => setEditing(t.id)} className={`w-full flex items-center gap-2 rounded px-2 py-1 text-left hover:bg-panel2 ${editing === t.id ? 'bg-panel2' : ''}`}>
                  <Logo team={t} size={26} />
                  <span className={`flex-1 truncate ${t.id === lg.userTeamId ? 'text-accent font-semibold' : ''}`}>{t.school} <span className="text-slate-400 text-xs">{t.mascot}</span></span>
                  <span className="h-3 w-3 rounded-full" style={{ background: t.colors[0] }} /><span className="h-3 w-3 rounded-full" style={{ background: t.colors[1] }} />
                  <span className="text-xs text-slate-500">Edit</span>
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
