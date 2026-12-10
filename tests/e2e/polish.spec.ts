import { expect, test, type Download } from '@playwright/test';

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

function pages(page: import('@playwright/test').Page) {
  return page.getByRole('navigation', { name: 'Pages' }).getByRole('button');
}

function inspector(page: import('@playwright/test').Page) {
  return page.getByRole('complementary', { name: 'Selected page' });
}

async function addPhoto(page: import('@playwright/test').Page) {
  await page
    .locator('input[type=file][accept*="image"]')
    .setInputFiles('tests/fixtures/photo.jpg');
}

test('spans a photo across an interior spread and splits it again', async ({
  page,
}) => {
  await page.goto('/');

  await pages(page).nth(1).click();
  await addPhoto(page);
  await expect(inspector(page)).toContainText('600 × 400 px');

  await page.getByRole('button', { name: 'Span both pages' }).click();
  await expect(inspector(page)).toContainText('Spread with Page 2');
  await expect(
    page.getByRole('button', { name: 'Split spread' }),
  ).toBeVisible();

  await pages(page).nth(2).click();
  await expect(inspector(page)).toContainText('Page 2');
  await expect(inspector(page)).toContainText('600 × 400 px');
  await expect(inspector(page)).toContainText('Spread with Page 1');

  await page.getByRole('button', { name: 'Split spread' }).click();
  await expect(
    page.getByRole('button', { name: 'Span both pages' }),
  ).toBeVisible();

  await pages(page).nth(1).click();
  await expect(inspector(page)).toContainText('600 × 400 px');
});

test('exports a top-row spread at 300 DPI', async ({ page }) => {
  await page.goto('/');

  await pages(page).nth(3).click();
  await addPhoto(page);
  await page.getByRole('button', { name: 'Span both pages' }).click();
  await expect(inspector(page)).toContainText('Spread with Page 4');

  const downloadPromise = page.waitForEvent('download');
  await page.locator('summary').click();
  await page.getByRole('button', { name: /JPG/ }).click();
  const download = await downloadPromise;

  expect(jpegSize(await bytesOf(download))).toEqual({
    width: 3300,
    height: 2550,
  });
});

test('restores an active spread after reload', async ({ page }) => {
  await page.goto('/');

  await pages(page).nth(1).click();
  await addPhoto(page);
  await page.getByRole('button', { name: 'Span both pages' }).click();
  await page.waitForTimeout(800);

  await page.reload();

  await pages(page).nth(1).click();
  await expect(inspector(page)).toContainText('Spread with Page 2');
  await expect(inspector(page)).toContainText('600 × 400 px');
});

test('zooms, rotates, and resets the shared photo controls', async ({
  page,
}) => {
  await page.goto('/');

  await pages(page).nth(1).click();
  await addPhoto(page);

  const zoom = page.getByLabel('Zoom', { exact: true });
  await zoom.evaluate((element) => {
    const input = element as HTMLInputElement;
    input.value = '2';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(inspector(page)).toContainText('2.00×');

  await page.getByRole('button', { name: 'Rotate 90°' }).click();
  await expect(inspector(page).getByText('90°', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(inspector(page)).toContainText('1.00×');
});

test('changes caption alignment, size, and text background', async ({
  page,
}) => {
  await page.goto('/');

  await pages(page).nth(1).click();
  await page.getByLabel('Caption', { exact: true }).fill('At the lake');

  const center = page.getByRole('button', { name: 'Center' });
  await center.click();
  await expect(center).toHaveAttribute('aria-pressed', 'true');

  const large = page.getByRole('button', { name: 'Large' });
  await large.click();
  await expect(large).toHaveAttribute('aria-pressed', 'true');

  const background = page.getByLabel('Text background');
  await expect(background).toBeChecked();
  await background.uncheck();
  await expect(background).not.toBeChecked();
});

test('can disable print guides', async ({ page }) => {
  await page.goto('/');
  await page.locator('summary').click();

  const guides = page.getByLabel('Print guides');
  await expect(guides).toBeChecked();
  await page.getByText('Print guides', { exact: true }).click();
  await expect(guides).not.toBeChecked();
});

test('toggles the cover text background', async ({ page }) => {
  await page.goto('/');

  await pages(page).nth(0).click();
  const background = page.getByLabel('Text background');
  await expect(background).toBeChecked();
  await background.uncheck();
  await expect(background).not.toBeChecked();
});
