import { useState } from 'react';
import { PRO, PRO_CAREER as PC, PRO_TEAMS, RETIRE } from '../../data/balance';
import { proDivOf, proSeasonOver, proSort } from '../../engine/pro';
import {
  autoSign, bestPlan, capRoom, chooseProSuccessor, depth, draftProspects, isStarter, payroll, proCareerCoach, releasePlayer,
  resignAsk, resignPlayer, retireToCollege, returnToCollege, rosterRating, SLOTS, SLOT_OF, signFreeAgent, styleStrength, weakSide,
} from '../../engine/proCareer';
import { PRO_DIVISIONS } from '../../data/balance';
import { fmtMoney } from '../../engine/team';
import type { League, ProPlan, ProPlayer } from '../../engine/types';
import { Bar, Face, Logo, Ovr, Section, Stat } from '../components/common';
import { useGame, useLeague } from '../store';
import { ProLogo } from './ProLeagueScreen';

const PLAN_LABEL: Record<ProPlan, string> = { auto: 'Auto (staff picks)', run: 'Run the ball', balanced: 'Balanced', pass: 'Air it out' };
const WEAK_TEXT = { run: 'Their run defense is weak: running the ball works.', pass: 'Their pass defense is weak: passing works.', none: 'No clear weakness: play your strengths.' };
const money = (v: number) => fmtMoney(v);

/** your team's next game (or null when the regular season is done) */
function nextGame(lg: League) {
  const pc = lg.proCareer!, P = lg.pro!;
  return P.games.find(g => g.hs === undefined && (g.h === pc.team || g.a === pc.team)) ?? null;
}

