import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import type { Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// Python (Pyodide) loads its own files by name, so they're served as they are from a folder named after its version.
const PYODIDE = 'node_modules/pyodide';
const pyodideVersion = (JSON.parse(readFileSync(join(PYODIDE, 'package.json'), 'utf8')) as { version: string }).version;
const PYODIDE_FILES: Record<string, string> = { 'pyodide.asm.mjs': 'text/javascript', 'pyodide.asm.wasm': 'application/wasm', 'python_stdlib.zip': 'application/zip', 'pyodide-lock.json': 'application/json' };
const pyodideFiles = (): Plugin => ({
  name: 'pyodide-files',
  configureServer(server) {
    server.middlewares.use(`/logic/pyodide/${pyodideVersion}/`, (req, res, next) => {
      const name = (req.url ?? '').replace(/^\/|\?.*$/g, '');
      if (!PYODIDE_FILES[name]) return next();
      res.setHeader('Content-Type', PYODIDE_FILES[name]);
      res.end(readFileSync(join(PYODIDE, name)));
    });
  },
  generateBundle() {
    for (const name of Object.keys(PYODIDE_FILES)) this.emitFile({ type: 'asset', fileName: `pyodide/${pyodideVersion}/${name}`, source: readFileSync(join(PYODIDE, name)) });
  },
});

// The app is served from https://seanryanhoffman.github.io/logic/, so every path starts with /logic/.
export default defineConfig({
  base: '/logic/',
  // `npm run dev` in a GitHub Codespace is opened under an address of this kind (Course 9 has the learner do it).
  server: { allowedHosts: ['.app.github.dev'] },
  define: { __APP_VERSION__: JSON.stringify(pkg.version), __PYODIDE_VERSION__: JSON.stringify(pyodideVersion) },
  // Every course is a file of its own: they load side by side, and an update only fetches those that changed.
  build: { rolldownOptions: { output: { codeSplitting: { groups: [{ name: (id: string) => `course-${/content\/([\w-]+)\/course\.json/.exec(id)?.[1] ?? 'other'}`, test: /content\/[\w-]+\/course\.json/ }] } } } },
  plugins: [
    react(),
    pyodideFiles(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'logic',
        short_name: 'logic',
        description: 'Lojban, logic and programming, on one spaced-review engine.',
        theme_color: '#121212',
        background_color: '#121212',
        display: 'standalone',
        start_url: '/logic/',
        scope: '/logic/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,json,webmanifest,woff2}'],
        // Only the basic Latin font files; the others are fetched if a page ever needs them.
        globIgnores: ['**/*-vietnamese-*', '**/*-latin-ext-*', 'pyodide/**', 'webppl/**', 'antt/**'],
        // The Lojban parser and dictionary are 2 to 3 MB each before compression (about 760 KB together after).
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/logic/index.html',
        // The practice Linux computer (~9 MB), Prolog (~4 MB) and Python (~14 MB), ProbLog, WebPPL and AnTT (~13 MB) are only fetched once they're needed, then kept.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /^\/logic\/(sandbox|pyodide|problog|webppl|antt)\//.test(url.pathname) || /\.(wasm|data)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'sandbox', expiration: { maxEntries: 40 } },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // One for each processor. Vitest would leave one of GitHub's four idle, and the check may take ten minutes there.
    maxWorkers: '100%',
    // Many tests go through every card or sentence, which can take over 5 s on GitHub's slower, busier machines.
    testTimeout: 60_000,
  },
});
