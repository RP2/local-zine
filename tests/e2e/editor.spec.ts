import { expect, test, type Download } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

async function bytesOf(download: Download): Promise<Uint8Array> {
  const stream = await (
    download as unknown as {
      createReadStream(): Promise<AsyncIterable<Uint8Array>>;
    }
  ).createReadStream();

  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) {
    chunks.push(new Uint8Array(chunk));
  }

  const out = new Uint8Array(
    chunks.reduce((total, chunk) => total + chunk.length, 0),
  );
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function jpegSize(bytes: Uint8Array): { width: number; height: number } {
  let index = 2;

  while (index < bytes.length) {
    if (bytes[index] !== 0xff) {
      index += 1;
      continue;
    }

    const marker = bytes[index + 1];
    index += 2;

    if (marker === 0xd8 || marker === 0xd9) continue;
    if (marker === 0xda) break;

    const length = (bytes[index] << 8) | bytes[index + 1];
    if (marker >= 0xc0 && marker <= 0xc2) {
      return {
        height: (bytes[index + 3] << 8) | bytes[index + 4],
        width: (bytes[index + 5] << 8) | bytes[index + 6],
      };
    }

    index += length;
  }

  throw new Error('JPEG size not found');
}

test('renders the sheet, selects pages, and makes no external requests', async ({
  page,
}) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.host !== '127.0.0.1:4321') external.push(request.url());
  });

  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Source' })).toHaveAttribute(
    'href',
    'https://github.com/RP2/local-zine',
  );

  await expect(page.getByRole('heading', { name: 'Local Zine' })).toBeVisible();

  const pages = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button');
  await expect(pages).toHaveCount(8);

  const inspector = page.getByRole('complementary', {
    name: 'Selected page',
  });
  await expect(inspector).toContainText('Front cover');

  await pages.nth(2).click();
  await expect(inspector).toContainText('Page 2');
  await expect(pages.nth(2)).toHaveAttribute('aria-pressed', 'true');

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();

  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();
  const ratio = box!.width / box!.height;
  expect(ratio).toBeGreaterThan(1.25);
  expect(ratio).toBeLessThan(1.34);

  const viewport = page.viewportSize();
  expect(viewport).not.toBeNull();
  const centreX = box!.x + box!.width / 2;
  expect(Math.abs(centreX - viewport!.width / 2)).toBeLessThan(1);

  // The front cover sits in column 1, bottom row: 37.5% across, 75% down.
  await canvas.click({
    position: { x: box!.width * 0.375, y: box!.height * 0.75 },
  });
  await expect(inspector).toContainText('Front cover');

  expect(external).toEqual([]);
});

test('keeps sidebar rules aligned without overflow', async ({ page }) => {
  await page.goto('/');

  const lastPage = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button')
    .last();
  await expect(lastPage).toHaveCSS('border-bottom-width', '1px');

  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');
  await expect(page.locator('.hint')).toBeVisible();

  const pane = page.locator('#page-pane');
  const paneBox = await pane.boundingBox();
  expect(paneBox).not.toBeNull();
  const borders = await pane.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      left: Number.parseFloat(style.borderLeftWidth),
      right: Number.parseFloat(style.borderRightWidth),
    };
  });

  for (const selector of ['.copy', '.photo', '.hint', '.reset']) {
    const box = await page.locator(selector).boundingBox();
    expect(box, selector).not.toBeNull();
    expect(box!.x, selector).toBeCloseTo(paneBox!.x + borders.left, 0);
    expect(box!.x + box!.width, selector).toBeCloseTo(
      paneBox!.x + paneBox!.width - borders.right,
      0,
    );
  }

  const overflow = await pane.evaluate(
    (element) => element.scrollWidth - element.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);

  const title = page.getByLabel('Title', { exact: true });
  await title.focus();
  await expect(title).toHaveCSS('outline-width', '2px');
  await expect(title).toHaveCSS('outline-style', 'solid');
});

test('exports a 300 DPI JPG and PDF', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel('Title', { exact: true }).fill('Summer Nights');
  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');
  await expect(
    page.getByRole('complementary', { name: 'Selected page' }),
  ).toContainText('600 × 400 px');

  const jpgDownload = page.waitForEvent('download');
  await page.locator('summary').click();
  await page.getByRole('button', { name: /JPG/ }).click();
  const jpg = await jpgDownload;

  expect(jpg.suggestedFilename()).toMatch(
    /^summer-nights-\d{4}-\d{2}-\d{2}\.jpg$/,
  );
  expect(jpegSize(await bytesOf(jpg))).toEqual({
    width: 3300,
    height: 2550,
  });

  const pdfDownload = page.waitForEvent('download');
  await page.locator('summary').click();
  await page.getByRole('button', { name: /PDF/ }).click();
  const pdf = await pdfDownload;

  expect(pdf.suggestedFilename()).toMatch(
    /^summer-nights-\d{4}-\d{2}-\d{2}\.pdf$/,
  );

  const doc = await PDFDocument.load(await bytesOf(pdf));
  const pdfPage = doc.getPages()[0];
  expect(pdfPage.getWidth()).toBeCloseTo(792, 1);
  expect(pdfPage.getHeight()).toBeCloseTo(612, 1);
});

