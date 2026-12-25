import type { Screen } from '../store';
import { useGame } from '../store';

/** The new-coach tutorial: a short tour in the first season. It can be skipped at any time. */
export const TUTORIAL: { screen: Screen; title: string; text: string }[] = [
  { screen: 'dashboard', title: 'Welcome, Coach', text: 'This is your office: your next game, your record, your goal and the latest news. On a phone, the ☰ button in the top left opens the menu with every screen. This quick tour takes about two minutes.' },
  { screen: 'dashboard', title: 'The big yellow button', text: 'The button in the top right plays the next week. If you only want to press one button all season, that is fine: every system has a helper that runs it for you. "Sim to season end" (in the menu on a phone) plays on by itself and stops when something needs you.' },
  { screen: 'roster', title: 'Your roster', text: 'Every player has ratings, a class year and a potential. Tap any player to see his card, stats, abilities and honors.' },
  { screen: 'depth', title: 'Depth chart', text: 'Who starts. Press Auto to let the computer set the best lineup, or move players yourself.' },
  { screen: 'gameplan', title: 'Game plan', text: 'See what your next opponent likes to do and where they are weak, then pick how to play them. Your staff picks a plan every week unless you untick the box.' },
  { screen: 'practice', title: 'Practice', text: 'Pick what the team works on each week, and spend skill points. Leave the staff boxes ticked and your staff handles it.' },
  { screen: 'recruiting', title: 'Recruiting', text: 'Your future. Call, visit and offer high school players. Staff auto-recruits is on, so your staff does it if you would rather not.' },
  { screen: 'playbook', title: 'Playbook and game day', text: 'Choose your schemes and design your own plays. On game day you can switch between Auto play, Key moments (you call the big plays) and Full control, and change the speed, right on the game screen.' },
  { screen: 'job', title: 'Job, goals and contract', text: 'Your boss sets a goal every season; hit it to keep your job and earn bonuses. Bonus goals pay extra and never count against you. When your contract runs low, the school may offer talks for a raise. Bigger schools call if you win.' },
  { screen: 'staff', title: 'Staff and coach perks', text: 'Your assistants coach, recruit and develop players. Your coach levels up and earns perks (on the Job screen). When a contract runs low, talk about a new deal so you keep your best people. Leave Auto-manage staff on and all of it is handled for you.' },
  { screen: 'lifestyle', title: "Coach's Life", text: 'Part of your salary is yours to spend on a home, cars and boosts that help your program. Leave it on auto if you like.' },
  { screen: 'pro', title: 'The pro league', text: 'Win big and pro teams may offer you a job. In Coach mode your career follows you to the pros; in Program mode you stay with your school and a successor takes the pro job. Pro games, playoffs included, are played on the same game screen as college.' },
  { screen: 'history', title: 'History', text: 'Every season is saved: records, team histories, coaches, the Hall of Fame and your achievements. Good luck, Coach!' },
];

export function TutorialCard() {
  const { league, update, go } = useGame();
  const step = league?.tutorial;
  if (!league || step == null || step < 0 || step >= TUTORIAL.length) return null;
  const s = TUTORIAL[step];
  const next = () => {
    const n = step + 1;
    void update(l => { if (n >= TUTORIAL.length) delete l.tutorial; else l.tutorial = n; });
    if (n < TUTORIAL.length) go(TUTORIAL[n].screen);
  };
  return (
    <div className="fixed z-40 bottom-4 right-4 left-4 sm:left-auto sm:w-96 panel p-4 shadow-2xl border-2 border-accent" role="dialog" aria-label="Tutorial">
      <div className="text-xs uppercase tracking-wider text-accent">New coach tour · {step + 1} of {TUTORIAL.length}</div>
      <div className="font-display text-lg mt-1">{s.title}</div>
      <p className="text-sm text-slate-300 mt-1">{s.text}</p>
      <div className="flex gap-2 mt-3">
        <button className="btn btn-primary flex-1" onClick={next}>{step + 1 === TUTORIAL.length ? 'Finish' : 'Next'}</button>
        <button className="btn" onClick={() => update(l => { delete l.tutorial; })}>Skip tour</button>
      </div>
    </div>
  );
}
