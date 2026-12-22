import { useState } from 'react';
import { PRO, PRO_CONFERENCES, PRO_DIVISIONS, PRO_TEAMS, PRO_TEAM_INFO } from '../../data/balance';
import { proCoach, proSort } from '../../engine/pro';
import type { League } from '../../engine/types';
import { Face, Section } from '../components/common';
import { useLeague } from '../store';

const BASE = import.meta.env.BASE_URL;
export const proLogoUrl = (i: number) => `${BASE}pro/pro-${String(i).padStart(2, '0')}.webp`;

/** A pro team's logo on a ring of its colors. */
export function ProLogo({ i, size = 32 }: { i: number; size?: number }) {
  const [, c1, c2] = PRO_TEAM_INFO[i];
  return (
    <span className="inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size, background: `radial-gradient(circle, ${c1}55 0%, ${c1}22 70%)`, boxShadow: `inset 0 0 0 2px ${c2}88` }} title={PRO_TEAMS[i]}>
      <img src={proLogoUrl(i)} alt="" width={size * 0.86} height={size * 0.86} style={{ width: size * 0.86, height: size * 0.86 }} loading="lazy" />
    </span>
  );
}

const TABS = ['Standings', 'Scores', 'Playoffs & champions', 'Coaches'] as const;

export function ProLeagueScreen() {
  const lg = useLeague();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Standings');
  const P = lg.pro;
  if (!P) return <Section title="Pro League"><p className="text-sm text-slate-400">The pro league starts with the next season.</p></Section>;
  return (
    <div className="space-y-4 max-w-7xl">
      <Section title="The pro league">
        <p className="text-sm text-slate-300">40 pro teams in two conferences ({PRO_CONFERENCES.join(' and ')}), each with four divisions of five. They play {PRO.weeks} games during your college season, then the 8 division winners meet in the playoffs for the Pro Championship. Your best players are drafted here, and successful college coaches (yours too) can be hired as pro head coaches. College schools can't join.</p>
      </Section>
      <div className="flex flex-wrap gap-2">{TABS.map(t => <button key={t} className={`btn ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>{t}</button>)}</div>
      {tab === 'Standings' && <Standings lg={lg} />}
      {tab === 'Scores' && <Scores lg={lg} />}
      {tab === 'Playoffs & champions' && <Playoffs lg={lg} />}
      {tab === 'Coaches' && <Coaches lg={lg} />}
    </div>
  );
}

const Team = ({ i, mine }: { i: number; mine?: boolean }) => (
  <span className={`flex items-center gap-2 ${mine ? 'text-accent font-semibold' : ''}`}><ProLogo i={i} size={30} /><span className="truncate">{PRO_TEAMS[i]}</span></span>
);

/** pro team coached by a coach who once led your program */
const formerTeams = (lg: League) => new Set((lg.job.lineage ?? []).filter(x => x.pro !== undefined && lg.coaches.some(c => c.id === x.coachId && c.pro === x.pro)).map(x => x.pro!));

function Standings({ lg }: { lg: League }) {
  const P = lg.pro!;
  const former = formerTeams(lg);
  return (
    <div className="grid xl:grid-cols-2 gap-4">
      {[0, 1].map(conf => (
        <Section key={conf} title={PRO_CONFERENCES[conf]}>
          <div className="space-y-4">
            {PRO_DIVISIONS.filter(d => d.conf === conf).map(d => (
              <div key={d.name}>
                <div className="text-xs uppercase tracking-wide text-slate-400 mb-1">{d.name}</div>
                <table className="grid">
                  <thead><tr><th>Team</th><th className="text-right">W-L</th><th className="text-right" title="Points for">PF</th><th className="text-right" title="Points against">PA</th><th className="text-right max-md:hidden!" title="Team strength">Rating</th><th className="text-right max-md:hidden!">Titles</th></tr></thead>
                  <tbody>
                    {proSort(lg, d.teams).map((i, k) => {
                      const t = P.teams[i];
                      return (
                        <tr key={i}>
                          <td><span className="flex items-center gap-1">{k === 0 && t.w + t.l > 0 ? <span className="text-xs text-good w-3" title="Leads the division">▲</span> : <span className="w-3" />}<Team i={i} mine={former.has(i)} /></span></td>
                          <td className="text-right tabular-nums">{t.w}-{t.l}</td>
                          <td className="text-right tabular-nums">{t.pf}</td>
                          <td className="text-right tabular-nums">{t.pa}</td>
                          <td className="text-right tabular-nums max-md:hidden!">{Math.round(t.rating)}</td>
                          <td className="text-right tabular-nums max-md:hidden!">{t.titles || ''}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}

function Scores({ lg }: { lg: League }) {
  const P = lg.pro!;
  const played = P.games.filter(g => g.hs !== undefined).map(g => g.week);
  const last = played.length ? Math.max(...played) : 1;
  const [week, setWeek] = useState(Math.min(PRO.weeks, last));
  const games = P.games.filter(g => g.week === week);
  return (
    <Section title={`Week ${week}`} right={
      <select className="input" value={week} onChange={e => setWeek(+e.target.value)}>
        {Array.from({ length: PRO.weeks }, (_, k) => <option key={k} value={k + 1}>Week {k + 1}</option>)}
      </select>}>
      <div className="grid md:grid-cols-2 gap-2">
        {games.map((g, k) => (
          <div key={k} className="rounded border border-slate-700 bg-slate-800/40 p-2 text-sm">
            {[[g.a, g.as], [g.h, g.hs]].map(([i, s], j) => (
              <div key={j} className={`flex items-center justify-between gap-2 ${g.hs !== undefined && s === Math.max(g.hs!, g.as!) ? 'font-semibold' : 'text-slate-300'}`}>
                <Team i={i!} /><span className="tabular-nums">{s ?? (j ? 'home' : '')}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </Section>
  );
}

function Playoffs({ lg }: { lg: League }) {
  const P = lg.pro!;
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Section title={`${P.season} playoffs`}>
        {P.playoffs.length ? (
          <div className="space-y-2">
            {P.playoffs.map((g, k) => (
              <div key={k} className="rounded border border-slate-700 bg-slate-800/40 p-2 text-sm">
                <div className="text-xs text-slate-400 mb-1">{g.round}</div>
                <div className="flex items-center justify-between font-semibold"><Team i={g.w} /><span className="tabular-nums">{g.ws}</span></div>
                <div className="flex items-center justify-between text-slate-400"><Team i={g.l} /><span className="tabular-nums">{g.ls}</span></div>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-slate-400">The playoffs start after week {PRO.weeks}: the four division winners in each conference.</p>}
      </Section>
      <Section title="Pro champions">
        {P.champions.length ? (
          <table className="grid">
            <thead><tr><th>Season</th><th>Champion</th><th className="max-md:hidden!">Runner-up</th><th className="text-right">Score</th></tr></thead>
            <tbody>
              {[...P.champions].reverse().slice(0, 100).map(c => (
                <tr key={c.season}>
                  <td className="tabular-nums">{c.season}</td>
                  <td><Team i={c.team} />{c.coach && <div className="text-xs text-slate-400 ml-8">Coach {c.coach}</div>}</td>
                  <td className="max-md:hidden!"><Team i={c.runnerUp} /></td>
                  <td className="text-right tabular-nums">{c.score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="text-sm text-slate-400">No champion yet.</p>}
      </Section>
    </div>
  );
}

function Coaches({ lg }: { lg: League }) {
  const former = new Set((lg.job.lineage ?? []).map(x => x.coachId).filter(Boolean));
  const rows = PRO_TEAMS.map((_, i) => ({ i, c: proCoach(lg, i) })).filter(x => x.c);
  rows.sort((a, b) => (former.has(b.c!.id) ? 1 : 0) - (former.has(a.c!.id) ? 1 : 0) || (b.c!.proRecord?.titles ?? 0) - (a.c!.proRecord?.titles ?? 0) || (b.c!.proRecord?.w ?? 0) - (a.c!.proRecord?.w ?? 0));
  return (
    <Section title="Pro head coaches">
      <p className="text-sm text-slate-400 mb-2">Coaches who came from college show their old school. A coach who led your program is highlighted.</p>
      <table className="grid">
        <thead><tr><th>Team</th><th>Coach</th><th className="text-right">Age</th><th className="text-right">Level</th><th className="text-right">Pro record</th><th className="text-right">Titles</th><th className="max-md:hidden!">Came from</th></tr></thead>
        <tbody>
          {rows.map(({ i, c }) => (
            <tr key={i} className={former.has(c!.id) ? 'text-accent font-semibold' : ''}>
              <td><Team i={i} /></td>
              <td><span className="flex items-center gap-2"><Face kind="coach" id={c!.id} face={c!.face} size={24} />{c!.first} {c!.last}</span></td>
              <td className="text-right tabular-nums">{c!.age}</td>
              <td className="text-right tabular-nums">{c!.level}</td>
              <td className="text-right tabular-nums">{c!.proRecord?.w ?? 0}-{c!.proRecord?.l ?? 0}</td>
              <td className="text-right tabular-nums">{c!.proRecord?.titles || ''}</td>
              <td className="max-md:hidden! text-sm text-slate-300">{c!.proRecord?.from ?? 'Pro ranks'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}