test('switches between US Letter and A4', async ({ page }) => {
  await page.goto('/');

  const canvas = page.locator('canvas');
  await expect(canvas).toBeVisible();
  await expect(page.getByRole('button', { name: 'US Letter' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'US Letter' })).toHaveAttribute(
    'data-size',
    '8.5 × 11 in',
  );

  await page.getByRole('button', { name: 'A4' }).click();
  await expect(page.getByRole('button', { name: 'A4' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'A4' })).toHaveAttribute(
    'data-size',
    '8.27 × 11.69 in',
  );

  await expect
    .poll(async () => {
      const box = await canvas.boundingBox();
      return box ? box.width / box.height : 0;
    })
    .toBeCloseTo(297 / 210, 2);
});

test('imports a photo, changes fit, and pans', async ({ page }) => {
  await page.goto('/');

  const pages = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button');
  await pages.nth(1).click();

  const inspector = page.getByRole('complementary', {
    name: 'Selected page',
  });
  await expect(inspector).toContainText('No photo on this page');

  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');
  await expect(inspector).toContainText('600 × 400 px');
  await expect(page.getByRole('button', { name: 'Cover' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.getByRole('button', { name: 'Contain' }).click();
  await expect(page.getByRole('button', { name: 'Contain' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  // Cover again so there is horizontal slack to pan.
  await page.getByRole('button', { name: 'Cover' }).click();

  const canvas = page.locator('canvas');
  const box = await canvas.boundingBox();
  expect(box).not.toBeNull();

  // Page 1 is column 2, bottom row.
  const x = box!.x + box!.width * 0.625;
  const y = box!.y + box!.height * 0.75;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 5 });
  await page.mouse.up();

  await expect(inspector).not.toContainText('0.00, 0.00');
});

test('loads a photo on all eight pages', async ({ page }) => {
  await page.goto('/');

  const pages = page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button');
  const input = page.locator('input[type=file][accept*="image"]');
  const inspector = page.getByRole('complementary', {
    name: 'Selected page',
  });

  for (let index = 0; index < 8; index += 1) {
    await pages.nth(index).click();
    await input.setInputFiles('tests/fixtures/photo.jpg');
    await expect(inspector).toContainText('600 × 400 px');
  }
});

test('rejects a HEIC file with a clear message', async ({ page }) => {
  await page.goto('/');

  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/sample.heic');

  await expect(
    page
      .getByRole('complementary', { name: 'Selected page' })
      .getByRole('alert'),
  ).toContainText('HEIC');
});

test('edits cover text and a caption', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel('Title', { exact: true }).fill('Summer Nights');
  await page.getByLabel('Subtitle').fill('A photo zine');
  await page.getByLabel('Author').fill('Riley');

  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Summer Nights',
  );
  await expect(page.getByLabel('Author')).toHaveValue('Riley');

  await page
    .getByRole('navigation', { name: 'Pages' })
    .getByRole('button', { name: /Page 1/ })
    .click();

  await page
    .getByLabel('Caption', { exact: true })
    .fill('At the lake, late afternoon.');
  await expect(page.getByLabel('Caption', { exact: true })).toHaveValue(
    'At the lake, late afternoon.',
  );
});

test('autosaves and restores after reload', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel('Title', { exact: true }).fill('Persisted');
  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');

  const inspector = page.getByRole('complementary', {
    name: 'Selected page',
  });
  await expect(inspector).toContainText('600 × 400 px');
  await page.waitForTimeout(800);

  await page.reload();

  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Persisted',
  );
  await expect(inspector).toContainText('600 × 400 px');
});

test('round-trips a .zine file and resets', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel('Title', { exact: true }).fill('Zine Trip');
  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');

  const inspector = page.getByRole('complementary', {
    name: 'Selected page',
  });
  await expect(inspector).toContainText('600 × 400 px');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('summary').click();
  await page.getByRole('button', { name: 'Save .zine' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(
    /^zine-trip-\d{4}-\d{2}-\d{2}\.zine$/,
  );
  await download.saveAs('/tmp/opencode/roundtrip.zine');

  await page.getByRole('button', { name: 'Start over' }).click();
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue('');

  await page.locator('summary').click();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Open \.zine/ }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles('/tmp/opencode/roundtrip.zine');

  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'Zine Trip',
  );
  await expect(inspector).toContainText('600 × 400 px');
});

