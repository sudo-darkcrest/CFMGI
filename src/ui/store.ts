// App state: which screen is open, the loaded league, the save list and the
// account. The league object is the save; every change is saved locally and,
// when logged in, synced to the DL380 accounts server.

import { create } from 'zustand';
import * as acc from '../data/account';
import { deleteSave, listSaves, loadLeague, saveLeague, type SaveSummary } from '../data/db';
import { generateLeague, setUserTeam } from '../gen/league';
import { packLeague, unpackLeague } from '../engine/saveCodec';
import type { League, NewGameOptions } from '../engine/types';

export type Screen = 'title' | 'newgame' | 'dashboard' | 'roster' | 'team' | 'league' | 'settings';

interface State {
  screen: Screen;
  league: League | null;
  /** bumps on every league change so components re-render */
  rev: number;
  teamView: number | null;
  playerView: number | null;
  saves: SaveSummary[];
  toast: string | null;
  user: string | null;
  sync: 'idle' | 'syncing' | 'synced' | 'offline' | 'conflict' | 'error';
  syncMsg: string;

  go(screen: Screen): void;
  showTeam(id: number): void;
  showPlayer(id: number | null): void;
  notify(msg: string): void;
  refreshSaves(): Promise<void>;
  createLeague(opts: NewGameOptions): League;
  startCareer(lg: League, teamId: number): Promise<void>;
  open(id: string): Promise<void>;
  closeLeague(): void;
  /** apply a change to the league, then save */
  update(fn: (lg: League) => void): Promise<void>;
  save(): Promise<void>;
  syncNow(force?: boolean): Promise<void>;
  remove(id: string): Promise<void>;
  exportFile(): Promise<void>;
  importFile(file: File): Promise<void>;
  setUser(user: string | null): void;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

export const useGame = create<State>((set, get) => ({
  screen: 'title',
  league: null,
  rev: 0,
  teamView: null,
  playerView: null,
  saves: [],
  toast: null,
  user: acc.account().user,
  sync: 'idle',
  syncMsg: '',

  go: screen => set({ screen, playerView: null }),
  showTeam: id => set({ screen: 'team', teamView: id, playerView: null }),
  showPlayer: id => set({ playerView: id }),
  notify: msg => {
    clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => set({ toast: null }), 3500);
  },

  refreshSaves: async () => set({ saves: await listSaves() }),

  createLeague: opts => generateLeague(opts),

  startCareer: async (lg, teamId) => {
    if (teamId !== lg.userTeamId) setUserTeam(lg, teamId);
    set({ league: lg, screen: 'dashboard', rev: get().rev + 1 });
    await get().save();
  },

  open: async id => {
    const lg = await loadLeague(id);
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

/** Convenience hook: the loaded league (re-renders on every change). */
export function useLeague(): League {
  const lg = useGame(s => s.league);
  useGame(s => s.rev);
  if (!lg) throw new Error('No league loaded');
  return lg;
}
