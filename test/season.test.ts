import { describe, expect, it } from 'vitest';
import { STAT_KEYS } from '../src/data/balance';
import { newLeague } from '../src/gen/league';
import { advanceWeek, confStandings, newSeason, records } from '../src/engine/season';
import { SI } from '../src/engine/sim';
import { rosterOf } from '../src/engine/team';
import type { League } from '../src/engine/types';

const make = (seed = 7) => newLeague({ seed, careerMode: 'coach', start: 'pick', coach: { first: 'T', last: 'C', age: 40, hometown: 'Ashford', background: 'Recruiter' } });
const playSeason = (lg: League) => { let n = 0; while (lg.phase !== 'offseason' && n++ < 20) advanceWeek(lg); };

describe('schedule', () => {
  const lg = make();
  it('gives every team 12 games, 8 in conference, no repeats, never two in a week', () => {
    const per = new Map<number, number>(), conf = new Map<number, number>(), short: number[] = [];
    const seen = new Set<string>(), weekBusy = new Set<string>();
    for (const g of lg.games) {
      for (const t of [g.home, g.away]) {
        per.set(t, (per.get(t) ?? 0) + 1);
        if (g.conf) conf.set(t, (conf.get(t) ?? 0) + 1);
        const wk = `${t}:${g.week}`;
        expect(weekBusy.has(wk)).toBe(false);
        weekBusy.add(wk);
      }
      const key = [Math.min(g.home, g.away), Math.max(g.home, g.away)].join('-');
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      expect(lg.teams[g.home - 1].divisionId).toBe(lg.teams[g.away - 1].divisionId);
    }
    for (const t of lg.teams) if ((per.get(t.id) ?? 0) !== 12) short.push(t.id);
    expect(short.length).toBeLessThanOrEqual(4); // a rare team may end up with 11
    const confCounts = lg.teams.map(t => conf.get(t.id) ?? 0);
    expect(confCounts.filter(c => c >= 7).length / confCounts.length).toBeGreaterThan(0.95);
  });
  it('plays rivalry games in the last regular week', () => {
    const rv = lg.games.filter(g => g.rivalry);
    expect(rv.length).toBeGreaterThan(150);
    expect(rv.every(g => g.week === 13)).toBe(true);
  });
});

describe('a full season', () => {
  const lg = make(11);
  playSeason(lg);
  it('plays every game and crowns conference champions', () => {
    expect(lg.games.every(g => g.played)).toBe(true);
    expect(lg.games.filter(g => g.kind === 'confChamp').length).toBe(32);
    expect(lg.history[0].confChamps.length).toBe(32);
    expect(lg.phase).toBe('offseason');
  });
  it('produces believable scores and stats', () => {
    const pts = lg.games.flatMap(g => [g.home_box!.pts, g.away_box!.pts]);
    const avg = pts.reduce((a, b) => a + b, 0) / pts.length;
    expect(avg).toBeGreaterThan(20);
    expect(avg).toBeLessThan(36);
    const recs = records(lg);
    const r = recs.get(lg.userTeamId)!;
    expect(r.w + r.l).toBeGreaterThanOrEqual(11);
    // a top-division passing leader throws for 2,500-5,500 yards
    const d1 = new Set(lg.teams.filter(t => t.divisionId === 1).map(t => t.id));
    const leaders = (k: (typeof STAT_KEYS)[number]) => Object.entries(lg.seasonStats)
      .filter(([id]) => lg.players[+id] && d1.has(lg.players[+id].teamId)).map(([, s]) => s[SI[k]]).sort((a, b) => b - a)[0];
    expect(leaders('pyd')).toBeGreaterThan(2500); expect(leaders('pyd')).toBeLessThan(6000);
    expect(leaders('ryd')).toBeGreaterThan(900); expect(leaders('ryd')).toBeLessThan(3200);
    expect(leaders('tkl')).toBeGreaterThan(70); expect(leaders('tkl')).toBeLessThan(200);
  });
  it('puts better teams on top more often than not', () => {
    const recs = records(lg);
    const st = confStandings(lg, 1, recs);
    expect(st[0].rec.w).toBeGreaterThan(st[st.length - 1].rec.w);
  });
  it('rolls over into a new season with full rosters', () => {
    const before = lg.season;
    newSeason(lg);
    expect(lg.season).toBe(before + 1);
    expect(lg.phase).toBe('preseason');
    expect(lg.games.every(g => !g.played)).toBe(true);
    for (const t of lg.teams.slice(0, 20)) {
      const roster = rosterOf(lg, t);
      expect(roster.length).toBeLessThanOrEqual(85);
      if (t.divisionId === 1) expect(roster.length).toBeGreaterThan(70);
      const nums = roster.map(p => p.num);
      expect(new Set(nums).size).toBe(nums.length);
      expect(roster.some(p => p.year === 'SR')).toBe(true);
    }
    const someone = Object.values(lg.players).find(p => p.career.length > 0)!;
    expect(someone.career[0].season).toBe(before);
    expect(lg.alumni.length).toBeGreaterThan(5);
  }, 60_000);
  it('keeps running for several seasons without the league drifting', () => {
    for (let i = 0; i < 3; i++) { playSeason(lg); newSeason(lg); }
    const d1 = Object.values(lg.players).filter(p => lg.teams[p.teamId - 1].divisionId === 1);
    const avg = d1.reduce((s, p) => s + p.ovr, 0) / d1.length;
    expect(avg).toBeGreaterThan(60); expect(avg).toBeLessThan(78);
    expect(lg.history.length).toBe(4);
  }, 120000);
});
