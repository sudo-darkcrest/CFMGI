// Gridiron Dynasty accounts + cloud saves. Runs on the DL380 (kilo04) behind Tailscale Funnel,
// next to the Raidbound accounts server (same design: one file, Node 18+ built-ins only, JSON on disk).
//
//   GET    /api/health                          -> {ok, v}
//   POST   /api/register  {user, pass}           -> {user, token}
//   POST   /api/login     {user, pass}           -> {user, token}
//   POST   /api/logout                           (auth)
//   POST   /api/password  {old, pass}            (auth) -> {ok}
//   GET    /api/saves                            (auth) -> {saves: [{id, rev, updated, size, meta}]}
//   GET    /api/saves/:id                        (auth) -> gzip bytes; headers x-gd-rev, x-gd-meta
//   PUT    /api/saves/:id?baseRev=N[&force=1]    (auth) gzip bytes, header x-gd-meta -> {rev, updated} or 409 {rev, updated}
//   DELETE /api/saves/:id                        (auth) -> {ok}
//   PUT    /api/saves/:id/seasons/:year          (auth) gzip bytes: a finished season's archive, written once
//   GET    /api/saves/:id/seasons/:year          (auth) -> gzip bytes
//   GET    /api/saves/:id/seasons                (auth) -> {seasons: [year, ...]}
//
// Tailscale Funnel can publish this on a path (e.g. /gridiron). Requests may arrive with or without
// that prefix, so it is stripped. Auth: "Authorization: Bearer <token>" + "x-gd-user: <name>".
// Tokens are random; only their SHA-256 is stored. Passwords are scrypt hashes.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = +process.env.PORT || 8790;
const HOST = process.env.HOST || '127.0.0.1';
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const PREFIX = (process.env.PATH_PREFIX || '/gridiron').replace(/\/$/, '');
const ORIGINS = (process.env.ALLOW_ORIGINS || 'https://gridiron-dynasty-118l.onrender.com').split(',').map(s => s.trim()).filter(Boolean);
const MAX_JSON = 64 * 1024;
const MAX_SAVE = 48 * 1024 * 1024;      // compressed save; a new league is about 3 MB
const MAX_SLOTS = 20, MAX_SEASONS = 2000;
const TOKEN_DAYS = 180, MAX_TOKENS = 10;

for (const d of ['users', 'saves']) fs.mkdirSync(path.join(DATA, d), { recursive: true });

/* ---------- storage ---------- */
const keyOf = u => String(u).toLowerCase();
const userFile = u => path.join(DATA, 'users', keyOf(u) + '.json');
const userDir = u => path.join(DATA, 'saves', keyOf(u));
const SAVE_RE = /^[A-Za-z0-9_-]{1,64}$/;
const slotDir = (u, id) => path.join(userDir(u), id);
const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
function writeAtomic(f, data) { // write a temp file, then rename over the old one
  const tmp = f + '.' + process.pid + '.' + crypto.randomBytes(4).toString('hex') + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, f);
}
const writeJson = (f, o) => writeAtomic(f, JSON.stringify(o));
// one write at a time per user, so two devices saving at once can't interleave
const locks = new Map();
function withLock(u, fn) {
  const k = keyOf(u), prev = locks.get(k) || Promise.resolve();
  const next = prev.then(fn, fn);
  locks.set(k, next.catch(() => {}));
  return next;
}

/* ---------- passwords and tokens ---------- */
const scrypt = (pass, salt) => new Promise((res, rej) => crypto.scrypt(pass, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => e ? rej(e) : res(k.toString('hex'))));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const USER_RE = /^[A-Za-z0-9_]{3,20}$/;
const checkPass = p => typeof p === 'string' && p.length >= 8 && p.length <= 200;
const samePass = async (pass, rec) => typeof pass === 'string' && crypto.timingSafeEqual(Buffer.from(await scrypt(pass, rec.salt), 'hex'), Buffer.from(rec.hash, 'hex'));
function newToken(rec) {
  const t = crypto.randomBytes(32).toString('hex'), now = Date.now();
  rec.tokens = (rec.tokens || []).filter(x => x.exp > now).slice(-(MAX_TOKENS - 1));
  rec.tokens.push({ h: sha(t), exp: now + TOKEN_DAYS * 864e5 });
  return t;
}
function authUser(req) {
  const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
  const u = req.headers['x-gd-user'];
  if (!m || !u || !USER_RE.test(u)) return null;
  const rec = readJson(userFile(u));
  if (!rec) return null;
  const h = sha(m[1]), now = Date.now();
  return (rec.tokens || []).some(x => x.h === h && x.exp > now) ? { rec, h } : null;
}

/* ---------- rate limits (per IP): failed logins and new accounts ---------- */
const hits = new Map();
function limited(ip, kind, max, windowMs) {
  const k = kind + ip, now = Date.now(), list = (hits.get(k) || []).filter(t => now - t < windowMs);
  hits.set(k, list);
  return list.length >= max;
}
function hit(ip, kind) { const k = kind + ip; (hits.get(k) || hits.set(k, []).get(k)).push(Date.now()); }
setInterval(() => { const now = Date.now(); for (const [k, v] of hits) if (!v.some(t => now - t < 36e5)) hits.delete(k); }, 6e5).unref();
const ipOf = req => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

