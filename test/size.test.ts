import { expect, it } from 'vitest';
import { gzipSync } from 'zlib';
import { newLeague as generateLeague } from '../src/gen/league';
it('a new league save stays small enough to sync', () => {
  const lg = generateLeague({ seed: 1, careerMode: 'coach', start: 'pick', coach: { first: 'a', last: 'b', age: 40, hometown: 'x', background: 'Recruiter' } });
  const s = JSON.stringify(lg), gz = gzipSync(s).length;
  process.stdout.write(`players ${Object.keys(lg.players).length} json ${(s.length / 1e6).toFixed(2)} MB gz ${(gz / 1e6).toFixed(2)} MB\n`);
  expect(gz).toBeLessThan(8e6);
});