test('rejects a malformed .zine', async ({ page }) => {
  await page.goto('/');

  await page.locator('summary').click();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Open \.zine/ }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles('tests/fixtures/bad.zine');

  await expect(page.getByRole('alert')).toContainText(/valid \.zine|manifest/i);
});

test.describe('short desktop', () => {
  test.use({ viewport: { width: 1366, height: 768 } });

  test('keeps the whole sheet above the footer', async ({ page }) => {
    await page.goto('/');

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    const sheet = await canvas.boundingBox();
    const footer = await page.locator('.site-footer').boundingBox();
    expect(sheet).not.toBeNull();
    expect(footer).not.toBeNull();
    expect(sheet!.y).toBeGreaterThanOrEqual(0);
    expect(sheet!.y + sheet!.height).toBeLessThanOrEqual(footer!.y);
  });
});

test.describe('narrow screen', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('uses edge drawers and keeps the editor inside the viewport', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const pagesNav = page.getByRole('navigation', { name: 'Pages' });
    await expect(pagesNav).toBeHidden();

    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();

    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(390);
    expect(box!.height).toBeLessThanOrEqual(844);
    expect(box!.width).toBeLessThan(box!.height);

    const stage = await page.locator('.stage').boundingBox();
    expect(stage).not.toBeNull();
    const centreX = box!.x + box!.width / 2;
    const centreY = box!.y + box!.height / 2;
    expect(Math.abs(centreX - (stage!.x + stage!.width / 2))).toBeLessThan(2);
    expect(Math.abs(centreY - (stage!.y + stage!.height / 2))).toBeLessThan(2);

    const overflow = await page.evaluate(() => {
      return (
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
      );
    });
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Open pages panel' }).click();
    await expect(pagesNav).toBeVisible();

    await pagesNav.getByRole('button', { name: /Page 2/ }).click();
    await expect(pagesNav).toBeHidden();

    await page
      .getByRole('button', { name: 'Open page settings panel' })
      .click();

    const inspector = page.getByRole('complementary', {
      name: 'Selected page',
    });
    await expect(inspector).toBeVisible();
    await expect(inspector).toContainText('Page 2');

    const paneBox = await page.locator('#page-pane').boundingBox();
    expect(paneBox).not.toBeNull();
    expect(paneBox!.y).toBeGreaterThanOrEqual(0);
    expect(paneBox!.y + paneBox!.height).toBeLessThanOrEqual(845);

    // Focus an input inside the drawer, then close it. The sheet must stay
    // centred; focus must not scroll the clipped grid.
    await page
      .getByLabel('Caption', { exact: true })
      .fill('A caption that holds focus.');
    await page.keyboard.press('Escape');
    await expect(inspector).toBeHidden();

    const stageAfter = await page.locator('.stage').boundingBox();
    const canvasAfter = await canvas.boundingBox();
    expect(stageAfter).not.toBeNull();
    expect(canvasAfter).not.toBeNull();
    expect(
      Math.abs(
        canvasAfter!.x +
          canvasAfter!.width / 2 -
          (stageAfter!.x + stageAfter!.width / 2),
      ),
    ).toBeLessThan(2);
    expect(
      Math.abs(
        canvasAfter!.y +
          canvasAfter!.height / 2 -
          (stageAfter!.y + stageAfter!.height / 2),
      ),
    ).toBeLessThan(2);

    // Rotated front cover: 25% across, 37.5% down in the rotated box.
    const rotated = await canvas.boundingBox();
    await canvas.click({
      position: { x: rotated!.width * 0.25, y: rotated!.height * 0.375 },
    });

    await page
      .getByRole('button', { name: 'Open page settings panel' })
      .click();
    await expect(inspector).toContainText('Front cover');
  });

  test('scrolls from the editor to the About section', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    const root = page.locator('#editor-root');
    const before = await root.boundingBox();
    expect(before).not.toBeNull();
    expect(before!.height).toBeCloseTo(844, 0);

    const canScroll = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight,
    );
    expect(canScroll).toBe(true);

    await page.locator('.about').scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);

    const after = await root.boundingBox();
    expect(after).not.toBeNull();
    expect(after!.height).toBeCloseTo(before!.height, 1);
  });

  test('imports a photo into a top-row page', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');

    await page.getByRole('button', { name: 'Open pages panel' }).click();
    await page
      .getByRole('navigation', { name: 'Pages' })
      .getByRole('button', { name: /Page 6/ })
      .click();

    await page
      .getByRole('button', { name: 'Open page settings panel' })
      .click();
    await page
      .locator('input[type=file][accept*="image"]')
      .setInputFiles('tests/fixtures/photo.jpg');

    const inspector = page.getByRole('complementary', {
      name: 'Selected page',
    });
    await expect(inspector).toContainText('Page 6');
    await expect(inspector).toContainText('600 × 400 px');
  });
});
