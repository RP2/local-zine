import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const origin = 'http://127.0.0.1:4321';

function shippedHeader(name: string): string {
  const text = readFileSync('public/_headers', 'utf8');
  const line = text
    .split('\n')
    .find((entry) => entry.trimStart().startsWith(`${name}:`));
  return line?.slice(line.indexOf(':') + 1).trim() ?? '';
}

function htmlFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...htmlFiles(path));
    } else if (entry.name.endsWith('.html')) {
      files.push(path);
    }
  }
  return files;
}

test('guide keeps a centered column with left-aligned prose', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/guide/');

  for (const selector of ['.guide-header', '.guide-body']) {
    const column = page.locator(selector);
    const box = await column.boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x + box!.width / 2, selector).toBeCloseTo(640, 0);
    expect(
      await column.evaluate((element) => getComputedStyle(element).textAlign),
      selector,
    ).toMatch(/^(start|left)$/);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const selector of ['.guide-header', '.guide-body']) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeGreaterThanOrEqual(16);
    expect(box!.x + box!.width, selector).toBeLessThanOrEqual(374);
  }
});

test('breadcrumbs align with guide and proof content columns', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1280, height: 800 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);

    await page.goto('/guide/');
    await expect(page.locator('.breadcrumbs')).toHaveCSS(
      'border-bottom-width',
      '0px',
    );
    const guideHome = page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Home' });
    const guideColumn = page.locator('.guide-header');
    const guideHomeBox = await guideHome.boundingBox();
    const guideColumnBox = await guideColumn.boundingBox();
    expect(guideHomeBox).not.toBeNull();
    expect(guideColumnBox).not.toBeNull();
    expect(guideHomeBox!.x).toBeCloseTo(guideColumnBox!.x, 0);
    expect(guideHomeBox!.x + guideHomeBox!.width).toBeLessThanOrEqual(
      guideColumnBox!.x + guideColumnBox!.width,
    );

    await page.goto('/proof/');
    await expect(page.locator('.breadcrumbs')).toHaveCSS(
      'border-bottom-width',
      '0px',
    );
    const proofHome = page
      .getByRole('navigation', { name: 'Breadcrumb' })
      .getByRole('link', { name: 'Home' });
    const proofSheet = page.locator('.sheet');
    const proofHomeBox = await proofHome.boundingBox();
    const proofSheetBox = await proofSheet.boundingBox();
    expect(proofHomeBox).not.toBeNull();
    expect(proofSheetBox).not.toBeNull();
    expect(proofHomeBox!.x).toBeCloseTo(proofSheetBox!.x, 0);
    for (const selector of ['.proof-header', '.guide-note']) {
      const box = await page.locator(selector).boundingBox();
      expect(box, selector).not.toBeNull();
      expect(box!.x, selector).toBeCloseTo(proofSheetBox!.x, 0);
    }
  }
});

test('the proof print button calls window.print from an external script', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = { printed: 0 };
    (window as unknown as { __printState: typeof state }).__printState = state;
    window.print = () => {
      state.printed += 1;
    };
  });

  await page.goto('/proof/');
  await expect(
    page.getByRole('link', { name: 'Back to editor' }),
  ).toHaveAttribute('href', '/');

  const sheet = await page.locator('.sheet').boundingBox();
  const viewport = page.viewportSize();
  expect(sheet).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(
    Math.abs(sheet!.x + sheet!.width / 2 - viewport!.width / 2),
  ).toBeLessThan(2);

  await page.getByRole('button', { name: 'Print sheet' }).click();

  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __printState: { printed: number } })
            .__printState.printed,
      ),
    )
    .toBe(1);
});

test('makes no external requests after the page loads', async ({ page }) => {
  const external: string[] = [];
  let loaded = false;

  page.on('request', (request) => {
    if (!loaded) return;
    if (new URL(request.url()).origin !== origin) {
      external.push(request.url());
    }
  });

  await page.goto('/');
  loaded = true;
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);

  expect(external).toEqual([]);
});

test('works offline after the service worker is ready', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Local Zine' }),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('service worker serves sitemap and robots as files', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();

  const sitemap = await page.goto('/sitemap-index.xml');
  expect(sitemap?.status()).toBe(200);
  expect(await page.content()).toContain('<sitemapindex');

  const robots = await page.goto('/robots.txt');
  expect(robots?.status()).toBe(200);
  expect(await page.content()).toContain('User-agent: FacebookBot');
});

test('boots under the shipped CSP', async ({ page }) => {
  const violations: string[] = [];
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      message.text().includes('Content Security Policy')
    ) {
      violations.push(message.text());
    }
  });

  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        'content-security-policy': shippedHeader('Content-Security-Policy'),
      },
    });
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Local Zine' })).toBeVisible();
  expect(violations).toEqual([]);
});

test('built output has no inline executable scripts and ships deploy files', () => {
  for (const file of htmlFiles('dist')) {
    const html = readFileSync(file, 'utf8');
    expect(html, file).not.toMatch(
      /<script\b(?![^>]*\bsrc=)(?![^>]*\btype="application\/ld\+json")[^>]*>/i,
    );
  }

  expect(readFileSync('dist/_headers', 'utf8')).toBe(
    readFileSync('public/_headers', 'utf8'),
  );

  const robots = readFileSync('dist/robots.txt', 'utf8');
  expect(robots).not.toContain('User-agent: *');
  expect(robots).toContain('User-agent: FacebookBot\nDisallow: /');
  expect(robots).toContain('User-agent: PerplexityBot\nAllow: /');
  expect(robots).toContain(
    'Sitemap: https://zine.rileyperalta.com/sitemap-index.xml',
  );

  const redirects = readFileSync('dist/_redirects', 'utf8');
  expect(redirects).toContain('/sitemap.xml /sitemap-index.xml 301');
  expect(redirects).toContain('/fold /proof/ 301');

  expect(readFileSync('dist/404.html', 'utf8')).toContain('Page not found');

  expect(readFileSync('dist/index.html', 'utf8')).toContain(
    '<link rel="canonical" href="https://zine.rileyperalta.com/">',
  );
  expect(readFileSync('dist/proof/index.html', 'utf8')).toContain(
    '<link rel="canonical" href="https://zine.rileyperalta.com/proof/">',
  );
});
