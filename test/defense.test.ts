import { describe, expect, it } from 'vitest';
import { newLeague } from '../src/gen/league';
import { defenseProblem, registerCustomDefense, toDefCall } from '../src/engine/customDefense';
import { sandboxDefense } from '../src/engine/pbp';
import { DEF_CALLS } from '../src/data/playbook';
import type { CustomDef } from '../src/engine/types';
const opts = (seed: number) => ({ seed, coach: { first: 'A', last: 'B', age: 40, hometown: 'X', background: 'Recruiter' as const }, careerMode: 'coach' as const, start: 'pick' as const });

describe('defense designer', () => {
  it('turns a drawing into a call the engine plays, and blitzing changes the results', () => {
    const lg = newLeague(opts(95));
    const blitz: CustomDef = { id: 'a', name: 'Send everybody', front: '4-3', blitz: ['WLB', 'MLB', 'SLB', 'SS'], coverage: 'man', deep: 0 };
    const safe: CustomDef = { id: 'b', name: 'Shell', front: 'Dime', blitz: [], coverage: 'zone', deep: 2 };
    expect(toDefCall(blitz)).toMatchObject({ rushers: 8, deep: 0, coverage: 'man' });
    expect(toDefCall(safe).rushers).toBe(4);
    expect(defenseProblem(blitz)).toBe('');
    expect(defenseProblem({ ...safe, blitz: ['LB1', 'NB', 'DB6', 'CB1', 'CB2'] })).toContain('Too many');
    lg.customDefense = [blitz, safe];
    registerCustomDefense(lg);
    expect(DEF_CALLS.filter(d => d.id.startsWith('cdef:')).length).toBe(2);
    const opp = lg.teams.find(t => t.id !== lg.userTeamId && t.divisionId === lg.teams[lg.userTeamId - 1].divisionId)!.id;
    const a = sandboxDefense(lg, 'cdef:a', opp, 600), b = sandboxDefense(lg, 'cdef:b', opp, 600);
    console.log('blitz', a.sacks.toFixed(3), a.big.toFixed(3), 'shell', b.sacks.toFixed(3), b.big.toFixed(3));
    expect(a.sacks).toBeGreaterThan(b.sacks);
    // another career loaded: its designs replace these
    registerCustomDefense({ ...lg, customDefense: [] });
    expect(DEF_CALLS.some(d => d.id.startsWith('cdef:'))).toBe(false);
  });
});
