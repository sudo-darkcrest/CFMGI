import { describe, expect, it } from 'vitest';
import { DRAFT } from '../src/data/balance';
import { newLeague } from '../src/gen/league';
import { advanceWeek, newSeason } from '../src/engine/season';
import { migrate } from '../src/engine/migrate';
import { atRisk, nilRecruit, portalAction, retentionMeeting } from '../src/engine/portal';
import { formationProblem, registerCustomPlays, teamBook } from '../src/engine/customPlays';
import { sandbox } from '../src/engine/pbp';
import { bracketOrder } from '../src/engine/postseason';
import type { CustomPlay, League } from '../src/engine/types';

const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('depth layer', () => {
  const lg = newLeague(opts(31));
  it('seeds brackets in the standard order', () => {
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('plays bowls and a playoff, crowns champions and hands out awards', () => {
    let n = 0;
    while (lg.phase !== 'offseason' && n++ < 30) advanceWeek(lg);
    expect(lg.post!.brackets).toHaveLength(3);
    for (const b of lg.post!.brackets) { expect(b.seeds).toHaveLength(12); expect(b.champion).toBeGreaterThan(0); }
    const bowls = lg.games.filter(g => g.kind === 'bowl');
    expect(bowls.length).toBeGreaterThan(20);
    expect(bowls.every(g => g.played)).toBe(true);
    // the champion tops the final poll
    const champ = lg.post!.brackets[0].champion!;
    expect(lg.polls[lg.polls.length - 1][0][0]).toBe(champ);
    const aw = lg.awards[0];
    expect(aw.list.filter(e => e.k === 'poy')).toHaveLength(3);
    expect(aw.list.filter(e => e.k === 'aa1' && e.d === 1)).toHaveLength(25);
    expect(aw.list.some(e => e.k === 'ac')).toBe(true);
    expect(Object.values(lg.players).some(p => p.abilities.length > 0)).toBe(true);
  }, 120000);

  it('retention meetings and NIL work', () => {
    const risky = atRisk(lg);
    if (risky.length) { const msg = retentionMeeting(lg, risky[0].p.id); expect(msg).not.toBe(''); expect(lg.portal.met[risky[0].p.id]).toBeTruthy(); }
    const pr = Object.values(lg.recruiting.prospects).find(p => !p.signed && p.p.stars === 3);
    if (pr) { nilRecruit(lg, pr.p.id); expect(lg.nil.spent).toBeGreaterThan(0); }
  });

  it('runs the draft and the transfer portal in the offseason', () => {
    advanceWeek(lg); // coaching carousel
    advanceWeek(lg); // departures and draft, portal opens
    expect(lg.drafts[0].picks).toHaveLength(DRAFT.rounds * DRAFT.perRound);
    expect(lg.portal.entries.length).toBeGreaterThan(100);
    const target = lg.portal.entries.find(e => e.from !== lg.userTeamId)!;
    expect(portalAction(lg, target.pid, 'offer')).toContain('Offered');
    const before = lg.teams[lg.userTeamId - 1].roster.length;
    const r = advanceWeek(lg); // portal closes
    expect(r.title).toBe('Transfer portal');
    expect(lg.portal.entries).toHaveLength(0);
    expect(lg.teams[lg.userTeamId - 1].roster.length).toBeGreaterThanOrEqual(before);
    newSeason(lg);
    expect(lg.phase).toBe('preseason');
    expect(lg.post).toBeNull();
    for (const t of lg.teams) expect(t.roster.length).toBeLessThanOrEqual(85);
  }, 60000);

  it('designs a play, checks the formation and tests it in the sandbox', () => {
    const play: CustomPlay = {
      id: 't1', name: 'Test Shot', kind: 'pass', playAction: false, reads: ['WR1', 'TE'],
      spots: [['QB', -5, 0], ['RB', -5, 2], ['WR1', 0, -22], ['WR2', 0, 22], ['WR3', -1, -15], ['TE', 0, 6], ['LT', 0, -4], ['LG', 0, -2], ['C', 0, 0], ['RG', 0, 2], ['RT', 0, 4]],
      routes: { WR1: 'post', WR2: 'go', WR3: 'drag', TE: 'seam', RB: 'block' },
    };
    expect(formationProblem(play.spots)).toBe('');
    expect(formationProblem(play.spots.map(s => (s[0] === 'TE' || s[0] === 'WR1' || s[0] === 'WR2' || s[0] === 'WR3' ? [s[0], -3, s[2]] : s)) as CustomPlay['spots'])).toContain('line');
    lg.customPlays.push(play);
    registerCustomPlays(lg);
    const book = teamBook(lg, lg.teams[lg.userTeamId - 1]);
    expect(book.some(p => p.id === 'custom:t1|custom:t1')).toBe(true);
    const deep = sandbox(lg, 'custom:t1|custom:t1', 'cover0', 2, 300);
    const vs2 = sandbox(lg, 'custom:t1|custom:t1', 'cover4', 2, 300);
    expect(deep.avg).toBeGreaterThan(vs2.avg);
    expect(deep.comp).toBeGreaterThan(0.2);
  });

  it('upgrades a milestone 5 save', () => {
    const old = newLeague(opts(32)) as League;
    const o = old as Partial<League>;
    delete o.post; delete o.awards; delete o.drafts; delete o.portal; delete o.customPlays; delete o.nil;
    old.version = 5; old.phase = 'offseason'; old.offStep = 2;
    migrate(old);
    expect(old.offStep).toBe(3);
    expect(old.awards).toEqual([]);
    expect(old.nil.budget).toBeGreaterThan(0);
  });
});
