import { describe, expect, it } from 'vitest';
import { onRequest } from '../functions/_middleware.js';

function context(url: string) {
  return {
    request: new Request(url),
    next: () => new Response('ok'),
  };
}

describe('pages.dev redirect', () => {
  it('redirects a pages.dev URL to the canonical host and keeps the path', async () => {
    const response = await onRequest(
      context('https://local-zine.pages.dev/proof/?a=1'),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      'https://zine.rileyperalta.com/proof/?a=1',
    );
  });

  it('redirects http pages.dev URLs straight to https on the canonical host', async () => {
    const response = await onRequest(
      context('http://local-zine.pages.dev/guide/?x=2'),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(
      'https://zine.rileyperalta.com/guide/?x=2',
    );
  });

  it('prevents browsers from storing a stale redirect response', async () => {
    const response = await onRequest(context('https://local-zine.pages.dev/'));

    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('serves a non-redirected redirect-only worker at pages.dev /sw.js so browsers heal trapped workers', async () => {
    const response = await onRequest(
      context('https://local-zine.pages.dev/sw.js'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain(
      'application/javascript',
    );
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('location')).toBeNull();

    const code = await response.text();
    expect(code).toContain('claim');
    expect(code).toContain('navigate');
    expect(code).not.toContain('cache.put');
    expect(code).not.toContain('caches.match');

    // Execute the exact served worker source against a mock SW global.
    const listeners: Record<string, (event: unknown) => void> = {};
    const navigated: string[] = [];
    const callOrder: string[] = [];
    let skippedWaiting = false;
    const deletedCaches: string[] = [];
    const fakeSelf = {
      addEventListener(type: string, fn: (event: unknown) => void) {
        listeners[type] = fn;
      },
      skipWaiting() {
        skippedWaiting = true;
      },
      clients: {
        async claim() {
          callOrder.push('claim');
        },
        async matchAll() {
          return [
            {
              url: 'https://local-zine.pages.dev/proof/?a=1',
              async navigate(target: string) {
                callOrder.push('navigate');
                navigated.push(target);
                return null;
              },
            },
          ];
        },
      },
      caches: {
        async keys() {
          return ['workbox-precache-v2-old'];
        },
        async delete(key: string) {
          deletedCaches.push(key);
          return true;
        },
      },
    };

    new Function('self', code)(fakeSelf);
    expect(listeners.install).toBeTypeOf('function');
    expect(listeners.activate).toBeTypeOf('function');
    expect(listeners.fetch).toBeTypeOf('function');

    listeners.install({
      waitUntil: () => {},
    });
    expect(skippedWaiting).toBe(true);

    let activateWork: Promise<unknown> | undefined;
    listeners.activate({
      waitUntil(promise: Promise<unknown>) {
        activateWork = promise;
      },
    });
    await activateWork;
    // Navigations run after activate finishes (scheduled via setTimeout 0).
    await new Promise((resolve) => setTimeout(resolve, 25));

    // Client.navigate is a same-origin-only API: pass same-origin URLs only.
    expect(navigated).toEqual(['https://local-zine.pages.dev/proof/?a=1']);
    expect(callOrder[0]).toBe('claim');
    expect(deletedCaches).toEqual(['workbox-precache-v2-old']);

    let fetchResponse: Promise<Response> | undefined;
    listeners.fetch({
      request: new Request('https://local-zine.pages.dev/proof/?a=1'),
      respondWith(promise: Promise<Response>) {
        fetchResponse = promise;
      },
    });
    const redirected = await fetchResponse;
    expect(redirected?.status).toBe(301);
    expect(redirected?.headers.get('location')).toBe(
      'https://zine.rileyperalta.com/proof/?a=1',
    );
  });

  it('serves a non-registering script at pages.dev /registerSW.js so cached HTML never re-registers workers', async () => {
    const response = await onRequest(
      context('https://local-zine.pages.dev/registerSW.js'),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain(
      'application/javascript',
    );
    expect(response.headers.get('location')).toBeNull();

    const code = await response.text();
    expect(code).not.toContain('serviceWorker.register');
  });

  it('serves the self-unregistering worker on branch pages.dev subdomains too', async () => {
    const response = await onRequest(
      context('https://preview-branch.local-zine.pages.dev/sw.js'),
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('navigate');
  });

  it('passes lookalike hosts that only end in pages.dev characters through', async () => {
    const response = await onRequest(context('https://notpages.dev/'));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });

  it('passes the canonical host through', async () => {
    const response = await onRequest(context('https://zine.rileyperalta.com/'));

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });
});
