import { describe, expect, it } from 'vitest';
import { newLeague, setUserTeam } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { refreshRating, startProCareer } from '../src/engine/proCareer';
import { finishProLive, nextProGame, proGameLeague, startProLive } from '../src/engine/proLive';
import { proSeasonOver } from '../src/engine/pro';
import { simLive } from '../src/engine/pbp';
import { makeRng } from '../src/engine/rng';
import { PRO } from '../src/data/balance';

const opts = { seed: 33, coach: { first: 'Live', last: 'Pro', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const };

describe('live pro games', () => {
  it('plays your pro games live, playoffs included, and the season uses those scores', () => {
    const lg = newLeague(opts);
    setUserTeam(lg, lg.teams.find(t => t.divisionId === 1)!.id);
    lg.settings.gameMode = 'instant';
    advanceWeek(lg); // preseason -> week 1
    startProCareer(lg, 20, 6e6);
    const pc = lg.proCareer!;
    pc.callGames = true;
    for (const p of pc.roster) p.ovr = Math.max(p.ovr, 95); // a powerhouse, so it makes the playoffs
    refreshRating(lg);
    let played = 0, playoff = 0;
    for (let guard = 0; guard < 40 && !proSeasonOver(lg); guard++) {
      const s = nextProGame(lg);
      if (s) {
        const live = startProLive(lg, 1234 + guard)!;
        const L = proGameLeague(lg)!;
        expect(L.teams.length).toBe(2);
        expect(L.teams[L.userTeamId - 1].school).toContain(' ');
        simLive(L, live.game);
        expect(live.game.phase).toBe('over');
        const us = s.h === pc.team ? live.game.home_box.pts : live.game.away_box.pts;
        const them = s.h === pc.team ? live.game.away_box.pts : live.game.home_box.pts;
        const wasPlayoff = finishProLive(lg, makeRng(guard));
        played++;
        if (wasPlayoff) {
          playoff++;
          const g = lg.pro!.playoffs.find(x => x.round === s.round && (x.w === pc.team || x.l === pc.team))!;
          expect(g.ws).toBe(Math.max(us, them));
          continue;
        }
        advanceWeek(lg);
        const g = lg.pro!.games.find(x => x.week === s.week && (x.h === pc.team || x.a === pc.team))!;
        expect(s.h === pc.team ? g.hs : g.as).toBe(us);
        expect(pc.last?.us).toBe(us);
        expect(pc.last?.lines.some(l => l.includes('passing yards'))).toBe(true);
      } else advanceWeek(lg);
    }
    expect(proSeasonOver(lg)).toBe(true);
    expect(played).toBeGreaterThanOrEqual(PRO.weeks); // 13 regular-season weeks here, plus at least one playoff game
    expect(playoff).toBeGreaterThanOrEqual(1);
    expect(lg.pro!.playoffs.length).toBe(7);
  }, 120_000);
});