/* ---------- http helpers ---------- */
function cors(req, res) {
  const o = req.headers.origin;
  if (o && (ORIGINS.includes(o) || ORIGINS.includes('*') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o))) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'content-type, authorization, x-gd-user, x-gd-meta');
    res.setHeader('Access-Control-Expose-Headers', 'x-gd-rev, x-gd-meta, x-gd-updated');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}
const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', c => { n += c.length; if (n > max) { reject(Object.assign(new Error('That is too big to save.'), { code: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function jsonBody(req) {
  const b = await readBody(req, MAX_JSON);
  try { return b.length ? JSON.parse(b.toString('utf8')) : {}; } catch (e) { throw Object.assign(new Error('bad json'), { code: 400 }); }
}
const isGzip = b => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
function cleanMeta(h) { // small summary shown in the save list; never trusted for anything else
  try {
    const m = JSON.parse(decodeURIComponent(String(h || '')));
    const s = v => String(v == null ? '' : v).slice(0, 80);
    return { name: s(m.name), coach: s(m.coach), team: s(m.team), season: m.season | 0, week: m.week | 0 };
  } catch (e) { return {}; }
}

/* ---------- routes ---------- */
async function account(req, res, route) {
  const ip = ipOf(req);
  if (route === 'POST /api/register') {
    if (limited(ip, 'reg', 5, 36e5)) return send(res, 429, { error: 'Too many new accounts from here. Try again later.' });
    const { user, pass } = await jsonBody(req);
    if (!USER_RE.test(user || '')) return send(res, 400, { error: 'Names are 3 to 20 letters, numbers or _.' });
    if (!checkPass(pass)) return send(res, 400, { error: 'Passwords need at least 8 characters.' });
    return withLock(user, async () => {
      if (fs.existsSync(userFile(user))) return send(res, 409, { error: 'That name is taken.' });
      const salt = crypto.randomBytes(16).toString('hex');
      const rec = { name: user, salt, hash: await scrypt(pass, salt), created: Date.now(), tokens: [] };
      const token = newToken(rec);
      writeJson(userFile(user), rec);
      hit(ip, 'reg');
      send(res, 200, { user: rec.name, token });
    });
  }
  if (route === 'POST /api/login') {
    if (limited(ip, 'fail', 10, 6e5)) return send(res, 429, { error: 'Too many tries. Wait 10 minutes.' });
    const { user, pass } = await jsonBody(req);
    const rec = USER_RE.test(user || '') ? readJson(userFile(user)) : null;
    if (!rec || !(await samePass(pass, rec))) { hit(ip, 'fail'); return send(res, 401, { error: 'Wrong name or password.' }); }
    return withLock(user, async () => {
      const fresh = readJson(userFile(user)) || rec;
      const token = newToken(fresh);
      writeJson(userFile(user), fresh);
      send(res, 200, { user: fresh.name, token });
    });
  }
  const a = authUser(req);
  if (!a) return send(res, 401, { error: 'Not logged in.' });
  if (route === 'POST /api/logout') {
    return withLock(a.rec.name, async () => {
      const rec = readJson(userFile(a.rec.name)); rec.tokens = (rec.tokens || []).filter(x => x.h !== a.h);
      writeJson(userFile(a.rec.name), rec); send(res, 200, { ok: true });
    });
  }
  if (route === 'POST /api/password') {
    const b = await jsonBody(req);
    if (!checkPass(b.pass)) return send(res, 400, { error: 'Passwords need at least 8 characters.' });
    if (!(await samePass(b.old, a.rec))) return send(res, 401, { error: 'Your current password is wrong.' });
    return withLock(a.rec.name, async () => {
      const r = readJson(userFile(a.rec.name));
      r.salt = crypto.randomBytes(16).toString('hex'); r.hash = await scrypt(b.pass, r.salt);
      r.tokens = (r.tokens || []).filter(x => x.h === a.h); // sign out everywhere else
      writeJson(userFile(a.rec.name), r); send(res, 200, { ok: true });
    });
  }
  return null;
}

