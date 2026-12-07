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

  it('passes the canonical host through', async () => {
    const response = await onRequest(
      context('https://zine.rileyperalta.com/'),
    );

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('ok');
  });
});
