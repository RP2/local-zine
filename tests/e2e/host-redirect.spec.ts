import { expect, test } from '@playwright/test';
import type { Route } from '@playwright/test';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { onRequest } from '../../functions/_middleware';

const CANONICAL_ORIGIN = 'https://zine.rileyperalta.com';
const SIMULATED_PAGES_HOST = 'https://local-zine.pages.dev';
const DIST = join(process.cwd(), 'dist');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.mjs': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

function serveLocalDist(pathname: string): {
  body: Buffer;
  contentType: string;
  status: number;
} {
  const clean = decodeURIComponent(pathname).replace(/^\/+/, '');
  const candidates = [
    join(DIST, clean || 'index.html'),
    join(DIST, clean, 'index.html'),
    join(DIST, `${clean}.html`),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return {
        body: readFileSync(candidate),
        contentType: MIME[extname(candidate)] ?? 'application/octet-stream',
        status: 200,
      };
    }
  }
  const notFound = join(DIST, '404.html');
  return {
    body: existsSync(notFound)
      ? readFileSync(notFound)
      : Buffer.from('not found'),
    contentType: 'text/html; charset=utf-8',
    status: 404,
  };
}

/**
 * Minimal model of the pre-fix caching service worker on pages.dev:
 * precaches a shell at install and serves navigations from cache without any
 * network fetch, stranding the origin away from middleware.
 */
function legacySwSource(pagesOrigin: string): string {
  return `
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open('legacy-shell');
    await cache.put('${pagesOrigin}/__legacy_cached_shell__', new Response('<!doctype html><title>legacy</title><h1>Local Zine</h1>', { headers: { 'content-type': 'text/html' } }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => { event.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open('legacy-shell');
      return (await cache.match('${pagesOrigin}/__legacy_cached_shell__')) || fetch(event.request);
    })());
  }
});
`;
}

let server: Server;
let pagesBase = '';
let legacyDeployment = true;
let serverRequests: string[] = [];

test.beforeAll(async () => {
  server = createServer(async (req, res) => {
    const rawPath = req.url || '/';
    serverRequests.push(rawPath);

    try {
      if (rawPath.startsWith('/__seed')) {
        const body = Buffer.from(
          '<!doctype html><html><head><script src="/registerSW.js" defer></script></head><body>seed</body></html>',
        );
        res.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        });
        res.end(body);
        return;
      }

      if (legacyDeployment && rawPath.split('?')[0] === '/sw.js') {
        const body = Buffer.from(
          legacySwSource(
            `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
          ),
        );
        res.writeHead(200, {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-store',
        });
        res.end(body);
        return;
      }

      // Run the REAL middleware with a pages.dev URL, over a real loopback socket
      // so Chromium service worker update jobs (which bypass Playwright route
      // interception) exercise it natively.
      const mwResponse = await onRequest({
        request: new Request(`${SIMULATED_PAGES_HOST}${rawPath}`, {
          method: req.method ?? 'GET',
        }),
        next: async () => {
          const file = serveLocalDist(rawPath);
          return new Response(new Uint8Array(file.body), {
            status: file.status,
            headers: {
              'content-type': file.contentType,
              'cache-control': 'public, max-age=0, must-revalidate',
            },
          });
        },
      });

      const headers: Record<string, string> = {};
      mwResponse.headers.forEach((value, key) => {
        headers[key] = value;
      });
      res.writeHead(mwResponse.status, headers);
      const arrayBuffer = await mwResponse.arrayBuffer();
      res.end(Buffer.from(arrayBuffer));
    } catch {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end('simulator error');
    }
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  pagesBase = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});

test.beforeEach(() => {
  legacyDeployment = true;
  serverRequests = [];
});

async function routeCanonicalToLocalDist(route: Route): Promise<void> {
  const url = new URL(route.request().url());
  const file = serveLocalDist(url.pathname);
  await route.fulfill({
    status: file.status,
    headers: {
      'content-type': file.contentType,
      'cache-control': 'public, max-age=0, must-revalidate',
    },
    body: file.body,
  });
}

test('clean browser reaches canonical host through middleware 301 on pages.dev paths', async ({
  page,
}) => {
  await page
    .context()
    .route(`${CANONICAL_ORIGIN}/**`, routeCanonicalToLocalDist);

  const redirects: string[] = [];
  page.on('response', (response) => {
    if (response.status() === 301 && response.url().startsWith(pagesBase)) {
      redirects.push(response.headers()['location']);
    }
  });

  const response = await page.goto(`${pagesBase}/proof/?a=1`, {
    waitUntil: 'domcontentloaded',
  });

  expect(page.url()).toBe(`${CANONICAL_ORIGIN}/proof/?a=1`);
  expect(response?.status()).toBe(200);
  expect(redirects).toContain(`${CANONICAL_ORIGIN}/proof/?a=1`);
  expect(response?.fromServiceWorker()).toBe(false);
});

test('browser with trapped legacy caching worker on pages.dev heals via middleware and reaches canonical host', async ({
  page,
}) => {
  await page
    .context()
    .route(`${CANONICAL_ORIGIN}/**`, routeCanonicalToLocalDist);

  // Seed legacy caching service worker over real HTTP socket on loopback.
  await page.goto(`${pagesBase}/__seed`, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const regs = await navigator.serviceWorker.getRegistrations();
        return regs.some((reg) => reg.active?.state === 'activated');
      }),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration('/');
        return reg?.active?.scriptURL.endsWith('/sw.js') ?? false;
      }),
    )
    .toBe(true);

  // Confirm RED precondition: legacy SW serves navigation from cache with zero server hits.
  serverRequests = [];
  await page.goto(`${pagesBase}/`, { waitUntil: 'load' });
  expect(page.url()).toBe(`${pagesBase}/`);
  expect(serverRequests.filter((p) => p === '/')).toEqual([]);

  // Phase 2: deploy fixed middleware (/sw.js now returns kill-switch, not 301).
  legacyDeployment = false;
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) throw new Error('Expected a service worker registration');
    await reg.update();
  });

  // Kill-switch reloads same-origin tabs; its fetch handler 301s to canonical.
  await expect(page).toHaveURL(/^https:\/\/zine\.rileyperalta\.com\//, {
    timeout: 15_000,
  });
  expect(serverRequests.some((p) => p.startsWith('/sw.js'))).toBe(true);

  // Fresh navigation back to simulated pages.dev redirects via middleware 301.
  await page.goto(`${pagesBase}/proof/?after=heal`, {
    waitUntil: 'domcontentloaded',
  });
  expect(page.url()).toBe(`${CANONICAL_ORIGIN}/proof/?after=heal`);
});

test('middleware serves non-registering script on pages.dev so pages never register workers there', async ({
  page,
}) => {
  await page.goto(`${pagesBase}/__seed`, { waitUntil: 'load' });
  await page.waitForTimeout(400);

  const registrations = await page.evaluate(async () => {
    const list = await navigator.serviceWorker.getRegistrations();
    return list.map((reg) => reg.scope);
  });
  expect(registrations).toEqual([]);
  expect(serverRequests.some((p) => p === '/registerSW.js')).toBe(true);
});