async function saves(req, res, method, parts, query) {
  const a = authUser(req);
  if (!a) return send(res, 401, { error: 'Not logged in.' });
  const u = a.rec.name;
  // parts: ['api', 'saves', id?, 'seasons'?, year?]
  if (parts.length === 2 && method === 'GET') {
    const dir = userDir(u);
    const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter(d => SAVE_RE.test(d)).map(id => {
      const m = readJson(path.join(slotDir(u, id), 'meta.json'));
      return m ? { id, rev: m.rev, updated: m.updated, size: m.size, meta: m.meta } : null;
    }).filter(Boolean) : [];
    return send(res, 200, { saves: list.sort((x, y) => y.updated - x.updated) });
  }
  const id = parts[2];
  if (!SAVE_RE.test(id || '')) return send(res, 400, { error: 'Bad save id.' });
  const dir = slotDir(u, id), metaF = path.join(dir, 'meta.json'), saveF = path.join(dir, 'save.gz');

  if (parts.length === 3) {
    if (method === 'GET') {
      const m = readJson(metaF);
      if (!m || !fs.existsSync(saveF)) return send(res, 404, { error: 'No such save.' });
      res.writeHead(200, { 'content-type': 'application/gzip', 'cache-control': 'no-store', 'x-gd-rev': String(m.rev), 'x-gd-updated': String(m.updated), 'x-gd-meta': encodeURIComponent(JSON.stringify(m.meta || {})) });
      return fs.createReadStream(saveF).pipe(res);
    }
    if (method === 'PUT') {
      const bytes = await readBody(req, MAX_SAVE);
      if (!isGzip(bytes)) return send(res, 400, { error: 'Saves must be gzip data.' });
      return withLock(u, async () => {
        const cur = readJson(metaF) || { rev: 0, updated: 0 };
        if (!cur.rev && fs.existsSync(userDir(u)) && fs.readdirSync(userDir(u)).length >= MAX_SLOTS) return send(res, 400, { error: `You can keep up to ${MAX_SLOTS} cloud saves. Delete one first.` });
        if (query.get('force') !== '1' && (+query.get('baseRev') | 0) !== cur.rev) return send(res, 409, { error: 'Changed on another device.', rev: cur.rev, updated: cur.updated });
        fs.mkdirSync(dir, { recursive: true });
        // keep the previous save as a backup, in case a bad sync ever overwrites a good one
        if (fs.existsSync(saveF)) fs.copyFileSync(saveF, path.join(dir, 'save.prev.gz'));
        writeAtomic(saveF, bytes);
        const next = { rev: cur.rev + 1, updated: Date.now(), size: bytes.length, meta: cleanMeta(req.headers['x-gd-meta']) };
        writeJson(metaF, next);
        send(res, 200, { rev: next.rev, updated: next.updated });
      });
    }
    if (method === 'DELETE') {
      return withLock(u, async () => { fs.rmSync(dir, { recursive: true, force: true }); send(res, 200, { ok: true }); });
    }
  }

  // finished-season archives: uploaded once, so long careers don't re-send hundreds of seasons on every save
  if (parts[3] === 'seasons') {
    const sdir = path.join(dir, 'seasons');
    if (parts.length === 4 && method === 'GET') {
      const years = fs.existsSync(sdir) ? fs.readdirSync(sdir).map(f => /^(\d{4,5})\.gz$/.exec(f)).filter(Boolean).map(m => +m[1]).sort((x, y) => x - y) : [];
      return send(res, 200, { seasons: years });
    }
    const year = parts[4];
    if (parts.length === 5 && /^\d{4,5}$/.test(year)) {
      const f = path.join(sdir, year + '.gz');
      if (method === 'GET') {
        if (!fs.existsSync(f)) return send(res, 404, { error: 'No such season.' });
        res.writeHead(200, { 'content-type': 'application/gzip', 'cache-control': 'no-store' });
        return fs.createReadStream(f).pipe(res);
      }
      if (method === 'PUT') {
        if (!fs.existsSync(metaF)) return send(res, 404, { error: 'Upload the save first.' });
        const bytes = await readBody(req, MAX_SAVE);
        if (!isGzip(bytes)) return send(res, 400, { error: 'Archives must be gzip data.' });
        return withLock(u, async () => {
          fs.mkdirSync(sdir, { recursive: true });
          if (fs.readdirSync(sdir).length >= MAX_SEASONS) return send(res, 400, { error: 'Too many seasons stored.' });
          writeAtomic(f, bytes);
          send(res, 200, { ok: true });
        });
      }
    }
  }
  return send(res, 404, { error: 'Not found.' });
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  try {
    const url = new URL(req.url, 'http://x');
    let p = url.pathname;
    if (PREFIX && (p === PREFIX || p.startsWith(PREFIX + '/'))) p = p.slice(PREFIX.length) || '/';
    const route = req.method + ' ' + p;
    if (route === 'GET /api/health') return send(res, 200, { ok: true, v: 1, game: 'gridiron-dynasty' });
    if (p.startsWith('/api/saves')) return await saves(req, res, req.method, p.split('/').filter(Boolean), url.searchParams);
    if (/^POST \/api\/(register|login|logout|password)$/.test(route)) { if ((await account(req, res, route)) !== null || res.writableEnded) return; }
    if (!res.headersSent) send(res, 404, { error: 'Not found.' });
  } catch (e) {
    if (!res.headersSent) send(res, e.code >= 400 && e.code < 600 ? e.code : 500, { error: e.code ? e.message : 'Server error.' });
    if (!e.code) console.error(e);
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`Gridiron Dynasty accounts on http://${HOST}:${PORT} (data: ${DATA})`));
}
module.exports = { server };
