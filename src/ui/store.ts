// App state: which screen is open, the loaded league, the save list and the
// account. The league object is the save; every change is saved locally and,
// when logged in, synced to the DL380 accounts server.

import { create } from 'zustand';
import { musicPref } from './music';
import * as acc from '../data/account';
import { deleteSave, listSaves, loadLeague, saveLeague, type SaveSummary } from '../data/db';
import { newLeague, setUserTeam } from '../gen/league';
import { packLeague, unpackLeague } from '../engine/saveCodec';
import { advanceWeek, pendingUserGame, proReport, recordResult, type WeekReport } from '../engine/season';
import { finishProLive, nextProGame, proGameLeague, startProLive } from '../engine/proLive';
import { proPlayoffs } from '../engine/pro';
import { makeRng } from '../engine/rng';
import { gameOf, liveResult, needsUserCall, simLive, startLive, step, type Calls } from '../engine/pbp';
import type { League, NewGameOptions } from '../engine/types';
import { registerCustomPlays } from '../engine/customPlays';
import { registerCustomDefense } from '../engine/customDefense';
import { assignUniqueMascots } from './components/common';

/** The league a live game runs in: your own, or the stand-in league for a pro game. */
export function liveLeague(lg: League): League {
  return (lg.proCareer?.live && proGameLeague(lg)) || lg;
}

/** Finish your live pro game (the coordinators play out what's left). Returns the report for a playoff game; for a regular week, null (play the week next). */
function endProLive(lg: League): WeekReport | null {
  const pc = lg.proCareer!;
  const L = proGameLeague(lg)!;
  if (pc.live!.game.phase !== 'over') simLive(L, pc.live!.game);
  pc.log = [];
  const playoff = finishProLive(lg, makeRng((lg.rngState ^ 0x9e3779b9) >>> 0));
  return playoff ? proReport(lg, { week: lg.week, headlines: [], title: 'Pro playoffs' }) : null;
}

/** Every school gets its own mascot drawing (uploaded logos are kept). */
function applyMascotArt(lg: League) { assignUniqueMascots(lg.teams); }

export type Screen = 'title' | 'newgame' | 'dashboard' | 'roster' | 'schedule' | 'standings' | 'rankings' | 'stats' | 'team' | 'league' | 'settings' | 'live' | 'playbook' | 'recruiting' | 'depth' | 'practice' | 'staff' | 'facilities' | 'finances' | 'job' | 'postseason' | 'awards' | 'portal' | 'history' | 'editor' | 'academy' | 'lifestyle' | 'pro' | 'proRoster' | 'proMarket' | 'gameplan';

interface State {
  screen: Screen;
  league: League | null;
  /** bumps on every league change so components re-render */
  rev: number;
  teamView: number | null;
  playerView: number | null;
  boxView: number | null;
  report: WeekReport | null;
  busy: boolean;
  saves: SaveSummary[];
  toast: string | null;
  user: string | null;
  sync: 'idle' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error';
  syncMsg: string;

  go(screen: Screen): void;
  showTeam(id: number): void;
  /** open the History screen on a team's page */
  historyFor: number | null;
  showHistory(id: number | null): void;
  showPlayer(id: number | null): void;
  showBox(id: number | null): void;
  closeReport(): void;
  /** play the next week; with untilEnd, keep going to the end of the regular season / season */
  advance(untilEnd?: boolean): Promise<void>;
  /** live game: run one snap with the user's calls (anything left out is called by the coordinators) */
  callPlay(calls: Calls): void;
  /** live game: let the coordinators play until the user is needed again (or to the end with toEnd) */
  autoPlay(toEnd?: boolean): void;
  /** live game over: record it, play the rest of the week, show the report */
  finishLive(): Promise<void>;
  /** index of the play shown in the replay (null = latest) */
  replayIndex: number | null;
  /** play one snap with the coordinators' calls (auto play) */
  playOne(): void;
  showReplay(i: number | null): void;
  notify(msg: string): void;
  refreshSaves(): Promise<void>;
  createLeague(opts: NewGameOptions): League;
  startCareer(lg: League, teamId: number): Promise<void>;
  open(id: string): Promise<void>;
  closeLeague(): void;
  /** apply a change to the league, then save */
  update(fn: (lg: League) => void): Promise<void>;
  /** apply a quick change (recruiting clicks, depth chart moves) and save a few seconds later */
  touch(fn: (lg: League) => void): void;
  save(): Promise<void>;
  syncNow(force?: boolean): Promise<void>;
  remove(id: string): Promise<void>;
  exportFile(): Promise<void>;
  importFile(file: File): Promise<void>;
  setUser(user: string | null): void;
}

