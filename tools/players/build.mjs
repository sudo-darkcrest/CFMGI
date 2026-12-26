// Redraws public/sprites/players.webp + src/data/playerSprites.json from the 3D figure in figure.js.
// Only needed when changing how players look. From an empty folder outside the repo:
//   npm i three esbuild sharp playwright && node <repo>/tools/players/build.mjs
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const need = createRequire(join(process.cwd(), 'x.js'));
const here = dirname(fileURLToPath(import.meta.url)), repo = join(here, '../..');
const esbuild = need('esbuild'), sharp = need('sharp');
const { chromium } = (() => { try { return need('playwright'); } catch { return createRequire(import.meta.url)('playwright'); } })();

const js = esbuild.buildSync({ entryPoints: [join(here, 'figure.js')], bundle: true, write: false, format: 'iife', globalName: 'FIG', nodePaths: [join(process.cwd(), 'node_modules')] }).outputFiles[0].text;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const only = process.argv[2]; // e.g. "e" = just one direction, for a quick look
const open = async () => {
  const page = await b.newPage();
  await page.setContent('<body></body>'); await page.addScriptTag({ content: js });
  await page.evaluate(() => { window.photo = FIG.makeStudio(); });
  return page;
};
const pages = await Promise.all([open(), open(), open()]);
const { C, list } = await pages[0].evaluate(() => { const o = []; for (const bd in FIG.ANIMS) for (const a in FIG.ANIMS[bd]) for (const d in FIG.DIRS) for (let i = 0; i < FIG.ANIMS[bd][a][0]; i++) o.push([bd, a, i, d]); return { C: FIG.CELL, list: o }; });
const todo = list.filter(k => !only || k[3] === only), cells = todo.map(k => ({ k }));
let next = 0;
await Promise.all(pages.map(async page => {
  while (next < todo.length) {
    const from = next, part = todo.slice(from, from + 12); next += part.length;
    const got = await page.evaluate(ks => ks.map(k => photo(...k).map(u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); })), part);
    got.forEach((pics, i) => { cells[from + i].pics = pics.map(s => Buffer.from(s, 'base64')); });
  }
}));
await b.close();
// trim each picture and pack them in rows
for (const c of cells) {
  let x0 = C, y0 = C, x1 = 0, y1 = 0;
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) if (c.pics[2][(y * C + x) * 3 + 1] > 3) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
  if (x0 === 0 || y0 === 0 || x1 === C || y1 === C) console.warn('touches the edge', c.k.join(' '));
  Object.assign(c, { x0, y0, w: x1 - x0, h: y1 - y0 });
}
const W = 2048; let x = 0, y = 0, row = 0;
for (const c of [...cells].sort((a, b) => b.h - a.h)) { if (x + c.w > W) { x = 0; y += row; row = 0; } c.x = x; c.y = y; x += c.w; row = Math.max(row, c.h); }
const H = y + row, out = Buffer.alloc(W * H * 3 * 3);
for (const c of cells) for (let p = 0; p < 3; p++) for (let j = 0; j < c.h; j++) for (let i = 0; i < c.w; i++) for (let ch = 0; ch < 3; ch++) {
  const v = c.pics[p][((c.y0 + j) * C + c.x0 + i) * 3 + ch];
  out[((c.y + j + p * H) * W + c.x + i) * 3 + ch] = v > 251 ? 255 : v & 0xfc; // fewer steps: a much smaller file, no visible difference
}
mkdirSync(join(repo, 'public/sprites'), { recursive: true });
const info = await sharp(out, { raw: { width: W, height: H * 3, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(join(repo, 'public/sprites/players.webp'));
const frames = {};
for (const c of cells) { const [bd, a, i, d] = c.k; ((frames[bd] ??= {})[a] ??= {})[d] ??= []; frames[bd][a][d][i] = [c.x, c.y, c.w, c.h, C / 2 - c.x0, Math.round(C * 0.7) - c.y0]; }
writeFileSync(join(repo, 'src/data/playerSprites.json'), JSON.stringify({ w: W, h: H, frames }) + '\n');
console.log(cells.length, 'pictures', W, 'x', H, 'x3', Math.round(info.size / 1024), 'KB');
