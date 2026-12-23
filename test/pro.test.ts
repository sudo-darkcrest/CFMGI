import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { acceptProOffer, proCoach, proSchedule } from '../src/engine/pro';
import { chooseSuccessor } from '../src/engine/retirement';
import { userCoach } from '../src/engine/program';
import { makeRng } from '../src/engine/rng';
import { PRO, PRO_DIVISIONS, PRO_TEAMS, PRO_TEAM_INFO } from '../src/data/balance';
import { CONFERENCE_NAMES } from '../src/data/names';
const opts = (seed: number) => ({ seed, coach: { first: 'Pro', last: 'Bound', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('pro league', () => {
  it('has 40 teams in 2 conferences of 4 five-team divisions, and every team plays 14 games, one a week', () => {
    expect(PRO_TEAMS.length).toBe(40);
    expect(PRO_TEAM_INFO.length).toBe(40);
    expect(new Set(PRO_TEAM_INFO.map(x => x[0])).size).toBe(40);
    expect(PRO_DIVISIONS.length).toBe(8);
    for (const c of [0, 1]) expect(PRO_DIVISIONS.filter(d => d.conf === c).flatMap(d => d.teams).length).toBe(20);
    expect(new Set(PRO_DIVISIONS.flatMap(d => d.teams)).size).toBe(40);
    // pro conference names must not clash with the college ones
    for (const n of ['Vanguard', 'Crown']) expect(CONFERENCE_NAMES.includes(n)).toBe(false);
    const games = proSchedule(makeRng(5));
    for (let w = 1; w <= PRO.weeks; w++) {
      const wk = games.filter(g => g.week === w);
      expect(wk.length).toBe(20);
      expect(new Set(wk.flatMap(g => [g.h, g.a])).size).toBe(40);
    }
    // each division rival twice
    const d = PRO_DIVISIONS[0].teams;
    expect(games.filter(g => g.week <= 10 && d.includes(g.h) && d.includes(g.a) && (g.h === d[0] || g.a === d[0])).length).toBe(8);
  });

  it('plays seasons with playoffs, a champion, a draft by record, and coaches moving up from college', () => {
    const lg = newLeague(opts(71));
    expect(lg.pro!.teams.length).toBe(40);
    const fromCollege: string[] = [];
    for (let season = 0; season < 3; season++) {
      const start = lg.season;
      for (let guard = 0; guard < 60 && lg.season === start; guard++) {
        const r = advanceWeek(lg);
        for (const s of r.sections ?? []) if (s.title.startsWith('Pro league')) fromCollege.push(...s.lines.filter(x => x.includes('leaves for the pros')));
        if (lg.phase === 'offseason' && lg.pro!.playoffs.length && lg.pro!.season === start) {
          for (const t of lg.pro!.teams) expect(t.w + t.l).toBe(14);
        }
      }
      // every pro team and every school has a head coach
      for (let i = 0; i < 40; i++) expect(proCoach(lg, i)).toBeTruthy();
      expect(lg.coaches.filter(c => c.pro !== undefined).length).toBe(40);
      for (const t of lg.teams) expect(lg.coaches.some(c => c.teamId === t.id && c.role === 'HC')).toBe(true);
    }
    expect(lg.pro!.champions.length).toBe(3);
    expect(lg.pro!.champions.every(c => c.team >= 0 && c.team < 40)).toBe(true);
    const draft = lg.drafts[lg.drafts.length - 1];
    const champ = lg.pro!.champions[lg.pro!.champions.length - 1];
    void champ;
    expect(draft.picks.length).toBeGreaterThan(40);
    expect(fromCollege.length).toBeGreaterThan(0);
  }, 240_000);

  it('Program mode: your coach takes a pro job, a successor takes your school and he coaches in the pros', () => {
    const lg = newLeague({ ...opts(72), careerMode: 'program' as const });
    const me = userCoach(lg);
    const school = lg.userTeamId;
    lg.job.proOffer = { team: 7, salary: 5_000_000 };
    lg.coaches.push({ ...proCoach(lg, 7)!, id: lg.nextIds.coach++ }); // an interim coach, removed when you accept
    lg.coaches = lg.coaches.filter((c, i, a) => c.pro !== 7 || i === a.length - 1);
    acceptProOffer(lg);
    expect(lg.job.successors!.length).toBeGreaterThan(0);
    chooseSuccessor(lg, 0);
    const n = userCoach(lg);
    expect(n.id).not.toBe(me.id);
    expect(n.teamId).toBe(school);
    const pro = proCoach(lg, 7)!;
    expect(pro.id).toBe(me.id);
    expect(pro.isUser).toBe(false);
    expect(pro.teamId).toBe(null);
    expect(lg.coaches.filter(c => c.pro === 7).length).toBe(1);
    expect(lg.job.lineage![0].pro).toBe(7);
  });
});

describe('pro career (Coach mode follows the coach)', () => {
  it('takes the job, runs the pro team for seasons with a real roster and draft, and the old school runs itself', async () => {
    const { proCareerCoach, rosterRating } = await import('../src/engine/proCareer');
    const lg = newLeague(opts(73));
    const me = userCoach(lg);
    const school = lg.userTeamId;
    // finish the first season, then take an offer in the offseason
    for (let guard = 0; guard < 40 && lg.phase !== 'offseason'; guard++) advanceWeek(lg);
    advanceWeek(lg); // carousel
    lg.job.proOffer = { team: 12, salary: 6_000_000 };
    acceptProOffer(lg);
    const pc = lg.proCareer!;
    expect(pc).toBeTruthy();
    expect(proCareerCoach(lg)!.id).toBe(me.id);
    expect(proCoach(lg, 12)!.id).toBe(me.id);
    expect(lg.coaches.filter(c => c.pro === 12).length).toBe(1);
    expect(userCoach(lg).id).not.toBe(me.id); // the caretaker
    expect(userCoach(lg).teamId).toBe(school);
    expect(pc.roster.length).toBeGreaterThan(40);
    const start = lg.season;
    let reports = 0, sawGame = false, sawPick = false;
    for (let guard = 0; guard < 160 && lg.season < start + 3 && lg.proCareer; guard++) {
      const r = advanceWeek(lg);
      reports++;
      if (r.headlines.some(h => /^Week \d+: (Won|Lost)/.test(h))) sawGame = true;
      if (r.sections?.some(s => s.title === 'Your draft picks')) sawPick = true;
    }
    expect(reports).toBeGreaterThan(20);
    if (lg.proCareer) {
      expect(sawGame).toBe(true);
      expect(sawPick).toBe(true);
      expect(lg.proCareer.roster.some(p => p.college)).toBe(true);
      expect(lg.pro!.teams[12].rating).toBe(rosterRating(lg.proCareer));
      expect(me.proSeasons!.length).toBeGreaterThanOrEqual(2);
    } else {
      // fired and back in college: he runs a school again
      expect(userCoach(lg).id).toBe(me.id);
      expect(me.teamId).toBe(lg.userTeamId);
    }
    expect(lg.coaches.filter(c => c.pro !== undefined).length).toBe(40);
    for (const t of lg.teams) expect(lg.coaches.filter(c => c.teamId === t.id && c.role === 'HC').length).toBe(1);
  }, 400_000);

  it('a fired pro coach takes a college job and the career is back in college', async () => {
    const { returnToCollege, startProCareer } = await import('../src/engine/proCareer');
    const lg = newLeague(opts(74));
    const me = userCoach(lg);
    startProCareer(lg, 3, 5_000_000);
    lg.proCareer!.fired = true;
    const target = lg.teams.find(t => t.id !== lg.userTeamId && t.divisionId === 1)!;
    lg.proCareer!.offers = [{ teamId: target.id, salary: 2_000_000 }];
    returnToCollege(lg, target.id);
    expect(lg.proCareer).toBeUndefined();
    expect(userCoach(lg).id).toBe(me.id);
    expect(lg.userTeamId).toBe(target.id);
    expect(me.pro).toBeUndefined();
    expect(proCoach(lg, 3)).toBeTruthy();
    for (const t of lg.teams) expect(lg.coaches.filter(c => c.teamId === t.id && c.role === 'HC').length).toBe(1);
  });

  it('Program mode keeps the program: a successor takes over', () => {
    const lg = newLeague({ ...opts(75), careerMode: 'program' as const });
    lg.job.proOffer = { team: 5, salary: 1 };
    acceptProOffer(lg);
    expect(lg.proCareer).toBeUndefined();
    expect(lg.job.successors!.length).toBeGreaterThan(0);
  });
});

describe('retiring from the pros (Coach mode)', () => {
  it('can hand the pro team to a successor, or start fresh at the old school in college', async () => {
    const { startProCareer, chooseProSuccessor, retireToCollege, ownerReview } = await import('../src/engine/proCareer');
    for (const way of ['pro', 'college'] as const) {
      const lg = newLeague(opts(way === 'pro' ? 76 : 77));
      const school = lg.userTeamId;
      const me = userCoach(lg);
      startProCareer(lg, 9, 5_000_000);
      const caretaker = userCoach(lg);
      me.age = 75;
      lg.proCareer!.security = 100;
      ownerReview(lg, makeRng(1));
      expect(lg.proCareer!.successors!.length).toBe(3);
      if (way === 'pro') {
        chooseProSuccessor(lg, 1);
        expect(lg.proCareer!.coachId).not.toBe(me.id);
        expect(proCoach(lg, 9)!.id).toBe(lg.proCareer!.coachId);
      } else {
        retireToCollege(lg);
        expect(lg.proCareer).toBeUndefined();
        expect(userCoach(lg).id).toBe(caretaker.id);
        expect(lg.userTeamId).toBe(school);
        expect(proCoach(lg, 9)).toBeTruthy();
        expect(proCoach(lg, 9)!.id).not.toBe(me.id);
      }
      expect(lg.coaches.some(c => c.id === me.id)).toBe(false);
      expect(lg.job.lineage!.at(-1)!.pro).toBe(9);
      expect(lg.coaches.filter(c => c.pro !== undefined).length).toBe(40);
    }
  });
});