let lastLiveSave = 0;
let touchTimer: ReturnType<typeof setTimeout> | undefined;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useGame = create<State>((set, get) => ({
  screen: 'title',
  league: null,
  rev: 0,
  teamView: null,
  playerView: null,
  boxView: null,
  report: null,
  replayIndex: null,
  busy: false,
  saves: [],
  toast: null,
  user: acc.account().user,
  sync: 'idle',
  syncMsg: '',

  go: screen => set({ screen, playerView: null, boxView: null }),
  showTeam: id => set({ screen: 'team', teamView: id, playerView: null }),
  historyFor: null,
  showHistory: id => set({ screen: 'history', historyFor: id, playerView: null }),
  showPlayer: id => set({ playerView: id }),
  showBox: id => set({ boxView: id }),
  closeReport: () => set({ report: null }),

  advance: async (untilEnd = false) => {
    const lg = get().league;
    if (!lg || get().busy) return;
    // a game in progress: go back to it (or, for a full sim, let the coordinators finish it)
    if (lg.live) {
      if (!untilEnd) { set({ screen: 'live' }); return; }
      simLive(lg, lg.live);
      recordResult(lg, gameOf(lg, lg.live), liveResult(lg.live));
      delete lg.live;
    }
    const mode = lg.settings.gameMode ?? 'key';
    // your pro team: its games can be played live too (your old school's games are simulated)
    const pc = lg.proCareer;
    if (pc) {
      pc.callGames = mode !== 'instant';
      if (pc.live) {
        if (!untilEnd) { set({ screen: 'live' }); return; }
        const r = endProLive(lg);
        if (r) { set({ rev: get().rev + 1, report: r, screen: 'dashboard' }); await get().save(); return; }
      }
      if (pc.pending && (untilEnd || mode === 'instant')) {
        // play the rest of the bracket without stopping
        pc.callGames = false; pc.log = [];
        delete pc.pending;
        proPlayoffs(lg, makeRng((lg.rngState ^ 0x85ebca6b) >>> 0));
        set({ rev: get().rev + 1, report: proReport(lg, { week: lg.week, headlines: [], title: 'Pro playoffs' }) });
        await get().save();
        return;
      }
      const next = !untilEnd && mode !== 'instant' ? nextProGame(lg) : null;
      if (next) {
        const live = startProLive(lg, (lg.rngState ^ Math.imul(next.week * 64 + next.h, 2654435761)) >>> 0)!;
        simLive(liveLeague(lg), live.game, mode === 'quick' ? undefined : mode);
        set({ screen: 'live', rev: get().rev + 1, replayIndex: null });
        await get().save();
        return;
      }
    }
    const mine = lg.proCareer ? undefined : pendingUserGame(lg);
    if (!untilEnd && mine && mode !== 'instant') {
      const live = startLive(lg, mine, (lg.rngState ^ Math.imul(mine.id, 2654435761)) >>> 0);
      lg.live = live;
      // quick sim plays the whole game at once; the screen then shows the result and the play log
      simLive(lg, live, mode === 'quick' ? undefined : mode);
      set({ screen: 'live', rev: get().rev + 1, replayIndex: null });
      await get().save();
      return;
    }
    set({ busy: true });
    // let the button show its busy state before the work starts
    await new Promise(r => setTimeout(r, 20));
    try {
      const hurt0 = injuredIds(lg);
      let report = advanceWeek(lg);
      const headlines = [...report.headlines];
      if (untilEnd) {
        const stopAt = lg.phase; // regular season: stop before championships; postseason/offseason: one step
        let pause = simPause(lg, hurt0);
        while (!pause && untilEnd && lg.phase === 'regular' && stopAt === 'regular') {
          const hurtBefore = injuredIds(lg);
          report = advanceWeek(lg);
          headlines.push(...report.headlines);
          set({ rev: get().rev + 1 });
          pause = simPause(lg, hurtBefore);
          await new Promise(r => setTimeout(r, 0));
        }
        // stop when something needs the coach: a press conference or off-field event, or a starter badly hurt
        if (pause) { headlines.push(`Sim paused: ${pause}`); if (lg.story?.pending.length) set({ screen: 'dashboard' }); }
      }
      set({ rev: get().rev + 1, report: { ...report, headlines: headlines.slice(-12) }, busy: false });
      await get().save();
    } finally {
      if (get().busy) set({ busy: false });
    }
  },
  callPlay: calls => {
    const real = get().league;
    if (!real) return;
    const lg = liveLeague(real);
    if (!lg.live) return;
    step(lg, lg.live, calls);
    set({ rev: get().rev + 1, replayIndex: null });
  },
  autoPlay: (toEnd = false) => {
    const real = get().league;
    if (!real) return;
    const lg = liveLeague(real);
    if (!lg.live) return;
    const mode = lg.settings.gameMode ?? 'key';
    if (toEnd) simLive(lg, lg.live);
    else {
      // always play at least one snap, then keep going until the user is needed
      if (lg.live.phase !== 'over') step(lg, lg.live);
      if (!needsUserCall(lg, lg.live, mode)) simLive(lg, lg.live, mode === 'quick' || mode === 'instant' ? undefined : mode);
    }
    set({ rev: get().rev + 1, replayIndex: null });
    // saving packs the whole league, so only do it every so often mid-game
    if (lg.live.phase === 'over' || lg.live.log.length - lastLiveSave >= 25) { lastLiveSave = lg.live.log.length; void get().save(); }
  },
  finishLive: async () => {
    const lg = get().league;
    if (lg?.proCareer?.live) {
      const report = endProLive(lg) ?? advanceWeek(lg);
      set({ screen: 'dashboard', rev: get().rev + 1, report, replayIndex: null });
      await get().save();
      return;
    }
    if (!lg?.live) return;
    if (lg.live.phase !== 'over') simLive(lg, lg.live);
    recordResult(lg, gameOf(lg, lg.live), liveResult(lg.live));
    delete lg.live;
    const report = advanceWeek(lg);
    set({ screen: 'dashboard', rev: get().rev + 1, report, replayIndex: null });
    await get().save();
  },
  playOne: () => {
    const real = get().league;
    if (!real) return;
    const lg = liveLeague(real);
    if (!lg.live || lg.live.phase === 'over') return;
    const live = lg.live;
    step(lg, live);
    set({ rev: get().rev + 1, replayIndex: null });
    if ((live.phase as string) === 'over' || live.log.length - lastLiveSave >= 25) { lastLiveSave = live.log.length; void get().save(); }
  },
  showReplay: i => set({ replayIndex: i }),
  notify: msg => {
    clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 3500);
  },

  refreshSaves: async () => set({ saves: await listSaves() }),

  createLeague: opts => { const lg = newLeague(opts); applyMascotArt(lg); lg.settings.music = musicPref(); return lg; },

  startCareer: async (lg, teamId) => {
    if (teamId !== lg.userTeamId) setUserTeam(lg, teamId);
    registerCustomPlays(lg); registerCustomDefense(lg);
    set({ league: lg, screen: 'dashboard', rev: get().rev + 1 });
    await get().save();
  },

  open: async id => {
    const lg = await loadLeague(id);
    if (lg) { registerCustomPlays(lg); registerCustomDefense(lg); }
    // saves started before mascot drawings were on by default: turn them on once
    // every school has its own drawing (fixes older saves where drawings were shared or missing)
    if (lg) applyMascotArt(lg);
    set({ league: lg, screen: 'dashboard', rev: get().rev + 1, sync: 'idle', syncMsg: '' });
  },

  closeLeague: () => { set({ league: null, screen: 'title', playerView: null }); void get().refreshSaves(); },

  update: async fn => {
    const lg = get().league;
    if (!lg) return;
    fn(lg);
    set({ rev: get().rev + 1 });
    await get().save();
  },

  touch: fn => {
    const lg = get().league;
    if (!lg) return;
    fn(lg);
    set({ rev: get().rev + 1 });
    clearTimeout(touchTimer);
    touchTimer = setTimeout(() => void get().save(), 3000);
  },

  save: async () => {
    const lg = get().league;
    if (!lg) return;
    await saveLeague(lg, { dirty: true });
    await get().refreshSaves();
    if (acc.loggedIn()) await get().syncNow();
  },

  syncNow: async (force = false) => {
    const lg = get().league;
    if (!lg || !acc.loggedIn()) return;
    set({ sync: 'syncing', syncMsg: 'Saving to the cloud...' });
    try {
      await acc.upload(lg.id, force);
      set({ sync: 'synced', syncMsg: 'Saved to the cloud' });
    } catch (e) {
      const err = e as acc.ApiError;
      if (err.status === 409) set({ sync: 'conflict', syncMsg: 'This career was changed on another device.' });
      else if (err.status === 0) set({ sync: 'offline', syncMsg: 'Offline: saved on this device only' });
      else if (err.status === 401) set({ sync: 'error', syncMsg: 'Logged out. Log in again to sync.', user: null });
      else set({ sync: 'error', syncMsg: err.message });
    }
    await get().refreshSaves();
  },

  remove: async id => { await deleteSave(id); await get().refreshSaves(); },

  exportFile: async () => {
    const lg = get().league;
    if (!lg) return;
    const bytes = await packLeague(lg);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/gzip' }));
    a.download = `${lg.name.replace(/[^A-Za-z0-9]+/g, '-')}-${lg.season}.gdsave`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },

  importFile: async file => {
    const lg = await unpackLeague(new Uint8Array(await file.arrayBuffer()));
    await saveLeague(lg, { cloudRev: 0, dirty: true });
    await get().refreshSaves();
    get().notify(`Imported ${lg.name}`);
  },

  setUser: user => set({ user, sync: 'idle', syncMsg: '' }),
}));

