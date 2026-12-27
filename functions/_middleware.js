/**
 * Cloudflare Pages Function — canonical host redirect and pages.dev worker cleanup.
 *
 * Redirects any <project>.pages.dev URL, including branch previews, to the
 * production origin. Serves a non-redirected redirect-only worker at /sw.js on
 * pages.dev because browsers refuse redirected service worker scripts, which
 * otherwise strands old caching workers on pages.dev forever. Handles no app data.
 */

const CANONICAL_HOST = 'zine.rileyperalta.com';
const PAGES_DEV_SUFFIX = '.pages.dev';

const KILL_SWITCH_WORKER = `self.addEventListener('install', function () {
  self.skipWaiting();
});
self.addEventListener('activate', function (event) {
  var prep = (async function () {
    await self.clients.claim();
    var names = await self.caches.keys();
    await Promise.all(names.map(function (name) { return self.caches.delete(name); }));
  })();
  event.waitUntil(prep);
  prep.then(function () {
    return new Promise(function (resolve) { setTimeout(resolve, 0); });
  }).then(function () {
    return self.clients.matchAll({ type: 'window' });
  }).then(function (openClients) {
    return Promise.allSettled(openClients.map(function (client) {
      try {
        if (typeof client.navigate === 'function') return client.navigate(client.url);
      } catch (_) {}
      return Promise.resolve();
    }));
  }).catch(function () {});
});
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  event.respondWith(new Response(null, {
    status: 301,
    headers: {
      location: 'https://zine.rileyperalta.com' + url.pathname + url.search,
      'cache-control': 'no-store'
    }
  }));
});
`;

const NO_REGISTER_SCRIPT =
  '/* Service workers are disabled on pages.dev; navigation redirects to the canonical host. */\n';

function jsResponse(body) {
  return new Response(body, {
    status: 200,
    headers: {
      'content-type': 'application/javascript; charset=utf-8',
      'cache-control': 'no-store',
      'service-worker-allowed': '/',
    },
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);

  if (url.hostname.endsWith(PAGES_DEV_SUFFIX)) {
    if (url.pathname === '/sw.js') {
      return jsResponse(KILL_SWITCH_WORKER);
    }
    if (url.pathname === '/registerSW.js') {
      return jsResponse(NO_REGISTER_SCRIPT);
    }

    const target = new URL(
      url.pathname + url.search,
      `https://${CANONICAL_HOST}`,
    );
    return new Response(null, {
      status: 301,
      headers: {
        location: target.toString(),
        'cache-control': 'no-store',
      },
    });
  }

  return context.next();
}
