import { expect, test } from '@playwright/test';

const origin = 'https://zine.rileyperalta.com';

function jsonLdFrom(html: string): {
  '@graph': Array<Record<string, unknown>>;
} {
  const match = html.match(
    /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/,
  );
  expect(match).not.toBeNull();
  return JSON.parse(match![1]) as { '@graph': Array<Record<string, unknown>> };
}

test('homepage exposes static copy and metadata', async ({ request }) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);

  const html = await response.text();
  expect(html).toContain('Make an eight-page zine from one sheet');
  expect(html).toContain('one-sheet');
  expect(html).not.toContain('aria-label="Site"');
  expect(html).toMatch(/Read the\s+<a\b[^>]*>guide<\/a>\s+for print settings/);
  const graph = jsonLdFrom(html)['@graph'];
  expect(graph.map((node) => node['@type'])).toEqual([
    'WebSite',
    'WebApplication',
  ]);
  expect(graph[0]).toMatchObject({
    name: 'Local Zine',
    url: `${origin}/`,
    description:
      'Make an eight-page photo zine from one sheet of paper. Add photos, fold, and export a 300 DPI JPG or PDF. Everything stays in your browser.',
  });
  expect(graph[1]).toMatchObject({
    name: 'Local Zine',
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
  });
  expect(html).toMatch(
    /<link[^>]+rel="canonical"[^>]+href="https:\/\/zine\.rileyperalta\.com\/"/,
  );
  expect(html).toMatch(
    /<meta[^>]+property="og:image"[^>]+content="https:\/\/zine\.rileyperalta\.com\/og\.png"/,
  );
  expect(html).toContain('property="og:image:width" content="1200"');
  expect(html).toContain('property="og:image:height" content="630"');
  expect(html).toContain('property="og:image:type" content="image/png"');
  expect(html).toContain('property="og:locale" content="en_US"');
});

test('guide is static and includes breadcrumb metadata', async ({
  request,
}) => {
  const response = await request.get('/guide/');
  expect(response.status()).toBe(200);

  const html = await response.text();
  expect(html).toMatch(/<h1[^>]*>How to make a one-sheet photo zine<\/h1>/);
  expect(html).toContain('US Letter');
  expect(html).toContain('300 DPI');
  const siteNav = html.match(
    /<nav[^>]*aria-label="Site"[^>]*>([\s\S]*?)<\/nav>/,
  )?.[1];
  expect(siteNav).toBeDefined();
  expect(siteNav).toContain('href="/"');
  expect(siteNav).toContain('href="/guide/"');
  expect(siteNav).toContain('href="/proof/"');
  expect(siteNav).toContain('href="/guide/" aria-current="page"');
  expect(html).toContain('aria-label="Breadcrumb"');
  expect(html).toContain('aria-current="page">Guide</span>');
  expect(html).toContain('>Home</a>');
  expect(html.match(/"@type":"BreadcrumbList"/g)).toHaveLength(1);
  const graph = jsonLdFrom(html)['@graph'];
  expect(graph.map((node) => node['@type'])).toEqual([
    'WebSite',
    'BreadcrumbList',
  ]);
  expect(graph[1]).toMatchObject({
    itemListElement: [
      { position: 1, name: 'Home', item: `${origin}/` },
      { position: 2, name: 'Guide', item: `${origin}/guide/` },
    ],
  });
});

test('sitemap includes the guide and excludes the proof', async ({
  request,
}) => {
  const response = await request.get('/sitemap-0.xml');
  expect(response.status()).toBe(200);

  const xml = await response.text();
  expect(xml).toContain('/guide/');
  expect(xml).not.toContain('/proof/');
});

test('robots keeps search agents allowed and blocks extra training bots', async ({
  request,
}) => {
  const response = await request.get('/robots.txt');
  expect(response.status()).toBe(200);

  const text = await response.text();
  for (const bot of [
    'FacebookBot',
    'YouBot',
    'SemrushBot-BA',
    'AI2Bot',
    'Timpibot',
    'img2dataset',
  ]) {
    expect(text).toContain(`User-agent: ${bot}\nDisallow: /`);
  }
  for (const bot of [
    'PerplexityBot',
    'ChatGPT-User',
    'OAI-SearchBot',
    'Perplexity-User',
  ]) {
    expect(text).toContain(`User-agent: ${bot}\nAllow: /`);
  }
  expect(text).not.toContain('User-agent: *');
  expect(text).toContain(`Sitemap: ${origin}/sitemap-index.xml`);
});

test('llms.txt is available', async ({ request }) => {
  const response = await request.get('/llms.txt');
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain('# Local Zine');
});

test('fold proof still renders every numbered sheet label', async ({
  request,
}) => {
  const response = await request.get('/proof/');
  expect(response.status()).toBe(200);

  const html = await response.text();
  const siteNav = html.match(
    /<nav[^>]*aria-label="Site"[^>]*>([\s\S]*?)<\/nav>/,
  )?.[1];
  expect(siteNav).toBeDefined();
  expect(siteNav).toContain('href="/"');
  expect(siteNav).toContain('href="/guide/"');
  expect(siteNav).toContain('href="/proof/"');
  expect(siteNav).toContain('href="/proof/" aria-current="page"');
  expect(html).toContain('aria-label="Breadcrumb"');
  expect(html).toContain('aria-current="page">Fold proof</span>');
  expect(html).toContain('>Home</a>');
  expect(html.match(/"@type":"BreadcrumbList"/g)).toHaveLength(1);
  expect(jsonLdFrom(html)['@graph'][1]).toMatchObject({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { position: 1, name: 'Home', item: `${origin}/` },
      { position: 2, name: 'Fold proof', item: `${origin}/proof/` },
    ],
  });
  expect(html).toContain('<span class="panel-name">FRONT COVER</span>');
  expect(html).toContain('<span class="panel-name">BACK COVER</span>');
  for (const page of [1, 2, 3, 4, 5, 6]) {
    expect(html).toContain(`<span class="panel-name">${page}</span>`);
  }
});
