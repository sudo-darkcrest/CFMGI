import type { Screen } from '../store';
import { useGame } from '../store';

/** The new-coach tutorial: a short tour in the first season. It can be skipped at any time. */
export const TUTORIAL: { screen: Screen; title: string; text: string }[] = [
  { screen: 'dashboard', title: 'Welcome, Coach', text: 'This is your office. It shows your next game, your record, things that need your attention and the latest news. This quick tour takes about a minute.' },
  { screen: 'dashboard', title: 'The big yellow button', text: 'The button in the top right plays the next week. If you only want to press one button all season, that is fine: every system has a helper that runs it for you.' },
  { screen: 'roster', title: 'Your roster', text: 'Every player has ratings, a class year and a potential. Click any player to see his card, stats, abilities and honors.' },
  { screen: 'depth', title: 'Depth chart', text: 'Who starts. Press Auto to let the computer set the best lineup, or drag players yourself.' },
  { screen: 'practice', title: 'Practice', text: 'Pick what the team works on each week, and spend skill points. Leave Auto on and your staff handles it.' },
  { screen: 'recruiting', title: 'Recruiting', text: 'Your future. Call, visit and offer high school players. Turn on the auto recruiter if you would rather not.' },
  { screen: 'playbook', title: 'Playbook and game day', text: 'Choose your schemes, design your own plays and test them in the sandbox. Settings decides if you call plays yourself or just watch the result.' },
  { screen: 'job', title: 'Job and goals', text: 'Your boss sets a goal every season. Hit it to keep your job and earn bonuses. Bigger schools will call if you win.' },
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
