import { useMemo, useState } from 'react';
import { ProLogo } from './ProLeagueScreen';
import { PRO_TEAMS } from '../../data/balance';
import { ACHIEVEMENTS, AWARD_NAMES, RECORD_STATS, STAT_NAMES, type StatKey } from '../../data/balance';
import { allTime, coachCareers, opponents, type CoachCareer } from '../../engine/history';
import type { League, RecEntry } from '../../engine/types';
import { rivalrySeries, streakText } from '../../engine/rivalry';
import { Logo, rivalryUrl, Section, SortTable, Stat, Tip, trophyUrl } from '../components/common';
import { useGame, useLeague } from '../store';

type Tab = 'career' | 'team' | 'records' | 'league' | 'hof' | 'coaches' | 'rivalries';
const TABS: [Tab, string][] = [['career', 'My career'], ['team', 'Team history'], ['records', 'Record book'], ['league', 'League history'], ['hof', 'Hall of Fame'], ['coaches', 'Coaches'], ['rivalries', 'Rivalries']];

function TeamName({ lg, id, size = 18 }: { lg: League; id: number; size?: number }) {
  const { showTeam } = useGame();
  const t = lg.teams[id - 1];
  if (!t) return <span>?</span>;
  return (
    <button className={`inline-flex items-center gap-2 hover:underline ${id === lg.userTeamId ? 'text-accent' : ''}`} onClick={() => showTeam(id)}>
      <Logo team={t} size={size} /> {t.short}
    </button>
  );
}

function TeamPicker({ lg, value, onChange }: { lg: League; value: number; onChange: (id: number) => void }) {
  const teams = useMemo(() => [...lg.teams].sort((a, b) => a.school.localeCompare(b.school)), [lg]);
  return (
    <select className="input w-auto!" value={value} onChange={e => onChange(Number(e.target.value))}>
      {teams.map(t => <option key={t.id} value={t.id}>{t.school}{t.id === lg.userTeamId ? ' (you)' : ''}</option>)}
    </select>
  );
}

/* ---------------- my career ---------------- */