export function ProOfficeScreen() {
  const lg = useLeague();
  const { touch, notify, go } = useGame();
  const pc = lg.proCareer!, P = lg.pro!;
  const c = proCareerCoach(lg)!;
  const t = P.teams[pc.team];
  const div = PRO_DIVISIONS[proDivOf(pc.team)];
  const place = proSort(lg, div.teams).indexOf(pc.team) + 1;
  const g = nextGame(lg);
  const opp = g ? (g.h === pc.team ? g.a : g.h) : null;
  const st = styleStrength(pc);
  const school = lg.teams[lg.userTeamId - 1];
  const myGames = P.games.filter(x => x.h === pc.team || x.a === pc.team).sort((a, b) => a.week - b.week);
  return (
    <div className="space-y-4 max-w-6xl">
      {pc.fired && pc.offers?.length ? (
        <Section title="You were fired: pick a college job">
          <p className="text-sm text-slate-300 mb-3">The owner let {c.first} {c.last} go. These schools want him. Your career goes back to college at the school you pick. If you don't pick, he takes the first one when the season starts.</p>
          <div className="grid md:grid-cols-3 gap-3">
            {pc.offers.map(o => { const s = lg.teams[o.teamId - 1]; return (
              <div key={o.teamId} className="rounded border border-slate-700 bg-slate-800/50 p-3 flex flex-col gap-2">
                <div className="flex items-center gap-2"><Logo team={s} size={36} /><div><div className="font-semibold">{s.school}</div><div className="text-xs text-slate-400">{lg.divisions[s.divisionId - 1].name} · {money(o.salary)} a year</div></div></div>
                <button className="btn btn-primary self-start" onClick={() => touch(l => { notify(returnToCollege(l, o.teamId)); go('dashboard'); })}>Take the job</button>
              </div>
            ); })}
          </div>
        </Section>
      ) : null}
      {pc.successors?.length ? (
        <Section title="Pick your successor">
          <p className="text-sm text-slate-300 mb-3">Coach {c.first} {c.last} is retiring. Choose who takes over the {PRO_TEAMS[pc.team]} and keep your pro career going, or start fresh in college. If you don't pick, {pc.successors[0].first} {pc.successors[0].last} takes over the pro team when the season starts.</p>
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-3">
            {pc.successors.map((s, i) => (
              <div key={i} className="rounded border border-slate-700 bg-slate-800/50 p-3 flex flex-col gap-1">
                <div className="font-display text-lg">{s.first} {s.last}</div>
                <div className="text-xs text-slate-400">Age {s.age} · Level {s.level}</div>
                <p className="text-sm text-slate-300 flex-1">{s.note}</p>
                <button className="btn btn-primary self-start" onClick={() => touch(l => notify(chooseProSuccessor(l, i)))}>Hand over to {s.first}</button>
              </div>
            ))}
            {(() => { const cc = lg.coaches.find(x => x.id === lg.userCoachId)!; return (
              <div className="rounded border border-accent/50 bg-slate-800/50 p-3 flex flex-col gap-1">
                <div className="font-display text-lg">Start fresh in college</div>
                <div className="text-xs text-slate-400 flex items-center gap-1"><Logo team={school} size={18} />{school.school} · Coach {cc.first} {cc.last}, age {cc.age}, level {cc.level}</div>
                <p className="text-sm text-slate-300 flex-1">Leave the pros. Your career goes back to {school.school} with the coach who has been running it. The {PRO_TEAMS[pc.team]} hire someone else.</p>
                <button className="btn self-start" onClick={() => touch(l => { notify(retireToCollege(l)); go('dashboard'); })}>Go back to college</button>
              </div>
            ); })()}
          </div>
        </Section>
      ) : null}

      <Section title="Pro Office">
        <div className="flex flex-wrap items-center gap-4">
          <ProLogo i={pc.team} size={84} />
          <div className="flex-1 min-w-[12rem]">
            <div className="font-display text-2xl">{PRO_TEAMS[pc.team]}</div>
            <div className="text-sm text-slate-400">{div.name} · {place === 1 ? '1st' : place === 2 ? '2nd' : place === 3 ? '3rd' : `${place}th`} in the division</div>
            <div className="flex items-center gap-2 mt-2"><Face kind="coach" id={c.id} face={c.face} size={36} /><div className="text-sm">Coach {c.first} {c.last} · age {c.age} · level {c.level}</div></div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <Stat label="Record" value={`${t.w}-${t.l}`} />
            <Stat label="Team strength" value={Math.round(rosterRating(pc))} tip="Average of your starters, quarterback counts triple" />
            <Stat label="Pro titles" value={c.proRecord?.titles ?? 0} />
          </div>
        </div>
        <div className="mt-4 grid md:grid-cols-2 gap-4">
          <div>
            <div className="text-xs text-slate-400 mb-1">Owner confidence: {pc.security}/100 {pc.security < PC.fireBelow + 10 ? <span className="text-bad">(hot seat)</span> : null}</div>
            <Bar v={pc.security} max={100} />
            <p className="text-xs text-slate-500 mt-1">The owner judges wins against what the roster should win, playoff trips and titles. Below {PC.fireBelow} after a season, the coach is fired.</p>
          </div>
          <div className="text-sm text-slate-300">
            <div>Salary cap: {money(payroll(pc))} of {money(PC.cap)} used ({money(capRoom(pc))} room)</div>
            <div>Roster: {pc.roster.length} of {PC.rosterMax} players</div>
            <div className="text-xs text-slate-500 mt-1">Your old school, {school.school}, runs itself while you're in the pros.</div>
          </div>
        </div>
      </Section>

      <div className="grid lg:grid-cols-2 gap-4">
        <Section title={g ? `Week ${g.week}: next game` : 'Next game'}>
          {g && opp !== null ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <ProLogo i={opp} size={56} />
                <div><div className="font-semibold">{g.h === pc.team ? 'vs' : 'at'} the {PRO_TEAMS[opp]}</div><div className="text-xs text-slate-400">{P.teams[opp].w}-{P.teams[opp].l} · strength {Math.round(P.teams[opp].rating)} (yours {Math.round(t.rating)})</div></div>
              </div>
              <div className="text-sm"><b>Scouting:</b> {WEAK_TEXT[weakSide(lg, opp)]}</div>
              <div className="text-sm text-slate-400">Your offense: run game {Math.round(st.run)}, passing game {Math.round(st.pass)}.</div>
              <div>
                <div className="text-xs text-slate-400 mb-1">Game plan {pc.plan === 'auto' ? `(staff would pick: ${PLAN_LABEL[bestPlan(lg, pc, opp)]})` : ''}</div>
                <div className="flex flex-wrap gap-2">
                  {(['auto', 'run', 'balanced', 'pass'] as ProPlan[]).map(p => (
                    <button key={p} className={`btn ${pc.plan === p ? 'btn-primary' : ''}`} onClick={() => touch(l => { l.proCareer!.plan = p; })}>{PLAN_LABEL[p]}</button>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-2">{lg.settings.gameMode === 'instant'
                  ? 'Game day is set to instant, so your games are simulated with this plan. Change Game-day mode in Settings to coach them live.'
                  : 'You coach this game live on the game screen (playoffs too). The plan is used only if you set Game-day mode to instant in Settings.'}</p>
              </div>
            </div>
          ) : <p className="text-sm text-slate-400">{proSeasonOver(lg) ? 'The pro season is over. Next up: the draft (Departures step), then free agency.' : `The regular season is ${PRO.weeks} weeks long.`}</p>}
        </Section>
        <Section title="Last game">
          {pc.last ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <ProLogo i={pc.last.opp} size={40} />
                <div className={`font-display text-xl ${pc.last.us > pc.last.them ? 'text-good' : 'text-bad'}`}>{pc.last.us > pc.last.them ? 'W' : 'L'} {pc.last.us}-{pc.last.them}</div>
                <div className="text-sm text-slate-400">{pc.last.round ?? `Week ${pc.last.week}`} · {pc.last.home ? 'vs' : 'at'} the {PRO_TEAMS[pc.last.opp]}</div>
              </div>
              <ul className="text-sm text-slate-300 list-disc pl-5">{pc.last.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>
          ) : <p className="text-sm text-slate-400">No games yet.</p>}
        </Section>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Section title="Schedule">
          <table className="grid">
            <thead><tr><th>Wk</th><th>Opponent</th><th className="text-right">Result</th></tr></thead>
            <tbody>
              {myGames.map(x => { const o = x.h === pc.team ? x.a : x.h; const us = x.h === pc.team ? x.hs : x.as, them = x.h === pc.team ? x.as : x.hs; return (
                <tr key={x.week}><td className="tabular-nums">{x.week}</td><td><span className="flex items-center gap-2">{x.h === pc.team ? 'vs' : 'at'} <ProLogo i={o} size={22} />{PRO_TEAMS[o]}</span></td>
                  <td className={`text-right tabular-nums ${us === undefined ? 'text-slate-500' : us > them! ? 'text-good' : 'text-bad'}`}>{us === undefined ? '-' : `${us > them! ? 'W' : 'L'} ${us}-${them}`}</td></tr>
              ); })}
            </tbody>
          </table>
        </Section>
        <Section title="Pro career">
          <table className="grid">
            <thead><tr><th>Season</th><th>Team</th><th className="text-right">W-L</th><th>Result</th></tr></thead>
            <tbody>
              {[...(c.proSeasons ?? [])].reverse().map(s => <tr key={s.season}><td>{s.season}</td><td><ProLogo i={s.team} size={20} /></td><td className="text-right tabular-nums">{s.w}-{s.l}</td><td className="text-sm">{s.result}</td></tr>)}
              {!c.proSeasons?.length && <tr><td colSpan={4} className="text-sm text-slate-400">First pro season.</td></tr>}
            </tbody>
          </table>
          {c.proRecord?.from && <p className="text-xs text-slate-500 mt-2">Came from {c.proRecord.from}{c.record ? ` (${c.record.w}-${c.record.l} in college)` : ''}.</p>}
          {c.age >= RETIRE.minAge && !pc.successors && (
            <label className="mt-3 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!pc.retire} onChange={e => { const v = e.target.checked; touch(l => { l.proCareer!.retire = v; }); }} />
              Retire at the end of this season (he must retire at {RETIRE.forcedAge})
            </label>
          )}
        </Section>
      </div>
    </div>
  );
}

function PlayerRow({ lg, p, offseason }: { lg: League; p: ProPlayer; offseason: boolean }) {
  const { touch, notify } = useGame();
  const pc = lg.proCareer!;
  const starter = isStarter(pc, p);
  return (
    <tr className={starter ? '' : 'text-slate-400'}>
      <td>{p.pos}{starter && <span className="ml-1 text-[10px] text-accent" title="Starter">●</span>}</td>
      <td className="whitespace-nowrap">{p.first} {p.last}</td>
      <td className="text-right"><Ovr v={p.ovr} /></td>
      <td className="text-right tabular-nums max-md:hidden!">{p.pot > p.ovr ? p.pot : ''}</td>
      <td className="text-right tabular-nums">{p.age}</td>
      <td className="text-right tabular-nums whitespace-nowrap">{money(p.salary)}</td>
      <td className={`text-right tabular-nums ${p.years === 0 ? 'text-bad' : ''}`}>{p.years === 0 ? 'ends' : p.years}</td>
      <td className="text-xs max-md:hidden!">{p.college ?? ''}</td>
      <td className="text-right whitespace-nowrap">
        {p.years === 0 && offseason && <button className="btn px-2! py-0.5! text-xs mr-1" title={`Asks ${money(resignAsk(p))} a year`} onClick={() => touch(l => notify(resignPlayer(l, p.id)))}>Re-sign {money(resignAsk(p))}</button>}
        <button className="btn px-2! py-0.5! text-xs" onClick={() => touch(l => notify(releasePlayer(l, p.id)))}>Release</button>
      </td>
    </tr>
  );
}

export function ProRosterScreen() {
  const lg = useLeague();
  const { touch } = useGame();
  const pc = lg.proCareer!;
  const d = depth(pc);
  const offseason = lg.phase === 'offseason';
  return (
    <div className="space-y-4 max-w-6xl">
      <Section title={`${PRO_TEAMS[pc.team]} roster`} right={
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pc.auto} onChange={e => { const v = e.target.checked; touch(l => { l.proCareer!.auto = v; }); }} />Auto helper</label>}>
        <p className="text-sm text-slate-300 mb-2">Team strength {Math.round(rosterRating(pc))} · {pc.roster.length} of {PC.rosterMax} players · cap {money(payroll(pc))} of {money(PC.cap)}. The best players at each spot start (● marks starters). Young players grow toward their potential; players past 30 slow down.
          {pc.auto ? ' The auto helper re-signs the players worth keeping, drafts and signs free agents for you.' : ' Contracts that end must be re-signed in the offseason, or the player leaves.'}</p>
        <table className="grid">
          <thead><tr><th>Pos</th><th>Name</th><th className="text-right">OVR</th><th className="text-right max-md:hidden!">Pot</th><th className="text-right">Age</th><th className="text-right">Salary</th><th className="text-right">Yrs</th><th className="max-md:hidden!">College</th><th /></tr></thead>
          <tbody>{SLOTS.flatMap(s => d[s].map(p => <PlayerRow key={p.id} lg={lg} p={p} offseason={offseason} />))}</tbody>
        </table>
      </Section>
    </div>
  );
}

