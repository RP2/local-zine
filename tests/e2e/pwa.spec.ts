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

test('built output has no inline scripts and ships deploy files', () => {
  for (const file of htmlFiles('dist')) {
    const html = readFileSync(file, 'utf8');
    expect(html, file).not.toMatch(/<script\b(?![^>]*\bsrc=)[^>]*>/i);
  }

  expect(readFileSync('dist/_headers', 'utf8')).toBe(
    readFileSync('public/_headers', 'utf8'),
  );

  const robots = readFileSync('dist/robots.txt', 'utf8');
  expect(robots).toContain('User-agent: *');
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
