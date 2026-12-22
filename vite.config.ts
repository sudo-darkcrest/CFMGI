/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import type { Plugin } from 'vite';

/** Offline: after the build, fill public/sw.js with the build id and the app files to save, and list every picture
 *  so the game can save them in the background (art-list.json). */
function offline(): Plugin {
  return {
    name: 'gd-offline',
    apply: 'build',
    closeBundle() {
      const dist = 'dist';
      const files: string[] = [];
      const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push('/' + relative(dist, p).split('\\').join('/')); } };
      walk(dist);
      const app = files.filter(f => f.startsWith('/assets/') || /^\/(favicon\.svg|manifest\.webmanifest|icon-[\w-]+\.png)$/.test(f));
      const art = files.filter(f => /\.(webp|png|jpg)$/.test(f) && !app.includes(f));
      const build = Date.now().toString(36);
      const sw = readFileSync(join(dist, 'sw.js'), 'utf8').replace('__BUILD__', build).replace('self.__PRECACHE || []', JSON.stringify(app));
      writeFileSync(join(dist, 'sw.js'), sw);
      writeFileSync(join(dist, 'art-list.json'), JSON.stringify(art));
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), offline()],
  build: { outDir: 'dist' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
});
