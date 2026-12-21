// Log-in and cloud saves on the DL380 accounts server (server/accounts.js).
// Everything works without an account; logging in adds cloud backup and
// lets the same career continue on another device.

import { getSaveBlob, markSynced, putSaveBlob, type SaveSummary } from './db';

export const DEFAULT_ACCOUNT_URL = 'https://kilo04.tail14c65d.ts.net/gridiron';
const LS_KEY = 'gd-account';

export interface AccountState { url: string; user: string | null; token: string | null }

export function loadAccount(): AccountState {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    return { url: s.url || DEFAULT_ACCOUNT_URL, user: s.user || null, token: s.token || null };
  } catch {
    return { url: DEFAULT_ACCOUNT_URL, user: null, token: null };
  }
}
function storeAccount(a: AccountState) { localStorage.setItem(LS_KEY, JSON.stringify(a)); }

let acct: AccountState = typeof localStorage === 'undefined' ? { url: DEFAULT_ACCOUNT_URL, user: null, token: null } : loadAccount();
export const account = () => acct;
export const loggedIn = () => !!(acct.user && acct.token);

export class ApiError extends Error {
  constructor(message: string, public status: number, public data: Record<string, unknown> = {}) { super(message); }
}

async function call(method: string, path: string, opts: { json?: unknown; bytes?: Uint8Array; headers?: Record<string, string> } = {}): Promise<Response> {
  const headers: Record<string, string> = { ...opts.headers };
  if (acct.token && acct.user) { headers.authorization = `Bearer ${acct.token}`; headers['x-gd-user'] = acct.user; }
  let body: BodyInit | undefined;
  if (opts.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(opts.json); }
  if (opts.bytes) { headers['content-type'] = 'application/gzip'; body = new Blob([opts.bytes as BlobPart]); }
  let r: Response;
  try {
    r = await fetch(acct.url.replace(/\/$/, '') + path, { method, headers, body });
  } catch {
    throw new ApiError('Can\'t reach the save server. You can keep playing; saves stay on this device.', 0);
  }
  if (!r.ok) {
    const data = await r.json().catch(() => ({}));
    if (r.status === 401 && path !== '/api/login') { acct = { ...acct, user: null, token: null }; storeAccount(acct); }
    throw new ApiError(String(data.error || `Server error ${r.status}`), r.status, data);
  }
  return r;
}

export async function login(user: string, pass: string, create: boolean) {
  const r = await (await call('POST', create ? '/api/register' : '/api/login', { json: { user, pass } })).json();
  acct = { ...acct, user: r.user, token: r.token };
  storeAccount(acct);
}

export async function logout() {
  try { await call('POST', '/api/logout'); } catch { /* signing out locally is enough */ }
  acct = { ...acct, user: null, token: null };
  storeAccount(acct);
}

export function setServerUrl(url: string) { acct = { ...acct, url: url || DEFAULT_ACCOUNT_URL }; storeAccount(acct); }

export async function serverHealthy(): Promise<boolean> {
  try { return (await (await call('GET', '/api/health')).json()).ok === true; } catch { return false; }
}

export interface CloudSave { id: string; rev: number; updated: number; size: number; meta: Partial<SaveSummary> }

export async function listCloud(): Promise<CloudSave[]> {
  return (await (await call('GET', '/api/saves')).json()).saves;
}

/**
 * Upload one local save. Returns the new cloud revision. Throws ApiError 409
 * when the cloud copy changed on another device since this one last synced.
 */
export async function upload(id: string, force = false): Promise<number> {
  const s = await getSaveBlob(id);
  if (!s) throw new Error('Save not found.');
  const m = s.summary;
  const meta = encodeURIComponent(JSON.stringify({ name: m.name, coach: m.coach, team: m.team, season: m.season, week: m.week }));
  const r = await (await call('PUT', `/api/saves/${encodeURIComponent(id)}?baseRev=${m.cloudRev}${force ? '&force=1' : ''}`, { bytes: s.blob, headers: { 'x-gd-meta': meta } })).json();
  await markSynced(id, r.rev);
  return r.rev;
}

/** Download a cloud save into a local slot (replacing the local copy). */
export async function download(c: CloudSave): Promise<void> {
  const r = await call('GET', `/api/saves/${encodeURIComponent(c.id)}`);
  const blob = new Uint8Array(await r.arrayBuffer());
  const rev = Number(r.headers.get('x-gd-rev') || c.rev);
  await putSaveBlob({
    id: c.id, name: c.meta.name || 'Cloud save', coach: c.meta.coach || '', team: c.meta.team || '',
    season: c.meta.season || 0, week: c.meta.week || 0, updated: c.updated, cloudRev: rev, dirty: false,
  }, blob);
}

export async function deleteCloud(id: string) { await call('DELETE', `/api/saves/${encodeURIComponent(id)}`); }
