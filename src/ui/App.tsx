import { useEffect, useState } from 'react';
import { musicPref, saveMusicPref, setMusic } from './music';
import { createPortal } from 'react-dom';
import { useGame, type Screen } from './store';
import { iconUrl, Logo } from './components/common';
import { PlayerModal } from './components/PlayerModal';
import { TitleScreen } from './screens/TitleScreen';
import { NewGameScreen } from './screens/NewGameScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { RosterScreen } from './screens/RosterScreen';
import { TeamScreen } from './screens/TeamScreen';
import { LeagueScreen } from './screens/LeagueScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { StandingsScreen } from './screens/StandingsScreen';
import { ProLeagueScreen, ProLogo } from './screens/ProLeagueScreen';
import { ProMarketScreen, ProOfficeScreen, ProRosterScreen } from './screens/ProCareerScreens';
import { PRO_TEAMS } from '../data/balance';
import { RankingsScreen } from './screens/RankingsScreen';
import { StatsScreen } from './screens/StatsScreen';
import { BoxScoreModal, WeekReportModal } from './components/Games';
import { LiveGameScreen } from './screens/LiveGameScreen';
import { PlaybookScreen } from './screens/PlaybookScreen';
import { RecruitingScreen } from './screens/RecruitingScreen';
import { DepthChartScreen } from './screens/DepthChartScreen';
import { GamePlanScreen } from './screens/GamePlanScreen';
import { PracticeScreen } from './screens/PracticeScreen';
import { StaffScreen } from './screens/StaffScreen';
import { FacilitiesScreen } from './screens/FacilitiesScreen';
import { FinancesScreen } from './screens/FinancesScreen';
import { LifestyleScreen } from './screens/LifestyleScreen';
import { JobScreen } from './screens/JobScreen';
import { PostseasonScreen } from './screens/PostseasonScreen';
import { AwardsScreen } from './screens/AwardsScreen';
import { PortalScreen } from './screens/PortalScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { EditorScreen } from './screens/EditorScreen';
import { AcademyScreen } from './screens/AcademyScreen';
import { TutorialCard } from './components/Tutorial';
import { useCsvHover } from './components/CsvTool';

/** while your coach is in the pros: his team first, then the college world to look at */
const PRO_NAV: { screen: Screen; label: string; icon: string }[] = [
  { screen: 'dashboard', label: 'Pro Office', icon: 'football' },
  { screen: 'proRoster', label: 'Pro Roster', icon: 'roster' },
  { screen: 'proMarket', label: 'Draft & Free Agents', icon: 'contract' },
  { screen: 'pro', label: 'Pro League', icon: 'star' },
  { screen: 'standings', label: 'College Standings', icon: 'standings' },
  { screen: 'rankings', label: 'College Top 25', icon: 'top25' },
  { screen: 'postseason', label: 'Bowls & Playoffs', icon: 'trophy' },
  { screen: 'awards', label: 'Awards & Draft', icon: 'medal' },
  { screen: 'history', label: 'History & Records', icon: 'history' },
  { screen: 'league', label: 'League', icon: 'league' },
  { screen: 'settings', label: 'Settings', icon: 'settings' },
];
const navFor = (lg: { proCareer?: unknown }) => (lg.proCareer ? PRO_NAV : NAV);

