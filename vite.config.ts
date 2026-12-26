import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// The app is served from https://seanryanhoffman.github.io/logic/, so every path starts with /logic/.
export default defineConfig({
  base: '/logic/',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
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
        globIgnores: ['**/*-vietnamese-*', '**/*-latin-ext-*'],
        // The Lojban parser and dictionary are 2 to 3 MB each before compression (about 760 KB together after).
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/logic/index.html',
        // The practice Linux computer (~9 MB) and Prolog (~4 MB) are only fetched once they're needed, then kept.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/logic/sandbox/') || /\.(wasm|data)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'sandbox', expiration: { maxEntries: 12 } },
          },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Many tests go through every card or sentence, which can take over 5 s on GitHub's slower, busier machines.
    testTimeout: 60_000,
  },
});
