import { useState } from 'react';
import { COACH, HC_PERKS, JOB } from '../../data/balance';
import { bonusProgress } from '../../engine/bonusGoals';
import { records } from '../../engine/season';
import { BONUS_GOALS } from '../../data/balance';
import { acceptJob, buyCoachPerk, coachPerkBlocked, coachXpNext, goalReward, userCoach } from '../../engine/program';
import { MoveUpSection } from './MoveUpSection';
import { ProOfferSection, RetireSection } from './RetireSection';
import { TalksSection } from './TalksSection';
import { DropWarning } from '../components/DropWarning';
import { fmtMoney } from '../../engine/team';
import { COACH_FACES, Face, faceIndex, Logo, PrestigeStars, Section, Stat, Tip } from '../components/common';
import { useGame, useLeague } from '../store';

export function JobScreen() {
  const lg = useLeague();
  const { touch, notify } = useGame();
  const job = lg.job;
  const c = userCoach(lg);
  const t = lg.teams[lg.userTeamId - 1];
  const program = lg.settings.careerMode === 'program';
  const canPickGoal = lg.phase === 'preseason';
  const sec = job.security;
  // the perk list is long: it opens by itself only when there are points to spend by hand
  const [showPerks, setShowPerks] = useState<boolean | null>(null);
  const perksOpen = showPerks ?? (!!c.perkPts && !lg.staffAuto);
  const secColor = sec >= 70 ? 'bg-emerald-400' : sec >= 45 ? 'bg-yellow-300' : sec >= JOB.fireBelow + 5 ? 'bg-orange-400' : 'bg-red-500';
  return (
    <div className="space-y-5 max-w-6xl">
      <DropWarning />
      <TalksSection />
      <ProOfferSection />
      {job.successors?.length ? <RetireSection /> : null}
      {job.fired && job.offers.length > 0 && (
        <div className="panel border-bad px-4 py-3">
          <div className="font-display text-xl text-bad">You've been fired</div>
          <p className="text-sm text-slate-300">Pick one of the job offers below. If you don't, you'll take the first one when the new season starts.</p>
        </div>
      )}

      <Section title={program ? 'Fan and booster confidence' : 'Job security'}>
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <div className="h-4 rounded bg-slate-700 overflow-hidden relative">
              <div className={`h-full ${secColor}`} style={{ width: `${sec}%` }} />
              {!program && <div className="absolute top-0 bottom-0 w-0.5 bg-white/70" style={{ left: `${JOB.fireBelow}%` }} title="Below this line you get fired" />}
            </div>
            <div className="flex justify-between text-xs text-slate-500 mt-1"><span>0</span>{!program && <span>Fired below {JOB.fireBelow}</span>}<span>100</span></div>
          </div>
          <div className="font-display text-4xl w-20 text-right">{sec}</div>
        </div>
        <p className="text-xs text-slate-400 mt-2">
          {program
            ? 'In Program mode you are the program, so nobody can fire you, but this shows how happy the fans and boosters are.'
            : `Each win above or below what the athletic director expects moves it ${JOB.perWin} points. Meeting your season goal adds ${JOB.goalMet}, missing it costs ${JOB.goalMissed}. A conference title adds ${JOB.confTitle}; ending in the red costs ${JOB.deficit}. Strong security brings extensions and offers from bigger schools.`}
        </p>
      </Section>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Expected wins" value={job.expectedWins} tip="What the athletic director expects this season, based on your roster against your conference." />
        <Stat label="Contract" value={program ? 'Open-ended' : `${job.contractYears} yr${job.contractYears === 1 ? '' : 's'}`} />
        <Stat label="Your salary" value={fmtMoney(job.salary)} />
        <Stat label="Coaching prestige" value={c.prestige} tip="How the coaching world sees you. Better schools only hire coaches with enough prestige." />
      </div>

      <Section title={`Season goal${canPickGoal ? ': pick one before week 1' : ''}`}>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {job.goalOptions.map(g => (
            <button key={g.id} disabled={!canPickGoal} onClick={() => touch(l => { l.job.goal = g; })}
              className={`text-left rounded-lg border px-3 py-2 ${job.goal?.id === g.id ? 'border-accent bg-accent/10' : 'border-line bg-panel2'} ${canPickGoal ? 'hover:border-accent' : job.goal?.id !== g.id ? 'opacity-50' : ''}`}>
              <div className="font-semibold">{g.text}</div>
              <div className="text-xs text-good">Booster club pays {fmtMoney(goalReward(lg, g))}</div>
              {job.goal?.id === g.id && <div className="text-[10px] uppercase text-accent">Your goal</div>}
            </button>
          ))}
        </div>
        {job.bonusGoals?.length ? (
          <div className="mt-4">
            <div className="text-sm font-semibold mb-1">Bonus goals <span className="text-xs font-normal text-slate-400">(all three count; a reward if met, nothing lost if missed)</span></div>
            <div className="grid sm:grid-cols-3 gap-2">
              {job.bonusGoals.map(g => { const pr = bonusProgress(lg, g, records(lg).get(lg.userTeamId)); const done = g.met ?? pr.done; return (
                <div key={g.id} className={`rounded-lg border px-3 py-2 ${done ? 'border-good bg-good/10' : 'border-line bg-panel2'}`}>
                  <div className="font-semibold text-sm">{done ? '✓ ' : ''}{g.text}</div>
                  {pr.now !== null && <div className="text-xs text-slate-400">So far: {pr.now.toLocaleString()}{g.kind === 'defense' ? ' allowed' : ` of ${g.target.toLocaleString()}`}</div>}
                  {g.met === false && <div className="text-xs text-slate-500">Missed (no penalty)</div>}
                  <div className="text-xs text-good">Pays {fmtMoney(g.reward)}, coach XP and +{BONUS_GOALS.security} {program ? 'confidence' : 'security'}</div>
                </div>
              ); })}
            </div>
          </div>
        ) : <p className="text-xs text-slate-500 mt-3">Bonus goals start with the next season.</p>}
        <p className="text-xs text-slate-400 mt-2">Meet it for +{JOB.goalMet} {program ? 'confidence' : 'job security'}, bonus coach XP and staff XP, and the booster club's cash reward at the end of the season. The first option is picked for you if you don't choose.</p>
      </Section>

      <div className="grid md:grid-cols-2 gap-5">
        <Section title="You, the head coach">
          <div className="flex items-center gap-3 mb-3">
            <Face kind="coach" id={c.id} face={c.face} size={64} className="border-2 border-line" />
            <div className="flex-1">
              <div className="font-semibold text-lg flex items-center gap-2"><Logo team={t} size={22} />{c.first} {c.last}</div>
              <div className="text-xs text-slate-400">Age {c.age} · {c.background ?? 'Coach'} · {t.school}</div>
              <div className="flex gap-1 mt-1">
                <button className="btn text-xs py-0.5!" title="Pick a different face" onClick={() => touch(l => { const x = l.coaches.find(k => k.id === c.id)!; x.face = (faceIndex('coach', x.id, x.face) + COACH_FACES - 1) % COACH_FACES; })}>◂ Face</button>
                <button className="btn text-xs py-0.5!" title="Pick a different face" onClick={() => touch(l => { const x = l.coaches.find(k => k.id === c.id)!; x.face = (faceIndex('coach', x.id, x.face) + 1) % COACH_FACES; })}>Face ▸</button>
              </div>
            </div>
          </div>
          <div className="text-sm space-y-1">
            <div>Level <b>{c.level}</b> <span className="text-xs text-slate-400">({c.xp}/{coachXpNext(c.level)} XP)</span></div>
            <div className="h-2 rounded bg-slate-700 overflow-hidden"><div className="h-full bg-sky-400" style={{ width: `${c.xp / coachXpNext(c.level) * 100}%` }} /></div>
            <div>Career record: <b>{c.record?.w ?? 0}-{c.record?.l ?? 0}</b>, {c.record?.titles ?? 0} conference title{c.record?.titles === 1 ? '' : 's'}</div>
          </div>
          <div className="mt-3">
            <div className="flex items-center gap-2 mb-1">
              <div className="text-xs uppercase tracking-wider text-slate-400 flex-1">Perks {c.perkPts ? <span className="text-accent">· {c.perkPts} point{c.perkPts > 1 ? 's' : ''} to spend</span> : <span className="normal-case tracking-normal">· {(n => `${n} rank${n === 1 ? "" : "s"} bought`)(Object.values(c.perks ?? {}).reduce((a, b) => a + b, 0))}</span>}</div>
              <button className="btn text-xs py-0.5!" onClick={() => setShowPerks(v => !v)}>{perksOpen ? 'Hide perks' : 'Show perks'}</button>
            </div>
            {perksOpen && <>
            <div className="grid gap-1.5">
              {Object.entries(HC_PERKS).map(([id, p]) => {
                const rank = c.perks?.[id] ?? 0;
                const why = coachPerkBlocked(lg, id);
                const can = !why;
                return (
                  <div key={id} className="flex items-center gap-2 rounded border border-line bg-panel2 px-2 py-1.5">
                    <div className="flex-1"><div className="text-sm font-semibold">{p.name} <span className="text-accent">{'★'.repeat(rank)}<span className="text-slate-600">{'★'.repeat(COACH.maxPerkRank - rank)}</span></span></div><div className="text-xs text-slate-400">{p.desc}</div></div>
                    <button className="btn text-xs py-0.5!" disabled={!can} title={why || `Costs ${COACH.rankCost[rank]} point${COACH.rankCost[rank] > 1 ? 's' : ''}`} onClick={() => touch(l => { if (buyCoachPerk(l, id)) notify(`${p.name} is now rank ${rank + 1}.`); })}>{rank >= COACH.maxPerkRank ? 'Max' : `+ Rank (${COACH.rankCost[rank]})`}</button>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 mt-1">You earn XP from wins, finished seasons, goals and titles. Each level gives {COACH.pointsPerLevel} points and each conference title {COACH.pointsPerTitle} more. Ranks 3, 4 and 5 cost more and need coach levels {COACH.rankLevel[2]}, {COACH.rankLevel[3]} and {COACH.rankLevel[4]}. With Auto-manage staff on (Staff screen) points are spent for you.</p>
            </>}
          </div>
        </Section>

        <div className="space-y-5">
          <Section title="Job offers">
            {program ? <p className="text-sm text-slate-400">Program mode: you stay with {t.school} for good.</p>
              : job.offers.length ? (
                <div className="space-y-2">
                  {job.offers.map(o => {
                    const x = lg.teams[o.teamId - 1];
                    return (
                      <div key={o.teamId} className="flex items-center gap-3 rounded-lg border border-line bg-panel2 px-3 py-2">
                        <Logo team={x} size={36} />
                        <div className="flex-1 min-w-0">
                          <div className="font-semibold truncate">{x.school}</div>
                          <div className="text-xs text-slate-400 flex items-center gap-2"><PrestigeStars prestige={x.prestige} /> {lg.divisions[x.divisionId - 1].name} · {fmtMoney(o.salary)}/yr</div>
                        </div>
                        <button className="btn btn-primary text-xs" title="Move to this school. Your staff stays behind; your new school's staff is yours."
                          onClick={() => touch(l => notify(acceptJob(l, o.teamId)))}>Take the job</button>
                      </div>
                    );
                  })}
                  <p className="text-xs text-slate-400">Offers last until the new season starts. Your assistants stay at their school; you inherit the new school's staff.</p>
                </div>
              ) : <p className="text-sm text-slate-400"><Tip tip={`Offers come in the offseason when your job security is ${JOB.offerAbove}+ and your coaching prestige is high enough for a bigger school.`}>No offers right now.</Tip></p>}
          </Section>
          <Section title="Last season's review">
            {job.review?.length ? <ul className="text-sm space-y-1 list-disc pl-5">{job.review.map((x, i) => <li key={i}>{x}</li>)}</ul>
              : <p className="text-sm text-slate-400">The athletic director reviews your season at the start of the offseason.</p>}
          </Section>
        </div>
      </div>
      {!job.successors?.length && <RetireSection />}
      <MoveUpSection />
    </div>
  );
}
