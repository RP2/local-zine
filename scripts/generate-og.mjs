// Generates the 1200x630 social card. Run with `npm run og`.
// Uses system fonts and no network access.

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const outDir = join(root, 'public');
const outFile = join(outDir, 'og.png');
mkdirSync(outDir, { recursive: true });

const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Local Zine</title>
    <style>
      * { box-sizing: border-box; }
      html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
      body {
        background: #fff;
        color: #1a1a1a;
        font-family: system-ui, -apple-system, "Segoe UI", Arial, sans-serif;
      }
      .card {
        display: grid;
        grid-template-columns: 1.12fr 0.88fr;
        width: 1200px;
        height: 630px;
      }
      .copy {
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding: 72px 56px 72px 72px;
      }
      .kicker {
        margin: 0 0 28px;
        font: 700 18px/1.2 ui-monospace, "Courier New", monospace;
        letter-spacing: 0.08em;
        text-transform: uppercase;
      }
      h1 {
        margin: 0;
        font-size: 92px;
        line-height: 0.95;
        letter-spacing: -0.055em;
      }
      .tagline {
        margin: 34px 0 0;
        max-width: 570px;
        font-size: 42px;
        font-weight: 650;
        line-height: 1.12;
        letter-spacing: -0.025em;
      }
      .meta {
        margin: 54px 0 0;
        font: 18px/1.4 ui-monospace, "Courier New", monospace;
      }
      .motif {
        display: grid;
        place-items: center;
        border-left: 2px solid #1a1a1a;
        padding: 64px;
      }
      .sheet {
        position: relative;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        grid-template-rows: repeat(2, 1fr);
        width: 420px;
        height: 325px;
        border: 3px solid #1a1a1a;
        background: #fff;
      }
      .panel {
        display: grid;
        place-items: center;
        font: 700 22px/1 ui-monospace, "Courier New", monospace;
      }
      .panel.top span {
        display: inline-block;
        transform: rotate(180deg);
      }
      .crease-v,
      .crease-h,
      .cut {
        position: absolute;
        pointer-events: none;
      }
      .crease-v {
        top: 0;
        bottom: 0;
        border-left: 2px dotted #1a1a1a;
      }
      .crease-v.left {
        left: calc(25% - 1px);
      }
      .crease-v.center {
        left: calc(50% - 1px);
      }
      .crease-v.right {
        left: calc(75% - 1px);
      }
      .crease-h {
        top: calc(50% - 1px);
        border-top: 2px dotted #1a1a1a;
      }
      .crease-h.left {
        left: 0;
        width: 25%;
      }
      .crease-h.right {
        right: 0;
        width: 25%;
      }
      .cut {
        top: calc(50% - 2px);
        left: 25%;
        width: 50%;
        border-top: 4px dashed #1a1a1a;
      }
    </style>
  </head>
  <body>
    <main class="card">
      <section class="copy">
        <p class="kicker">One-sheet photo zine maker</p>
        <h1>Local Zine</h1>
        <p class="tagline">One sheet. Eight pages. Nothing uploaded.</p>
        <p class="meta">US Letter / A4 · 300 DPI JPG or PDF</p>
      </section>
      <section class="motif" aria-label="Four-column, two-row fold grid">
        <div class="sheet">
          <div class="panel top"><span>6</span></div>
          <div class="panel top"><span>5</span></div>
          <div class="panel top"><span>4</span></div>
          <div class="panel top"><span>3</span></div>
          <div class="panel">back</div>
          <div class="panel">front</div>
          <div class="panel">1</div>
          <div class="panel">2</div>
          <div class="crease-v left" aria-hidden="true"></div>
          <div class="crease-v center" aria-hidden="true"></div>
          <div class="crease-v right" aria-hidden="true"></div>
          <div class="crease-h left" aria-hidden="true"></div>
          <div class="crease-h right" aria-hidden="true"></div>
          <div class="cut" aria-hidden="true"></div>
        </div>
      </section>
    </main>
  </body>
</html>`;

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: 'load' });
  await page.screenshot({ path: outFile, type: 'png' });
} finally {
  await browser.close();
}

console.log('public/og.png (1200x630)');