const NAV: { screen: Screen; label: string; icon: string }[] = [
  { screen: 'dashboard', label: "Coach's Office", icon: 'football' },
  { screen: 'roster', label: 'Roster', icon: 'roster' },
  { screen: 'schedule', label: 'Schedule', icon: 'schedule' },
  { screen: 'standings', label: 'Standings', icon: 'standings' },
  { screen: 'rankings', label: 'Top 25', icon: 'top25' },
  { screen: 'postseason', label: 'Bowls & Playoffs', icon: 'trophy' },
  { screen: 'awards', label: 'Awards & Draft', icon: 'medal' },
  { screen: 'pro', label: 'Pro League', icon: 'star' },
  { screen: 'stats', label: 'Stats', icon: 'stats' },
  { screen: 'depth', label: 'Depth Chart', icon: 'depth' },
  { screen: 'gameplan', label: 'Game Plan', icon: 'play' },
  { screen: 'practice', label: 'Practice', icon: 'practice' },
  { screen: 'recruiting', label: 'Recruiting', icon: 'recruiting' },
  { screen: 'portal', label: 'Transfer Portal', icon: 'portal' },
  { screen: 'academy', label: 'Player Academy', icon: 'academy' },
  { screen: 'playbook', label: 'Playbook', icon: 'playbook' },
  { screen: 'staff', label: 'Staff', icon: 'staff' },
  { screen: 'facilities', label: 'Facilities', icon: 'facilities' },
  { screen: 'finances', label: 'Finances', icon: 'finances' },
  { screen: 'job', label: 'Job & Goals', icon: 'contract' },
  { screen: 'lifestyle', label: "Coach's Life", icon: 'dynasty' },
  { screen: 'history', label: 'History & Records', icon: 'history' },
  { screen: 'league', label: 'League', icon: 'league' },
  { screen: 'editor', label: 'League Editor', icon: 'editor' },
  { screen: 'settings', label: 'Settings', icon: 'settings' },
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
      {league.proCareer ? (
        <button className="flex items-center gap-3 px-4 py-3 border-b border-line text-left hover:bg-panel2" onClick={() => go('dashboard')}>
          <ProLogo i={league.proCareer.team} size={36} />
          <div className="min-w-0"><div className="font-semibold truncate">{PRO_TEAMS[league.proCareer.team]}</div><div className="text-xs text-slate-400 truncate">Pro league</div></div>
        </button>
      ) : (
      <button className="flex items-center gap-3 px-4 py-3 border-b border-line text-left hover:bg-panel2" onClick={() => showTeam(me.id)}>
        <Logo team={me} size={36} />
        <div className="min-w-0">
          <div className="font-semibold truncate">{me.school}</div>
          <div className="text-xs text-slate-400 truncate">{me.mascot}</div>
        </div>
      </button>
      )}
      <nav className="flex-1 py-2">
        {navFor(league).map(n => {
          const active = screen === n.screen || (n.screen === 'league' && screen === 'team' && teamView !== me.id);
          return (
            <button key={n.screen} onClick={() => go(n.screen)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm text-left ${active ? 'bg-panel2 text-white border-l-4 border-accent' : 'text-slate-300 hover:bg-panel2 border-l-4 border-transparent'}`}>
              <img src={iconUrl(n.icon)} alt="" aria-hidden width={22} height={22} className="shrink-0" />{n.label}
            </button>
          );
        })}
      </nav>
      <div className="px-4 py-3 text-xs text-slate-500 border-t border-line">Version 13 · Game plans &amp; rivalry trophies</div>
    </aside>
  );
}

/** Phone menu: a full-height drawer with every screen and the save/exit buttons. */
function PhoneMenu({ onClose }: { onClose: () => void }) {
  const { screen, go, league, save, closeLeague, advance, busy, showTeam } = useGame();
  if (!league) return null;
  const me = league.teams[league.userTeamId - 1];
  const pick = (fn: () => void) => { fn(); onClose(); };
  return (
    <div className="fixed inset-0 z-50 bg-black/70 md:hidden" onClick={onClose}>
      <div className="absolute inset-y-0 left-0 w-[82%] max-w-xs bg-panel border-r border-line flex flex-col" onClick={e => e.stopPropagation()} role="dialog" aria-label="Menu">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line">
          <div><div className="font-display text-lg text-accent leading-none">GRIDIRON</div><div className="font-display text-xs tracking-[0.3em] text-slate-300">DYNASTY</div></div>
          <button className="btn" onClick={onClose} aria-label="Close menu">✕</button>
        </div>
        {league.proCareer ? (
          <button className="flex items-center gap-3 px-4 py-3 border-b border-line text-left" onClick={() => pick(() => go('dashboard'))}>
            <ProLogo i={league.proCareer.team} size={32} />
            <div className="min-w-0"><div className="font-semibold truncate">{PRO_TEAMS[league.proCareer.team]}</div><div className="text-xs text-slate-400 truncate">Pro league</div></div>
          </button>
        ) : (
        <button className="flex items-center gap-3 px-4 py-3 border-b border-line text-left" onClick={() => pick(() => showTeam(me.id))}>
          <Logo team={me} size={32} />
          <div className="min-w-0"><div className="font-semibold truncate">{me.school}</div><div className="text-xs text-slate-400 truncate">{me.mascot}</div></div>
        </button>
        )}
        <nav className="flex-1 overflow-y-auto py-1">
          {navFor(league).map(n => (
            <button key={n.screen} onClick={() => pick(() => go(n.screen))}
              className={`w-full flex items-center gap-3 px-4 py-3 text-[15px] text-left ${screen === n.screen ? 'bg-panel2 text-white border-l-4 border-accent' : 'text-slate-300 border-l-4 border-transparent'}`}>
              <img src={iconUrl(n.icon)} alt="" aria-hidden width={24} height={24} className="shrink-0" />{n.label}
            </button>
          ))}
        </nav>
        <div className="grid grid-cols-2 gap-2 p-3 border-t border-line">
          <button className="btn justify-center" onClick={() => pick(() => save())}>Save</button>
          <button className="btn justify-center" onClick={() => pick(closeLeague)}>Exit</button>
          {(league.phase === 'regular' || league.phase === 'preseason') && (
            <button className="btn justify-center col-span-2" disabled={busy} onClick={() => pick(() => advance(true))}>Sim to season end</button>
          )}
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  const { league, sync, syncMsg, user, save, closeLeague, advance, busy } = useGame();
  const [menu, setMenu] = useState(false);
  if (!league) return null;
  const OFF_LABELS = ['Season review & coaching carousel', 'Departures & pro draft', 'Close the transfer portal', 'National Signing Day', 'Training camp', `Start ${league.season + 1} season`];
  const myPost = league.games.find(g => g.week === league.week && !g.played && (g.kind === 'bowl' || g.kind === 'playoff') && (g.home === league.userTeamId || g.away === league.userTeamId));
  const inGame = !!(league.live || league.proCareer?.live);
  const label = inGame ? 'Back to the game' : league.proCareer?.pending ? `Play the ${league.proCareer.pending.round.replace(/^(Vanguard|Crown) Conference /, '')}` : league.phase === 'offseason' ? OFF_LABELS[league.offStep] ?? 'Next' : league.week === 14 && !league.proCareer ? 'Play championships'
    : league.proCareer ? (league.week <= 14 && league.pro?.games.some(g => g.week === league.week) ? `Play pro week ${league.week}` : 'Next week')
    : league.week >= 15 ? (myPost ? `Play the ${(myPost.name ?? 'game').replace(/^.* · /, '')}` : 'Play bowl week') : `Play week ${league.week}`;
  const syncColor = sync === 'synced' ? 'text-good' : sync === 'conflict' || sync === 'error' ? 'text-bad' : 'text-slate-400';
  return (
    <header className="flex items-center gap-2 md:gap-3 border-b border-line bg-panel/80 px-2 md:px-4 py-2 md:py-2.5 backdrop-blur sticky top-0 z-10">
      <button className="btn md:hidden! px-3! text-lg leading-none" onClick={() => setMenu(true)} aria-label="Open menu">☰</button>
      {menu && createPortal(<PhoneMenu onClose={() => setMenu(false)} />, document.body)}
      <div className="font-display text-sm md:text-lg leading-tight min-w-0">
        {league.season} <span className="text-slate-400">·</span> {inGame ? 'Game day' : league.phase === 'preseason' ? 'Preseason' : league.phase === 'offseason' ? <>Offseason<span className="max-md:hidden"> ({league.offStep + 1} of 6)</span><span className="md:hidden"> {league.offStep + 1}/6</span></> : league.week === 14 ? 'Championship week' : league.week >= 15 ? `Bowl season, week ${league.week - 14}` : `Week ${league.week}`}
      </div>
      <div className={`text-xs ${syncColor} hidden sm:block`} title={user ? `Logged in as ${user}` : 'Not logged in: saves stay on this device'}>
        {user ? syncMsg || `Cloud: ${user}` : 'Saved on this device'}
      </div>
      <div className="flex-1" />
      <button className="btn max-md:hidden!" onClick={() => save()}>Save</button>
      <button className="btn max-md:hidden!" onClick={closeLeague} title="Back to the title screen">Exit</button>
      {(league.phase === 'regular' || league.phase === 'preseason') && (
        <button className="btn whitespace-nowrap max-md:hidden!" disabled={busy} onClick={() => advance(true)} title="Play every remaining regular-season week (stops when an event needs you or a starter is badly hurt)">Sim to season end</button>
      )}
      <button className="btn btn-primary md:whitespace-nowrap max-md:text-[13px] max-md:leading-tight max-md:max-w-[58%] text-left" disabled={busy} onClick={() => advance()} title="Play this week's games for every team">{busy ? 'Playing...' : `${label} ▸`}</button>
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
  const csv = useCsvHover();
  const hideCsv = csv.hide;
  useEffect(() => { hideCsv(); }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { void refreshSaves(); }, [refreshSaves]);
  // a new screen (or a career just picked from a long school list) starts at the top
  const inCareer = !!league;
  useEffect(() => { window.scrollTo(0, 0); }, [screen, inCareer]);
  // menu music: on menus when the setting is on, off on the live game screen
  const musicOn = league ? league.settings.music !== false : musicPref();
  useEffect(() => { setMusic(musicOn && screen !== 'live'); if (league) saveMusicPref(musicOn); }, [musicOn, screen, league]);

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
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-6" onMouseOver={csv.onMouseOver} onMouseLeave={csv.onMouseLeave}>
          {screen === 'dashboard' && (league.proCareer ? <ProOfficeScreen /> : <DashboardScreen />)}
          {screen === 'proRoster' && league.proCareer && <ProRosterScreen />}
          {screen === 'proMarket' && league.proCareer && <ProMarketScreen />}
          {screen === 'roster' && <RosterScreen />}
          {screen === 'schedule' && <ScheduleScreen />}
          {screen === 'standings' && <StandingsScreen />}
          {screen === 'pro' && <ProLeagueScreen />}
          {screen === 'rankings' && <RankingsScreen />}
          {screen === 'stats' && <StatsScreen />}
          {screen === 'team' && <TeamScreen />}
          {screen === 'league' && <LeagueScreen />}
          {screen === 'settings' && <SettingsScreen />}
          {screen === 'live' && <LiveGameScreen />}
          {screen === 'playbook' && <PlaybookScreen />}
          {screen === 'recruiting' && <RecruitingScreen />}
          {screen === 'depth' && <DepthChartScreen />}
          {screen === 'gameplan' && <GamePlanScreen />}
          {screen === 'practice' && <PracticeScreen />}
          {screen === 'staff' && <StaffScreen />}
          {screen === 'facilities' && <FacilitiesScreen />}
          {screen === 'finances' && <FinancesScreen />}
          {screen === 'job' && <JobScreen />}
          {screen === 'postseason' && <PostseasonScreen />}
          {screen === 'awards' && <AwardsScreen />}
          {screen === 'portal' && <PortalScreen />}
          {screen === 'history' && <HistoryScreen />}
          {screen === 'editor' && <EditorScreen />}
          {screen === 'academy' && <AcademyScreen />}
          {screen === 'lifestyle' && <LifestyleScreen />}
        </main>
        {csv.button}
      </div>
      <BoxScoreModal />
      <WeekReportModal />
      <PlayerModal />
      <TutorialCard />
      <Toast />
    </div>
  );
}
