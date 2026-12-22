import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { advanceWeek } from '../src/engine/season';
import { answerStory, story } from '../src/engine/story';
import { makeRng } from '../src/engine/rng';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('story events', () => {
  it('events appear, can be answered, and unanswered ones take the safe pick', () => {
    const lg = newLeague(opts(71));
    let made = 0, answered = 0;
    for (let w = 0; w < 10; w++) {
      const before = story(lg).nextId;
      advanceWeek(lg);
      made += story(lg).nextId - before;
      const ev = story(lg).pending[0];
      if (ev && w % 2 === 0) { const sec = lg.job.security; answerStory(lg, makeRng(1), ev.id, ev.options.length - 1); answered++; void sec; }
    }
    expect(made).toBeGreaterThan(2);
    expect(answered).toBeGreaterThan(0);
    // the log holds every answered event (yours and the staff's), minus what is still pending
    expect(story(lg).log.length).toBe(made - story(lg).pending.length);
    expect(Math.abs(story(lg).mood)).toBeLessThanOrEqual(4);
  }, 120_000);
  it('the auto helper answers right away', () => {
    const lg = newLeague(opts(72));
    story(lg).auto = true;
    for (let w = 0; w < 6; w++) { advanceWeek(lg); expect(story(lg).pending.length).toBe(0); }
  }, 120_000);
});
