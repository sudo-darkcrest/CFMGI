import { useEffect } from 'react';
import { useGame, type Screen } from './store';
import { Logo } from './components/common';
import { PlayerModal } from './components/PlayerModal';
import { TitleScreen } from './screens/TitleScreen';
import { NewGameScreen } from './screens/NewGameScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { RosterScreen } from './screens/RosterScreen';
import { TeamScreen } from './screens/TeamScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { SettingsScreen } from './screens/SettingsScreen';

const NAV: { screen: Screen; label: string; icon: string }[] = [
  { screen: 'dashboard', label: "Coach's Office", icon: '🏈' },
  { screen: 'roster', label: 'Roster', icon: '📋' },
  { screen: 'league', label: 'League', icon: '🏟️' },
  { screen: 'settings', label: 'Settings', icon: '⚙️' },
];

function Sidebar() {
  const { screen, go, league, showTeam, teamView } = useGame();
  if (!league) return null;
  const me = league.teams[league.userTeamId - 1];
  return (
    <aside className="hidden md:flex w-56 shrink-0 flex-col border-r border-line bg-panel">
      <div className="px-4 py-4 border-b border-line">
        <div className="font-display text-xl text-accent leading-none">GRIDIRON</div>
        <div className="font-display text-sm tracking-[0.3em] text-slate-300">DYNASTY</div>
      </div>
      <button className="flex items-center gap-3 px-4 py-3 border-b border-line text-left hover:bg-panel2" onClick={() => showTeam(me.id)}>
        <Logo team={me} size={36} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{me.school}</div>
          <div className="text-xs text-slate-400 truncate">{me.mascot}</div>
        </div>
      </button>
      <nav className="flex-1 py-2">
        {NAV.map(n => {
          const active = screen === n.screen || (n.screen === 'league' && screen === 'team' && teamView !== me.id);
          return (
            <button key={n.screen} onClick={() => go(n.screen)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left ${active ? 'bg-panel2 text-white border-l-4 border-accent' : 'text-slate-300 hover:bg-panel2 border-l-4 border-transparent'}`}>
              <span aria-hidden>{n.icon}</span>{n.label}
            </button>
          );
        })}
      </nav>
      <div className="px-4 py-3 text-xs text-slate-500 border-t border-line">Milestone 1 · Foundation</div>
    </aside>
  );
}

function TopBar() {
  const { league, sync, syncMsg, user, save, closeLeague, go } = useGame();
  if (!league) return null;
  const syncColor = sync === 'synced' ? 'text-good' : sync === 'conflict' || sync === 'error' ? 'text-bad' : 'text-slate-400';
  return (
    <header className="flex flex-wrap items-center gap-2 md:gap-3 border-b border-line bg-panel/80 px-4 py-2.5 backdrop-blur sticky top-0 z-10">
      <div className="font-display text-lg">
        {league.season} <span className="text-slate-400">·</span> {league.phase === 'preseason' ? 'Preseason' : `Week ${league.week}`}
      </div>
      <div className={`text-xs ${syncColor} hidden sm:block`} title={user ? `Logged in as ${user}` : 'Not logged in: saves stay on this device'}>
        {user ? syncMsg || `Cloud: ${user}` : 'Saved on this device'}
      </div>
      <div className="flex-1" />
      <select className="input w-auto! md:hidden" value="" onChange={e => e.target.value && go(e.target.value as Screen)}>
        <option value="">Menu</option>
        {NAV.map(n => <option key={n.screen} value={n.screen}>{n.label}</option>)}
      </select>
      <button className="btn" onClick={() => save()}>Save</button>
      <button className="btn" onClick={closeLeague} title="Back to the title screen">Exit</button>
      <button className="btn btn-primary whitespace-nowrap" disabled title="Advancing weeks arrives in milestone 2 (season loop)">Advance Week ▸</button>
    </header>
  );
}

function Toast() {
  const toast = useGame(s => s.toast);
  if (!toast) return null;
  return <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 panel px-4 py-2 shadow-xl border-accent">{toast}</div>;
}

export function App() {
  const { screen, league, refreshSaves } = useGame();
  useEffect(() => { void refreshSaves(); }, [refreshSaves]);

  if (!league || screen === 'title' || screen === 'newgame') {
    return (
      <>
        {screen === 'newgame' ? <NewGameScreen /> : <TitleScreen />}
        <Toast />
      </>
    );
  }
  return (
    <div className="flex h-full">
      <Sidebar />
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        <TopBar />
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-6">
          {screen === 'dashboard' && <DashboardScreen />}
          {screen === 'roster' && <RosterScreen />}
          {screen === 'team' && <TeamScreen />}
          {screen === 'league' && <LeagueScreen />}
          {screen === 'settings' && <SettingsScreen />}
        </main>
      </div>
      <PlayerModal />
      <Toast />
    </div>
  );
}
