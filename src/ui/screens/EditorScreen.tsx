import { useMemo, useRef, useState } from 'react';
import type { League, Team } from '../../engine/types';
import { ICONS, Logo, LogoPreview, logoMarkup, Section, SHAPES, type LogoSpec } from '../components/common';
import { useGame, useLeague } from '../store';

/** Every generated design for one team's colors: shapes x (letter styles + picture marks). */
function sheetFor(t: Pick<Team, 'abbr' | 'colors'>): LogoSpec[] {
  const out: LogoSpec[] = [];
  for (let shape = 0; shape < SHAPES.length; shape++) {
    for (let mark = 0; mark < 4; mark++) out.push({ abbr: t.abbr, colors: t.colors, logo: { shape, mark } });
    for (let icon = 0; icon < ICONS.length; icon++) out.push({ abbr: t.abbr, colors: t.colors, logo: { shape, mark: 0, icon } });
  }
  return out;
}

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
  const sheet = useMemo(() => sheetFor(preview), [preview.abbr, draft.c1, draft.c2]);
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
    t.logo = { shape: spec.logo.shape, mark: spec.logo.mark, ...(spec.logo.icon != null ? { icon: spec.logo.icon } : {}) };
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
              const on = !team.logo.customDataUrl && team.logo.shape === spec.logo.shape && (team.logo.icon ?? -1) === (spec.logo.icon ?? -1) && (spec.logo.icon != null || team.logo.mark === spec.logo.mark);
              return (
                <button key={i} title={`Design ${i + 1}`} onClick={() => pickLogo(spec)} className={`rounded p-0.5 hover:bg-panel2 ${on ? 'ring-2 ring-accent' : ''}`}>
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

export function EditorScreen() {
  const lg = useLeague();
  const { update, notify } = useGame();
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  const [div, setDiv] = useState(myDiv);
  const [editing, setEditing] = useState<number | null>(null);
  const confs = lg.conferences.filter(c => c.divisionId === div);
  const d = lg.divisions[div - 1];
  const renameConf = (id: number, name: string, abbr: string) => update(l => { const c = l.conferences[id - 1]; c.name = name.trim() || c.name; c.abbr = (abbr.trim() || c.abbr).slice(0, 8); });
  return (
    <div className="space-y-5 max-w-7xl">
      <Section title="League editor" right={<button className="btn" onClick={() => downloadSheet(lg, 'league', lg.teams[lg.userTeamId - 1])}>Download every team's logo (print sheet)</button>}>
        <p className="text-sm text-slate-400">Rename schools, conferences and divisions, change colors and logos, and swap teams between conferences. The editor never changes ratings or results.</p>
        <div className="flex flex-wrap gap-2 mt-3">
          {lg.divisions.map(x => <button key={x.id} className={`btn ${div === x.id ? 'btn-primary' : ''}`} onClick={() => { setDiv(x.id); setEditing(null); }}>{x.name}</button>)}
          <div className="flex-1" />
          <label className="text-sm flex items-center gap-2">Division name
            <input className="input w-48!" defaultValue={d.name} key={d.id} maxLength={30}
              onBlur={e => e.target.value.trim() && e.target.value !== d.name && update(l => { l.divisions[div - 1].name = e.target.value.trim(); }).then(() => notify('Division renamed'))} />
          </label>
        </div>
      </Section>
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
