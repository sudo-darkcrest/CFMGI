import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createRequire } from 'module';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { gzipSync, gunzipSync } from 'zlib';
import type { Server } from 'http';

const dataDir = mkdtempSync(join(tmpdir(), 'gd-acc-'));
process.env.DATA_DIR = dataDir;
const { server } = createRequire(import.meta.url)('../server/accounts.js') as { server: Server };
let base = '';

beforeAll(() => new Promise<void>(r => server.listen(0, '127.0.0.1', () => {
  const a = server.address();
  base = `http://127.0.0.1:${typeof a === 'object' && a ? a.port : 0}/gridiron`;
  r();
})));
afterAll(() => { server.close(); rmSync(dataDir, { recursive: true, force: true }); });

let token = '';
const auth = () => ({ authorization: `Bearer ${token}`, 'x-gd-user': 'coach_jay' });

describe('accounts server', () => {
  it('answers health with and without the path prefix', async () => {
    expect((await (await fetch(base + '/api/health')).json()).ok).toBe(true);
    expect((await fetch(base.replace('/gridiron', '') + '/api/health')).status).toBe(200);
  });

  it('registers, rejects duplicates, logs in', async () => {
    const reg = await fetch(base + '/api/register', { method: 'POST', body: JSON.stringify({ user: 'coach_jay', pass: 'password123' }) });
    expect(reg.status).toBe(200);
    expect((await fetch(base + '/api/register', { method: 'POST', body: JSON.stringify({ user: 'Coach_Jay', pass: 'password123' }) })).status).toBe(409);
    expect((await fetch(base + '/api/login', { method: 'POST', body: JSON.stringify({ user: 'coach_jay', pass: 'wrongwrong' }) })).status).toBe(401);
    const r = await (await fetch(base + '/api/login', { method: 'POST', body: JSON.stringify({ user: 'coach_jay', pass: 'password123' }) })).json();
    token = r.token;
    expect(token).toMatch(/^[a-f0-9]{64}$/);
  });

  it('needs a login for saves', async () => {
    expect((await fetch(base + '/api/saves')).status).toBe(401);
  });

  it('stores a save with revisions and blocks stale overwrites', async () => {
    const body = gzipSync(JSON.stringify({ hello: 'world' }));
    const meta = encodeURIComponent(JSON.stringify({ name: 'Test Dynasty', team: 'Ashford State', season: 2027, week: 0 }));
    const put = await fetch(base + '/api/saves/lg-1?baseRev=0', { method: 'PUT', headers: { ...auth(), 'x-gd-meta': meta }, body });
    expect((await put.json()).rev).toBe(1);
    const stale = await fetch(base + '/api/saves/lg-1?baseRev=0', { method: 'PUT', headers: auth(), body });
    expect(stale.status).toBe(409);
    const list = await (await fetch(base + '/api/saves', { headers: auth() })).json();
    expect(list.saves[0]).toMatchObject({ id: 'lg-1', rev: 1, meta: { name: 'Test Dynasty', season: 2027 } });
    const got = await fetch(base + '/api/saves/lg-1', { headers: auth() });
    expect(got.headers.get('x-gd-rev')).toBe('1');
    expect(JSON.parse(gunzipSync(Buffer.from(await got.arrayBuffer())).toString())).toEqual({ hello: 'world' });
  });

  it('rejects non-gzip saves', async () => {
    expect((await fetch(base + '/api/saves/lg-2?baseRev=0', { method: 'PUT', headers: auth(), body: 'nope' })).status).toBe(400);
  });

  it('stores finished-season archives once per year', async () => {
    const body = gzipSync('{"season":2027}');
    expect((await fetch(base + '/api/saves/lg-1/seasons/2027', { method: 'PUT', headers: auth(), body })).status).toBe(200);
    expect((await (await fetch(base + '/api/saves/lg-1/seasons', { headers: auth() })).json()).seasons).toEqual([2027]);
  });

  it('deletes a save', async () => {
    expect((await fetch(base + '/api/saves/lg-1', { method: 'DELETE', headers: auth() })).status).toBe(200);
    expect((await (await fetch(base + '/api/saves', { headers: auth() })).json()).saves).toEqual([]);
  });
});