function Career({ lg }: { lg: League }) {
  const me = lg.coaches.find(c => c.id === lg.userCoachId);
  const seasons = lg.history;
  let w = 0, l = 0;
  for (const h of seasons) { const [a, b] = h.user.record.split('-').map(Number); w += a || 0; l += b || 0; }
  const natl = seasons.filter(h => h.user.post === 'National champions').length;
  const conf = seasons.filter(h => h.user.confChamp).length;
  const bowls = seasons.filter(h => h.user.post?.startsWith('Won the')).length;
  // one entry per trophy, with every year you won it
  const byName = new Map<string, { name: string; art: string; years: number[] }>();
  for (const x of lg.rivalryLog ?? []) if (x.won) (byName.get(x.name) ?? byName.set(x.name, { name: x.name, art: x.art, years: [] }).get(x.name)!).years.push(x.season);
  const rivalryWins = [...byName.values()];
  const got = new Map(lg.achievements.map(a => [a.id, a.season]));
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Stat label="Seasons" value={seasons.length} />
        <Stat label="Record" value={`${w}-${l}`} tip="Wins and losses in every season of this career" />
        <Stat label="National titles" value={natl} />
        <Stat label="Conference titles" value={conf} />
        <Stat label="Bowl wins" value={bowls} />
        <Stat label="Achievements" value={`${got.size} / ${ACHIEVEMENTS.length}`} />
      </div>
      <Section title="Trophy case">
        {natl + conf + bowls + rivalryWins.length === 0 ? <p className="text-slate-400 text-sm">No trophies yet. Win a rivalry game, a bowl game or a conference title to start the collection.</p> : (
          <div className="flex flex-wrap gap-2">
            {seasons.filter(h => h.user.post === 'National champions').map(h => <span key={`n${h.season}`} className="rounded-md bg-accent/20 text-accent px-3 py-1.5 text-sm font-semibold inline-flex items-center gap-2"><img src={trophyUrl('national')} alt="" width={40} height={40} />{h.season} National champions</span>)}
            {seasons.filter(h => h.user.confChamp).map(h => <span key={`c${h.season}`} className="rounded-md bg-slate-800 px-3 py-1.5 text-sm inline-flex items-center gap-2"><img src={trophyUrl('conference')} alt="" width={32} height={32} />{h.season} {lg.conferences[lg.teams[h.user.teamId - 1].conferenceId - 1].abbr} champions</span>)}
            {seasons.filter(h => h.user.post?.startsWith('Won the')).map(h => <span key={`b${h.season}`} className="rounded-md bg-slate-800 px-3 py-1.5 text-sm inline-flex items-center gap-2"><img src={trophyUrl('bowl')} alt="" width={32} height={32} />{h.season} {h.user.post!.replace('Won the ', '')}</span>)}
            {rivalryWins.map(x => <span key={x.name} className="rounded-md bg-slate-800 px-3 py-1.5 text-sm inline-flex items-center gap-2"><img src={rivalryUrl(x.art)} alt="" width={32} height={32} />{x.name} <span className="text-slate-400">{x.years.length > 3 ? `won ${x.years.length} times, last in ${x.years[x.years.length - 1]}` : x.years.join(', ')}</span></span>)}
          </div>
        )}
      </Section>
      <AchievementsSection got={got} />
      <Section title="Season by season">
        {!seasons.length ? <p className="text-slate-400 text-sm">Your first season will show up here when it ends.</p> : (
          <SortTable rows={[...seasons].reverse()} rowKey={h => h.season} cols={[
            { key: 'season', label: 'Season', value: h => h.season },
            { key: 'team', label: 'Team', value: h => lg.teams[h.user.teamId - 1].short, render: h => <TeamName lg={lg} id={h.user.teamId} /> },
            { key: 'rec', label: 'Record', value: h => h.user.record },
            { key: 'conf', label: 'Conf', value: h => h.user.confRecord },
            { key: 'rank', label: 'Final rank', value: h => h.user.finalRank ?? 99, render: h => (h.user.finalRank ? `#${h.user.finalRank}` : '-') },
            { key: 'post', label: 'Postseason', value: h => (h.user.confChamp ? 'Conference champions. ' : '') + (h.user.post ?? '') },
            { key: 'class', label: 'Recruiting class', value: h => h.user.classRank ?? 999, render: h => (h.user.classRank ? `#${h.user.classRank}` : '-') },
          ]} />
        )}
      </Section>
      {!!lg.job.lineage?.length && (
        <Section title="Coaching line" right={<span className="text-xs text-slate-400">Every coach of your career, oldest first</span>}>
          <ul className="text-sm space-y-1">
            {lg.job.lineage.map((x, i) => <li key={i}><b>{x.name}</b> <span className="text-slate-400">{x.from}-{x.to}</span> · {x.w}-{x.l}{x.titles ? ` · ${x.titles} title${x.titles > 1 ? 's' : ''}` : ''}{x.pro !== undefined && <ProLine lg={lg} pro={x.pro} coachId={x.coachId} />}</li>)}
            {me && <li><b className="text-accent">{me.first} {me.last}</b> <span className="text-slate-400">{lg.job.lineage[lg.job.lineage.length - 1].to + 1}-now</span></li>}
          </ul>
        </Section>
      )}
      {me && <p className="text-xs text-slate-500">Coach {me.first} {me.last}, age {me.age}, level {me.level}.</p>}
    </div>
  );
}

/** a former coach of yours who went pro: where he is now */
function ProLine({ lg, pro, coachId }: { lg: League; pro: number; coachId?: number }) {
  const c = lg.coaches.find(x => x.id === coachId);
  return (
    <span className="inline-flex items-center gap-1 ml-2 text-slate-300">· went pro: <ProLogo i={pro} size={18} /> {PRO_TEAMS[pro]}
      {c?.proRecord ? <span className="text-slate-400"> ({c.pro === pro ? 'now ' : ''}{c.proRecord.w}-{c.proRecord.l} in the pros{c.proRecord.titles ? `, ${c.proRecord.titles} pro title${c.proRecord.titles > 1 ? 's' : ''}` : ''})</span> : null}
    </span>
  );
}