// back online: send anything saved while offline to the cloud
if (typeof window !== 'undefined') {
  window.addEventListener('online', async () => {
    const st = useGame.getState();
    if (!acc.loggedIn()) return;
    if (st.league) await st.syncNow();
    for (const s of await listSaves()) {
      if (s.dirty && s.id !== st.league?.id) { try { await acc.upload(s.id); } catch { /* try again next time */ } }
    }
    await useGame.getState().refreshSaves();
  });
}

/** Convenience hook: the loaded league (re-renders on every change). */
/** your players who are hurt right now */
function injuredIds(lg: League): Set<number> {
  const t = lg.teams[lg.userTeamId - 1];
  return new Set(t.roster.filter(id => lg.players[id]?.injury).map(id => id));
}
/** why "Sim to season end" should stop now ('' = keep going) */
function simPause(lg: League, hurtBefore: Set<number>): string {
  if (lg.proCareer) return '';
  if (lg.story?.pending.length) return `${lg.story.pending.length === 1 ? 'an event needs' : `${lg.story.pending.length} events need`} your answer on the Coach's Office screen.`;
  const t = lg.teams[lg.userTeamId - 1];
  const starters = new Set(t.roster.map(id => lg.players[id]).filter(Boolean).sort((a, b) => b.ovr - a.ovr).slice(0, 24).map(p => p.id));
  const hurt = t.roster.map(id => lg.players[id]).find(p => p && starters.has(p.id) && !hurtBefore.has(p.id) && p.injury && p.injury.weeks >= 3);
  return hurt ? `${hurt.pos} ${hurt.first} ${hurt.last} is out ${hurt.injury!.weeks} weeks (${hurt.injury!.type}). Check your depth chart.` : '';
}

export function useLeague(): League {
  const lg = useGame(s => s.league);
  useGame(s => s.rev);
  if (!lg) throw new Error('No league loaded');
  return lg;
}
