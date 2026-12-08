import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import sitemap from '@astrojs/sitemap';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import workboxBuild from 'workbox-build';
import { VitePWA } from 'vite-plugin-pwa';

// The production origin. Set PUBLIC_SITE_URL only to override it for a
// preview deployment or a domain move.
const site = process.env.PUBLIC_SITE_URL ?? 'https://zine.rileyperalta.com';

// Vite reports `build.ssr: true` during Astro's build, so vite-plugin-pwa
// skips its own closeBundle. Generate the precache service worker after the
// static output exists instead.
function pwaServiceWorker() {
  return {
    name: 'local-zine-pwa-service-worker',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        const result = await workboxBuild.generateSW({
          swDest: join(outDir, 'sw.js'),
          globDirectory: outDir,
          globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,xml,txt}'],
          globIgnores: ['sw.js'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [
            /^\/sitemap/,
            /^\/robots\.txt$/,
            /^\/llms\.txt$/,
          ],
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          inlineWorkboxRuntime: true,
          sourcemap: false,
          mode: 'production',
        });
        logger.info(
          `PWA precache: ${result.count} files, ${result.size} bytes`,
        );
      },
    },
  };
}

export default defineConfig({
  site,
  output: 'static',
  trailingSlash: 'always',
  integrations: [
    svelte(),
    sitemap({
      filter: (page) => !page.includes('/proof') && !page.includes('/404'),
    }),
    pwaServiceWorker(),
  ],
  vite: {
    plugins: [
      VitePWA({
        registerType: 'autoUpdate',
        // External registration script so `script-src 'self'` stays valid.
        injectRegister: 'script-defer',
        manifest: {
          name: 'Local Zine',
          short_name: 'Local Zine',
          description:
            'A local-first, privacy-first photo zine maker. One sheet, eight pages.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#1a1a1a',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,xml,txt}'],
          navigateFallbackDenylist: [
            /^\/sitemap/,
            /^\/robots\.txt$/,
            /^\/llms\.txt$/,
          ],
        },
      }),
    ],
  },
});