/* ---------------- team history ---------------- */

function RecordRows({ lg, book, keep }: { lg: League; book: Record<string, RecEntry[]>; keep: number }) {
  const { showPlayer } = useGame();
  return (
    <div className="overflow-x-auto">
      <table className="grid">
        <thead><tr><th>Stat</th><th className="text-right">Record</th><th>Player</th><th>Team</th><th>When</th></tr></thead>
        <tbody>
          {RECORD_STATS.flatMap(k => (book[k] ?? []).slice(0, keep).map((e, i) => (
            <tr key={`${k}${i}`}>
              <td className={i ? 'text-slate-500' : ''}>{i ? '' : STAT_NAMES[k as StatKey]}</td>
              <td className="text-right tabular-nums font-semibold">{e[0]}</td>
              <td>{lg.players[e[1]] ? <button className="hover:underline" onClick={() => showPlayer(e[1])}>{e[2]}</button> : e[2]}</td>
              <td><TeamName lg={lg} id={e[3]} /></td>
              <td className="text-slate-400">{e[4]}{e[5] ? `, week ${e[6]} vs ${lg.teams[e[5] - 1]?.short}` : ''}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}

function TeamHistory({ lg }: { lg: League }) {
  const { historyFor } = useGame();
  const [teamId, setTeamId] = useState(historyFor ?? lg.userTeamId);
  const [kind, setKind] = useState<'g' | 's' | 'c'>('s');
  const t = lg.teams[teamId - 1];
  const rows = lg.teamSeasons?.[teamId] ?? [];
  const at = allTime(lg, teamId);
  const opp = opponents(lg, teamId);
  const book = lg.records?.teams[teamId];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Logo team={t} size={44} />
        <div className="font-display text-2xl">{t.school} {t.mascot}</div>
        <div className="flex-1" />
        <TeamPicker lg={lg} value={teamId} onChange={setTeamId} />
      </div>
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <Stat label="All-time record" value={`${at.w}-${at.l}`} tip={`Since this league began (${at.seasons} seasons)`} />
        <Stat label="National titles" value={at.natl} />
        <Stat label="Conference titles" value={at.conf} />
        <Stat label="Playoff trips" value={at.playoffs} />
        <Stat label="Bowl record" value={`${at.bowlW}-${at.bowlL}`} />
        <Stat label="Top-10 finishes" value={at.top10} />
      </div>
      <Section title="Season by season">
        {!rows.length ? <p className="text-slate-400 text-sm">No finished seasons yet.</p> : (
          <SortTable rows={[...rows].reverse()} rowKey={r => r[0]} cols={[
            { key: 'season', label: 'Season', value: r => r[0] },
            { key: 'rec', label: 'Record', value: r => r[1] - r[2], render: r => `${r[1]}-${r[2]}` },
            { key: 'conf', label: 'Conf', value: r => r[3] - r[4], render: r => `${r[3]}-${r[4]}` },
            { key: 'pf', label: 'PF', value: r => r[5], align: 'right' },
            { key: 'pa', label: 'PA', value: r => r[6], align: 'right' },
            { key: 'rank', label: 'Final rank', value: r => r[7] || 99, render: r => (r[7] ? `#${r[7]}` : '-') },
            { key: 'post', label: 'Postseason', value: r => `${r[8] ? 'Conference champions. ' : ''}${r[10]}` },
            { key: 'coach', label: 'Head coach', value: r => lg.coachNames?.[r[9]] ?? '-' },
          ]} />
        )}
      </Section>
      <Section title="Program records" right={
        <div className="flex gap-1">
          {([['g', 'Single game'], ['s', 'Season'], ['c', 'Career']] as const).map(([k, l]) => <button key={k} className={`btn ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
        </div>
      }>
        {!book ? <p className="text-slate-400 text-sm">Records start being kept from the first game played.</p> : <RecordRows lg={lg} book={book[kind]} keep={3} />}
        {kind === 'c' && <p className="text-xs text-slate-500 mt-2">Career records count a player once his college career is over.</p>}
      </Section>
      <Section title="Head to head">
        {!opp.length ? <p className="text-slate-400 text-sm">No games yet.</p> : (
          <SortTable rows={opp} rowKey={o => o.teamId} initial={{ key: 'gp', desc: true }} cols={[
            { key: 'team', label: 'Opponent', value: o => lg.teams[o.teamId - 1].short, render: o => <span className="flex items-center gap-2"><TeamName lg={lg} id={o.teamId} />{t.rivals.includes(o.teamId) && <span className="text-xs text-red-300">Rival</span>}</span> },
            { key: 'gp', label: 'Games', value: o => o.w + o.l, align: 'right' },
            { key: 'rec', label: 'Record', value: o => o.w - o.l, render: o => `${o.w}-${o.l}` },
            { key: 'pct', label: 'Win %', value: o => (o.w + o.l ? Math.round((o.w / (o.w + o.l)) * 100) : 0), align: 'right' },
            { key: 'last', label: 'Last meeting', value: o => o.last, render: o => `${o.last} (${o.lastScore})` },
          ]} />
        )}
      </Section>
    </div>
  );
}

/* ---------------- league record book and leaderboards ---------------- */

function Records({ lg }: { lg: League }) {
  const [kind, setKind] = useState<'g' | 's' | 'c'>('s');
  const [stat, setStat] = useState<string>('all');
  const book = lg.records?.league[kind] ?? {};
  const { showPlayer } = useGame();
  const list = stat === 'all' ? [] : book[stat] ?? [];
  return (
    <Section title="League record book" right={
      <div className="flex flex-wrap gap-2">
        {([['g', 'Single game'], ['s', 'Season'], ['c', 'Career']] as const).map(([k, l]) => <button key={k} className={`btn ${kind === k ? 'btn-primary' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
        <select className="input w-auto!" value={stat} onChange={e => setStat(e.target.value)}>
          <option value="all">Every stat (top 3)</option>
          {RECORD_STATS.map(k => <option key={k} value={k}>{STAT_NAMES[k as StatKey]} (top 10)</option>)}
        </select>
      </div>
    }>
      <p className="text-sm text-slate-400 mb-3">The best marks in league history, across all three divisions. Pick a stat to see its top 10.</p>
      {stat === 'all' ? <RecordRows lg={lg} book={book} keep={3} /> : (
        <SortTable rows={list.map((e, i) => ({ e, i }))} rowKey={r => r.i} initial={{ key: 'v', desc: true }} cols={[
          { key: 'n', label: '#', value: r => r.i + 1 },
          { key: 'v', label: STAT_NAMES[stat as StatKey], value: r => r.e[0], align: 'right' },
          { key: 'p', label: 'Player', value: r => r.e[2], render: r => (lg.players[r.e[1]] ? <button className="hover:underline" onClick={() => showPlayer(r.e[1])}>{r.e[2]}</button> : r.e[2]) },
          { key: 't', label: 'Team', value: r => lg.teams[r.e[3] - 1]?.short ?? '', render: r => <TeamName lg={lg} id={r.e[3]} /> },
          { key: 'd', label: 'Division', value: r => lg.teams[r.e[3] - 1]?.divisionId ?? 0 },
          { key: 's', label: 'Season', value: r => r.e[4], render: r => `${r.e[4]}${r.e[5] ? `, week ${r.e[6]} vs ${lg.teams[r.e[5] - 1]?.short}` : ''}` },
        ]} />
      )}
    </Section>
  );
}

/* ---------------- league history ---------------- */

function LeagueHistory({ lg }: { lg: League }) {
  const myDiv = lg.teams[lg.userTeamId - 1].divisionId;
  const [div, setDiv] = useState(myDiv);
  const rows = [...lg.history].reverse().map(h => {
    const champ = h.divisionNo1.find(d => d.divisionId === div);
    const aw = lg.awards.find(a => a.season === h.season);
    const poy = aw?.list.find(e => e.k === 'poy' && e.d === div);
    const coy = aw?.list.find(e => e.k === 'coy' && e.d === div);
    const draft = lg.drafts.find(d => d.season === h.season + 1) ?? lg.drafts.find(d => d.season === h.season);
    const first = div === 1 ? draft?.picks[0] : undefined;
    return { season: h.season, champ, poy, coy, first };
  });
  return (
    <Section title="Champions and award winners" right={
      <div className="flex gap-1">{lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>)}</div>
    }>
      {!rows.length ? <p className="text-slate-400 text-sm">The first champion is crowned at the end of this season.</p> : (
        <SortTable rows={rows} rowKey={r => r.season} cols={[
          { key: 'season', label: 'Season', value: r => r.season },
          { key: 'champ', label: 'Champion', value: r => (r.champ ? lg.teams[r.champ.teamId - 1].short : ''), render: r => (r.champ ? <span><TeamName lg={lg} id={r.champ.teamId} /> <span className="text-slate-400 text-xs">{r.champ.record}</span></span> : '-') },
          { key: 'poy', label: AWARD_NAMES.poy.replace(/ \(.*/, ''), value: r => r.poy?.name ?? '', render: r => (r.poy ? <span>{r.poy.name} <span className="text-xs text-slate-400">{r.poy.pos}, {lg.teams[r.poy.teamId - 1].short}</span></span> : '-') },
          { key: 'coy', label: 'Coach of the Year', value: r => r.coy?.name ?? '', render: r => (r.coy ? <span>{r.coy.name} <span className="text-xs text-slate-400">{lg.teams[r.coy.teamId - 1].short}</span></span> : '-') },
          ...(div === 1 ? [{ key: 'first', label: 'No. 1 draft pick', value: (r: typeof rows[number]) => r.first?.[2] ?? '', render: (r: typeof rows[number]) => (r.first ? <span>{r.first[2]} <span className="text-xs text-slate-400">{r.first[3]}, {lg.teams[r.first[4] - 1].short}</span></span> : '-') }] : []),
        ]} />
      )}
      <p className="text-xs text-slate-500 mt-2">Full award lists, All-American teams and draft classes for every year are on the Awards &amp; Draft screen.</p>
    </Section>
  );
}

/* ---------------- Hall of Fame ---------------- */

function HallOfFame({ lg }: { lg: League }) {
  const [onlyMine, setOnlyMine] = useState(false);
  const rows = (lg.legends ?? []).filter(x => !onlyMine || x.teamId === lg.userTeamId);
  return (
    <Section title={`Hall of Fame (${rows.length})`} right={
      <label className="text-sm flex items-center gap-2"><input type="checkbox" checked={onlyMine} onChange={e => setOnlyMine(e.target.checked)} /> Only {lg.teams[lg.userTeamId - 1].short}</label>
    }>
      <p className="text-sm text-slate-400 mb-3">Players get in when their career ends if they piled up enough big awards, All-American teams, a high draft pick and production. <Tip tip="Player of the Year 30, position award 10, 1st-team All-American 12, 2nd 7, 3rd 4, first-round pick 8, plus career stats. 46 points gets you in.">How it works</Tip></p>
      {!rows.length ? <p className="text-slate-400 text-sm">Nobody yet. The first class goes in when a great career ends.</p> : (
        <SortTable rows={rows} rowKey={x => x.id} initial={{ key: 'score', desc: true }} cols={[
          { key: 'name', label: 'Player', value: x => x.name, render: x => <span className="font-semibold">{x.name}</span> },
          { key: 'pos', label: 'Pos', value: x => x.pos },
          { key: 'team', label: 'School', value: x => lg.teams[x.teamId - 1]?.short ?? '', render: x => <TeamName lg={lg} id={x.teamId} /> },
          { key: 'yrs', label: 'Years', value: x => x.first, render: x => `${x.first}-${x.last}` },
          { key: 'score', label: 'Score', value: x => x.score, align: 'right' },
          { key: 'awards', label: 'Honors', value: x => x.awards.length, render: x => <span className="text-xs" title={x.awards.join('\n')}>{x.awards.length} honors{x.drafted ? ` · ${x.drafted.replace(/ by .*/, '')}` : ''}</span> },
          { key: 'line', label: 'Career', value: x => x.line, render: x => <span className="text-xs text-slate-400">{x.line}</span> },
        ]} />
      )}
    </Section>
  );
}

/* ---------------- coaches ---------------- */

function Coaches({ lg }: { lg: League }) {
  const careers = useMemo(() => [...coachCareers(lg).values()], [lg, lg.history.length]);
  const [onlyActive, setOnlyActive] = useState(true);
  const [pick, setPick] = useState<CoachCareer | null>(null);
  const rows = careers.filter(c => !onlyActive || c.active);
  return (
    <div className="space-y-5">
      {pick && (
        <Section title={`Coach ${pick.name}`} right={<button className="btn" onClick={() => setPick(null)}>Close</button>}>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4">
            <Stat label="Record" value={`${pick.w}-${pick.l}`} />
            <Stat label="Win %" value={`${pick.w + pick.l ? Math.round((pick.w / (pick.w + pick.l)) * 100) : 0}%`} />
            <Stat label="Seasons" value={pick.seasons} />
            <Stat label="Conference titles" value={pick.conf} />
            <Stat label="National titles" value={pick.natl} />
          </div>
          <SortTable rows={pick.stops} rowKey={s => `${s.teamId}-${s.from}`} cols={[
            { key: 'from', label: 'Years', value: s => s.from, render: s => (s.from === s.to ? `${s.from}` : `${s.from}-${s.to}`) },
            { key: 'team', label: 'School', value: s => lg.teams[s.teamId - 1].short, render: s => <TeamName lg={lg} id={s.teamId} /> },
            { key: 'rec', label: 'Record', value: s => s.w - s.l, render: s => `${s.w}-${s.l}` },
            { key: 'conf', label: 'Conf titles', value: s => s.conf, align: 'right' },
            { key: 'natl', label: 'National titles', value: s => s.natl, align: 'right' },
          ]} />
        </Section>
      )}
      <Section title="Head coaches" right={<label className="text-sm flex items-center gap-2"><input type="checkbox" checked={onlyActive} onChange={e => setOnlyActive(e.target.checked)} /> Only active coaches</label>}>
        {!rows.length ? <p className="text-slate-400 text-sm">Coaching records start after the first season.</p> : (
          <SortTable rows={rows} rowKey={c => c.id} onRow={setPick} initial={{ key: 'w', desc: true }} cols={[
            { key: 'name', label: 'Coach', value: c => c.name, render: c => <span className={c.id === lg.userCoachId ? 'text-accent font-semibold' : 'font-semibold'}>{c.name}{c.id === lg.userCoachId ? ' (you)' : ''}</span> },
            { key: 'now', label: 'Latest school', value: c => lg.teams[c.stops[c.stops.length - 1].teamId - 1].short, render: c => <TeamName lg={lg} id={c.stops[c.stops.length - 1].teamId} /> },
            { key: 'seasons', label: 'Seasons', value: c => c.seasons, align: 'right' },
            { key: 'w', label: 'Wins', value: c => c.w, align: 'right' },
            { key: 'l', label: 'Losses', value: c => c.l, align: 'right' },
            { key: 'pct', label: 'Win %', value: c => (c.w + c.l ? Math.round((c.w / (c.w + c.l)) * 1000) / 10 : 0), align: 'right' },
            { key: 'conf', label: 'Conf titles', value: c => c.conf, align: 'right' },
            { key: 'natl', label: 'National titles', value: c => c.natl, align: 'right' },
            { key: 'stops', label: 'Schools', value: c => c.stops.length, align: 'right' },
          ]} />
        )}
        <p className="text-xs text-slate-500 mt-2">Click a coach to see every stop of his career.</p>
      </Section>
    </div>
  );
}

/* ---------------- rivalries ---------------- */

function Rivalries({ lg }: { lg: League }) {
  const [div, setDiv] = useState(lg.teams[lg.userTeamId - 1].divisionId);
  const rows = Object.entries(lg.rivalries ?? {}).map(([k, r]) => {
    const [a, b] = k.split('-').map(Number);
    // the school with more wins goes first
    const [x, y] = r.w[1] > r.w[0] ? [b, a] : [a, b];
    return { k, r, a: x, b: y, s: rivalrySeries(lg, x, y)! };
  }).filter(x => lg.teams[x.a - 1].divisionId === div || lg.teams[x.b - 1].divisionId === div);
  return (
    <Section title={`Rivalry trophies (${rows.length})`} right={
      <div className="flex flex-wrap gap-1">{lg.divisions.map(d => <button key={d.id} className={`btn ${div === d.id ? 'btn-primary' : ''}`} onClick={() => setDiv(d.id)}>{d.name}</button>)}</div>
    }>
      <p className="text-sm text-slate-400 mb-3">Rivals meet in the last week of the regular season. The winner keeps the trophy until it loses it.</p>
      <SortTable rows={rows} rowKey={x => x.k} initial={{ key: 'streak', desc: true }} cols={[
        { key: 'name', label: 'Trophy', value: x => x.r.name, render: x => <span className="flex items-center gap-2 font-semibold max-md:flex-col max-md:items-start max-md:gap-0.5 max-md:w-24 whitespace-normal leading-tight"><img src={rivalryUrl(x.r.art)} alt="" width={32} height={32} loading="lazy" />{x.r.name}</span> },
        { key: 'teams', label: 'Rivals', value: x => lg.teams[x.a - 1].short, render: x => <span className="flex items-center gap-2 max-md:flex-col max-md:items-start max-md:gap-1"><TeamName lg={lg} id={x.a} /> <span className="text-slate-500 max-md:hidden">vs</span> <TeamName lg={lg} id={x.b} /></span> },
        { key: 'series', label: 'Series', value: x => x.s.w - x.s.l, render: x => `${x.s.w}-${x.s.l}` },
        { key: 'streak', label: 'Who has it', value: x => x.r.streak, render: x => <span className="block whitespace-normal max-md:min-w-24">{streakText(lg, x.r)}</span> },
      ]} />
    </Section>
  );
}

export function HistoryScreen() {
  const lg = useLeague();
  const { historyFor } = useGame();
  const [tab, setTab] = useState<Tab>(historyFor ? 'team' : 'career');
  return (
    <div className="space-y-5 max-w-7xl">
      <div className="flex flex-wrap gap-2">
        {TABS.map(([k, l]) => <button key={k} className={`btn ${tab === k ? 'btn-primary' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'career' && <Career lg={lg} />}
      {tab === 'team' && <TeamHistory key={historyFor ?? 0} lg={lg} />}
      {tab === 'records' && <Records lg={lg} />}
      {tab === 'league' && <LeagueHistory lg={lg} />}
      {tab === 'hof' && <HallOfFame lg={lg} />}
      {tab === 'coaches' && <Coaches lg={lg} />}
      {tab === 'rivalries' && <Rivalries lg={lg} />}
    </div>
  );
}

/** Earned achievements first; the rest fold away on small screens until you ask for them. */
function AchievementsSection({ got }: { got: Map<string, number | string> }) {
  const [all, setAll] = useState(false);
  const list = [...ACHIEVEMENTS].sort((a, b) => (got.has(b.id) ? 1 : 0) - (got.has(a.id) ? 1 : 0));
  const shown = all ? list : list.slice(0, Math.max(6, got.size + 3));
  return (
    <Section title="Achievements" right={<span className="text-xs text-slate-400">Each one gives your coach bonus XP</span>}>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {shown.map(a => {
          const s = got.get(a.id);
          return (
            <div key={a.id} className={`rounded-md border px-3 py-2 ${s ? 'border-accent/60 bg-accent/10' : 'border-slate-800 opacity-60'}`}>
              <div className="font-semibold">{s ? '★' : '☆'} {a.name}</div>
              <div className="text-xs text-slate-400">{a.desc} · +{a.xp} XP{s ? ` · earned ${s}` : ''}</div>
            </div>
          );
        })}
      </div>
      {shown.length < list.length || all ? <button className="btn mt-3" onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${list.length}`}</button> : null}
    </Section>
  );
}