export function ProMarketScreen() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const pc = lg.proCareer!;
  const [tab, setTab] = useState<'draft' | 'fa'>(pc.fa.length ? 'fa' : 'draft');
  const prospects = draftProspects(lg, 80);
  const d = depth(pc);
  const myDrafts = lg.drafts.slice(-3).reverse().map(dr => ({ season: dr.season, picks: dr.picks.filter(p => p[6] === pc.team) }));
  return (
    <div className="space-y-4 max-w-6xl">
      <div className="flex gap-2"><button className={`btn ${tab === 'draft' ? 'btn-primary' : ''}`} onClick={() => setTab('draft')}>Draft board</button><button className={`btn ${tab === 'fa' ? 'btn-primary' : ''}`} onClick={() => setTab('fa')}>Free agents ({pc.fa.length})</button></div>
      {tab === 'draft' ? (
        <>
          <Section title="Draft board">
            <p className="text-sm text-slate-300 mb-2">These are the college players likely to enter the next draft (after the college season, on the Departures step). Star the ones you want: when it's your pick, your team takes the best starred player still there. With no stars left, your staff picks by need. Worst pro record picks first. College stars start {PC.rookieStep} points lower in the pros.</p>
            <table className="grid">
              <thead><tr><th /><th>Pos</th><th>Name</th><th>School</th><th className="text-right">OVR</th><th className="text-right max-md:hidden!">Pot</th><th className="text-right max-md:hidden!">Year</th><th className="max-md:hidden!">Your weakest starter</th></tr></thead>
              <tbody>
                {prospects.map(p => { const on = pc.board.includes(p.id); const s = SLOT_OF[p.pos]; const mine = d[s][PC.slots[s] - 1]; return (
                  <tr key={p.id} className="cursor-pointer" onClick={() => touch(l => { const b = l.proCareer!.board; l.proCareer!.board = on ? b.filter(x => x !== p.id) : [...b, p.id]; })}>
                    <td className={on ? 'text-accent' : 'text-slate-600'}>{on ? '★' : '☆'}</td>
                    <td>{p.pos}</td><td className="whitespace-nowrap">{p.first} {p.last}</td><td className="text-sm">{lg.teams[p.teamId - 1].school}</td>
                    <td className="text-right"><Ovr v={p.ovr} /></td><td className="text-right tabular-nums max-md:hidden!">{p.potential}</td><td className="text-right max-md:hidden!">{p.year}</td>
                    <td className="text-sm text-slate-400 max-md:hidden!">{mine ? `${s} ${mine.last} (${mine.ovr})` : `no ${s}`}</td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </Section>
          <Section title="Your recent picks">
            {myDrafts.some(x => x.picks.length) ? myDrafts.map(x => x.picks.length ? (
              <div key={x.season} className="mb-2"><div className="text-xs text-slate-400">{x.season + 1} draft</div>
                <ul className="text-sm">{x.picks.map((p, i) => <li key={i}>Round {p[0]}, pick {p[1]}: {p[3]} {p[2]} ({p[5]} OVR) from {lg.teams[p[4] - 1]?.school}</li>)}</ul></div>
            ) : null) : <p className="text-sm text-slate-400">No picks yet.</p>}
          </Section>
        </>
      ) : (
        <Section title="Free agents" right={pc.fa.length ? <button className="btn" onClick={() => touch(l => { const out = autoSign(l); notify(out.length ? out.join(' ') : 'Nobody worth the money.'); })}>Let the helper sign</button> : undefined}>
          {pc.fa.length ? (
            <>
              <p className="text-sm text-slate-300 mb-2">Free agency is open until the season starts. Cap room: {money(capRoom(pc))}. Roster: {pc.roster.length} of {PC.rosterMax}.</p>
              <table className="grid">
                <thead><tr><th>Pos</th><th>Name</th><th className="text-right">OVR</th><th className="text-right">Age</th><th className="text-right">Asks</th><th className="text-right">Yrs</th><th className="max-md:hidden!">Your weakest starter</th><th /></tr></thead>
                <tbody>
                  {pc.fa.map(p => { const mine = d[p.pos][PC.slots[p.pos] - 1]; return (
                    <tr key={p.id}>
                      <td>{p.pos}</td><td className="whitespace-nowrap">{p.first} {p.last}</td><td className="text-right"><Ovr v={p.ovr} /></td><td className="text-right">{p.age}</td>
                      <td className="text-right tabular-nums whitespace-nowrap">{money(p.salary)}</td><td className="text-right">{p.years}</td>
                      <td className="text-sm text-slate-400 max-md:hidden!">{mine ? `${mine.last} (${mine.ovr})` : 'none'}</td>
                      <td className="text-right"><button className="btn px-2! py-0.5! text-xs" disabled={p.salary > capRoom(pc)} onClick={() => touch(l => notify(signFreeAgent(l, p.id)))}>Sign</button></td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </>
          ) : <p className="text-sm text-slate-400">Free agency opens after the draft (the Departures step of the offseason) and closes when the new season starts.</p>}
        </Section>
      )}
    </div>
  );
}
