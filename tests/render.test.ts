import { describe, expect, it } from 'vitest';
import {
  SHEET_COLORS,
  renderSheet,
  type RenderContext,
} from '../src/core/render';
import { createDefaultManifest } from '../src/core/schema';
import {
  SAFE_MARGIN_MM,
  cutLineMm,
  panelRectMm,
  sheetSizeMm,
  spreadRectMm,
} from '../src/core/geometry';
import { layoutImage } from '../src/core/image';
import type { PageId } from '../src/core/schema';

interface RectCall {
  kind: 'fill' | 'stroke';
  x: number;
  y: number;
  width: number;
  height: number;
  style: string | object;
  dash: number[];
}

interface LineCall {
  points: Array<{ x: number; y: number }>;
  style: string | object;
  lineWidth: number;
  dash: number[];
}

class FakeContext implements RenderContext {
  fillStyle: string | object = '';
  strokeStyle: string | object = '';
  lineWidth = 1;

  fills: RectCall[] = [];
  strokes: RectCall[] = [];
  lines: LineCall[] = [];
  images: Array<{
    image: CanvasImageSource;
    dx: number;
    dy: number;
    dw: number;
    dh: number;
    rotation: number;
  }> = [];
  transforms: Array<
    | { kind: 'translate'; x: number; y: number }
    | { kind: 'rotate'; angle: number }
    | { kind: 'scale'; x: number; y: number }
  > = [];
  font = '';
  textBaseline = '';
  lineJoin = 'miter';
  texts: Array<{
    text: string;
    x: number;
    y: number;
    font: string;
    style: string | object;
    rotation: number;
  }> = [];
  outlined: Array<{ text: string; x: number; y: number; font: string }> = [];

  private dash: number[] = [];
  private path: Array<{ x: number; y: number }> = [];
  private rotation = 0;
  private stack: number[] = [];

  save() {
    this.stack.push(this.rotation);
  }
  restore() {
    this.rotation = this.stack.pop() ?? 0;
  }
  translate(x: number, y: number) {
    this.transforms.push({ kind: 'translate', x, y });
  }
  rotate(angle: number) {
    this.rotation += angle;
    this.transforms.push({ kind: 'rotate', angle });
  }
  scale(x: number, y: number) {
    this.transforms.push({ kind: 'scale', x, y });
  }
  beginPath() {
    this.path = [];
  }
  rect() {}
  clip() {}
  drawImage(
    image: CanvasImageSource,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ) {
    this.images.push({
      image,
      dx,
      dy,
      dw,
      dh,
      rotation: this.rotation,
    });
  }
  measureText(text: string) {
    const match = this.font.match(/([\d.]+)px/);
    const size = match ? Number(match[1]) : 1;
    return { width: text.length * size * 0.55 };
  }
  fillText(text: string, x: number, y: number) {
    this.texts.push({
      text,
      x,
      y,
      font: this.font,
      style: this.fillStyle,
      rotation: this.rotation,
    });
  }
  strokeText(text: string, x: number, y: number) {
    this.outlined.push({ text, x, y, font: this.font });
  }
  moveTo(x: number, y: number) {
    this.path = [{ x, y }];
  }
  lineTo(x: number, y: number) {
    this.path.push({ x, y });
  }
  setLineDash(segments: number[]) {
    this.dash = [...segments];
  }
  stroke() {
    this.lines.push({
      points: [...this.path],
      style: this.strokeStyle,
      lineWidth: this.lineWidth,
      dash: [...this.dash],
    });
  }
  fillRect(x: number, y: number, width: number, height: number) {
    this.fills.push({
      kind: 'fill',
      x,
      y,
      width,
      height,
      style: this.fillStyle,
      dash: [...this.dash],
    });
  }
  strokeRect(x: number, y: number, width: number, height: number) {
    this.strokes.push({
      kind: 'stroke',
      x,
      y,
      width,
      height,
      style: this.strokeStyle,
      dash: [...this.dash],
    });
  }
}

function render(
  selected: PageId | null = null,
  guides: 'editor' | 'print' = 'editor',
) {
  const manifest = createDefaultManifest('letter');
  const sheet = sheetSizeMm('letter');
  const widthPx = 1400;
  const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);
  const ctx = new FakeContext();

  renderSheet(ctx, manifest, { widthPx, heightPx, selected, guides });

  return { ctx, sheet, manifest };
}

describe('sheet renderer', () => {
  it('fills the whole sheet with paper', () => {
    const { ctx, sheet } = render();
    expect(ctx.fills[0]).toMatchObject({
      x: 0,
      y: 0,
      width: sheet.widthMm,
      height: sheet.heightMm,
      style: SHEET_COLORS.paper,
    });
  });

  it('draws the sheet border and one safe margin for the selected panel', () => {
    const { ctx, sheet } = render('front-cover');
    const rect = panelRectMm('letter', 1, 1);

    expect(ctx.strokes).toHaveLength(2);

    const border = ctx.strokes.find((call) => call.dash.length === 0);
    const margins = ctx.strokes.filter((call) => call.dash.length > 0);

    expect(border).toMatchObject({
      x: 0,
      y: 0,
      width: sheet.widthMm,
      height: sheet.heightMm,
      style: SHEET_COLORS.ink,
    });
    expect(margins).toHaveLength(1);
    expect(margins[0]).toMatchObject({
      x: rect.x + SAFE_MARGIN_MM,
      y: rect.y + SAFE_MARGIN_MM,
      width: rect.width - SAFE_MARGIN_MM * 2,
      height: rect.height - SAFE_MARGIN_MM * 2,
      style: SHEET_COLORS.safe,
    });
  });

  it('draws dotted column dividers but leaves the centre to the fold', () => {
    const { ctx, sheet } = render();

    const verticals = ctx.lines.filter(
      (call) =>
        call.style === SHEET_COLORS.ink &&
        call.points.length === 2 &&
        Math.abs(call.points[0].x - call.points[1].x) < 1e-9,
    );

    expect(verticals).toHaveLength(2);
    expect(verticals.every((call) => call.dash.length > 0)).toBe(true);

    const xs = verticals.map((call) => call.points[0].x).sort((a, b) => a - b);

    expect(xs[0]).toBeCloseTo(sheet.widthMm / 4, 10);
    expect(xs[1]).toBeCloseTo((sheet.widthMm * 3) / 4, 10);
  });

  it('cuts the middle half at the sheet centre', () => {
    const { ctx } = render();
    const cut = cutLineMm('letter');

    const line = ctx.lines.find((call) => call.style === SHEET_COLORS.cut);

    expect(line).toBeDefined();
    expect(line?.points).toHaveLength(2);
    expect(line?.points[0].x).toBeCloseTo(cut.x, 10);
    expect(line?.points[0].y).toBeCloseTo(cut.y, 10);
    expect(line?.points[1].x).toBeCloseTo(cut.x + cut.length, 10);
    expect(line?.points[1].y).toBeCloseTo(cut.y, 10);
  });

  it('draws the cut without a paper halo', () => {
    const { ctx } = render();
    const cut = cutLineMm('letter');

    expect(
      ctx.lines.some((call) => call.style === SHEET_COLORS.paper),
    ).toBe(false);

    const line = ctx.lines.find((call) => call.style === SHEET_COLORS.cut);
    expect(line?.points[0].x).toBeCloseTo(cut.x, 10);
    expect(line?.points[0].y).toBeCloseTo(cut.y, 10);
    expect(line?.points[1].x).toBeCloseTo(cut.x + cut.length, 10);
  });

  it('marks both fold axes', () => {
    const { ctx, sheet } = render();
    const folds = ctx.lines.filter(
      (call) => call.style === SHEET_COLORS.fold && call.points.length === 2,
    );

    const horizontal = folds.find(
      (call) =>
        Math.abs(call.points[0].y - sheet.heightMm / 2) < 1e-9 &&
        Math.abs(call.points[1].y - sheet.heightMm / 2) < 1e-9,
    );
    const vertical = folds.find(
      (call) =>
        Math.abs(call.points[0].x - sheet.widthMm / 2) < 1e-9 &&
        Math.abs(call.points[1].x - sheet.widthMm / 2) < 1e-9,
    );

    expect(horizontal).toBeDefined();
    expect(vertical).toBeDefined();
    expect(horizontal?.dash.length).toBeGreaterThan(0);
    expect(vertical?.dash.length).toBeGreaterThan(0);
  });

  it('rotates the sheet clockwise into a portrait canvas', () => {
    const manifest = createDefaultManifest('letter');
    const sheet = sheetSizeMm('letter');
    const ctx = new FakeContext();
    const widthPx = 800;
    const heightPx = Math.round((widthPx * sheet.widthMm) / sheet.heightMm);

    renderSheet(ctx, manifest, { widthPx, heightPx, rotated: true });

    const [translate, rotate, scale] = ctx.transforms;

    expect(translate).toEqual({ kind: 'translate', x: widthPx, y: 0 });
    expect(rotate).toEqual({ kind: 'rotate', angle: Math.PI / 2 });
    expect(scale.kind).toBe('scale');
    if (scale.kind === 'scale') {
      expect(scale.x).toBeCloseTo(widthPx / sheet.heightMm, 10);
      expect(scale.y).toBeCloseTo(heightPx / sheet.widthMm, 10);
    }
  });

  it('draws a photo with fit and panel rotation', () => {
    const manifest = createDefaultManifest('letter');
    manifest.pages.p6.mediaId = 'photo';
    manifest.media.photo = { width: 200, height: 100 };

    const image = {} as CanvasImageSource;
    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, {
      widthPx,
      heightPx,
      media: (id) =>
        id === 'photo' ? { image, width: 200, height: 100 } : undefined,
    });

    expect(ctx.images).toHaveLength(1);

    const draw = ctx.images[0];
    const rect = panelRectMm('letter', 0, 0);
    const layout = layoutImage({
      panelWidth: rect.width,
      panelHeight: rect.height,
      imageWidth: 200,
      imageHeight: 100,
      fit: 'cover',
      panX: 0,
      panY: 0,
    });

    expect(draw.rotation).toBeCloseTo(Math.PI, 10);
    expect(draw.dx).toBeCloseTo(layout.x, 10);
    expect(draw.dy).toBeCloseTo(layout.y, 10);
    expect(draw.dw).toBeCloseTo(layout.width, 10);
    expect(draw.dh).toBeCloseTo(layout.height, 10);
  });

  it('draws an interior spread once across both panels', () => {
    const manifest = createDefaultManifest('letter');
    manifest.spreads['p3-p4'] = {
      mediaId: 'photo',
      fit: 'cover',
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
    };
    manifest.media.photo = { width: 200, height: 100 };

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, {
      widthPx,
      heightPx,
      media: () => ({
        image: {} as CanvasImageSource,
        width: 200,
        height: 100,
      }),
    });

    expect(ctx.images).toHaveLength(1);

    const union = spreadRectMm('letter', 'p3-p4');
    const layout = layoutImage({
      panelWidth: union.width,
      panelHeight: union.height,
      imageWidth: 200,
      imageHeight: 100,
      fit: 'cover',
      panX: 0,
      panY: 0,
    });
    const draw = ctx.images[0];

    expect(draw.rotation).toBeCloseTo(Math.PI, 10);
    expect(draw.dx).toBeCloseTo(layout.x, 10);
    expect(draw.dy).toBeCloseTo(layout.y, 10);
    expect(draw.dw).toBeCloseTo(layout.width, 10);
    expect(draw.dh).toBeCloseTo(layout.height, 10);
  });

  it('applies zoom and rotate to a page image', () => {
    const manifest = createDefaultManifest('letter');
    manifest.pages.p1.mediaId = 'photo';
    manifest.pages.p1.zoom = 2;
    manifest.pages.p1.rotation = 90;
    manifest.media.photo = { width: 200, height: 100 };

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, {
      widthPx,
      heightPx,
      media: () => ({
        image: {} as CanvasImageSource,
        width: 200,
        height: 100,
      }),
    });

    const rect = panelRectMm('letter', 2, 1);
    const layout = layoutImage({
      panelWidth: rect.width,
      panelHeight: rect.height,
      imageWidth: 200,
      imageHeight: 100,
      fit: 'cover',
      panX: 0,
      panY: 0,
      zoom: 2,
      rotation: 90,
    });

    expect(ctx.images).toHaveLength(1);
    expect(ctx.images[0].rotation).toBeCloseTo(Math.PI / 2, 10);
    expect(ctx.images[0].dw).toBeCloseTo(layout.drawWidth, 10);
    expect(ctx.images[0].dh).toBeCloseTo(layout.drawHeight, 10);
  });

  it('omits the bar and outlines caption text when background is off', () => {
    const manifest = createDefaultManifest('letter');
    manifest.pages.p1.caption = 'At the lake';
    manifest.pages.p1.captionBackground = false;

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, { widthPx, heightPx });

    expect(ctx.fills.some((call) => call.style === SHEET_COLORS.bar)).toBe(
      false,
    );
    expect(ctx.outlined.map((item) => item.text)).toContain('At the lake');
  });

  it('outlines cover text when its background is off', () => {
    const manifest = createDefaultManifest('letter');
    manifest.cover.title = 'Summer';
    manifest.cover.background = false;

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, { widthPx, heightPx });

    expect(ctx.fills.some((call) => call.style === SHEET_COLORS.bar)).toBe(
      false,
    );
    expect(ctx.outlined.map((item) => item.text)).toContain('SUMMER');
  });

  it('draws cover text and page captions', () => {
    const manifest = createDefaultManifest('letter');
    manifest.cover.title = 'Summer';
    manifest.cover.subtitle = 'A photo zine';
    manifest.cover.author = 'Riley';
    manifest.pages.p1.caption = 'At the lake';

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const widthPx = 1400;
    const heightPx = Math.round((widthPx * sheet.heightMm) / sheet.widthMm);

    renderSheet(ctx, manifest, { widthPx, heightPx });

    const texts = ctx.texts.map((item) => item.text);
    expect(texts).toContain('SUMMER');
    expect(texts).toContain('A PHOTO ZINE');
    expect(texts).toContain('RILEY');
    expect(texts).toContain('At the lake');
  });

  it('prints only fold and cut guides', () => {
    const { ctx } = render('front-cover', 'print');

    expect(ctx.strokes).toHaveLength(0);

    const selection = ctx.fills.filter(
      (call) => call.style === SHEET_COLORS.selection,
    );
    expect(selection).toHaveLength(0);

    const folds = ctx.lines.filter((call) => call.style === SHEET_COLORS.fold);
    expect(folds).toHaveLength(4);

    const cut = ctx.lines.filter((call) => call.style === SHEET_COLORS.cut);
    expect(cut).toHaveLength(1);
    expect(cut[0].dash).toEqual(folds[0].dash);
    expect(cut[0].lineWidth).toBeCloseTo(folds[0].lineWidth, 10);

    const ink = ctx.lines.filter((call) => call.style === SHEET_COLORS.ink);
    expect(ink).toHaveLength(0);

    const paper = ctx.lines.filter(
      (call) => call.style === SHEET_COLORS.paper,
    );
    expect(paper).toHaveLength(0);
  });

  it('omits the guide across a spread image in print', () => {
    const manifest = createDefaultManifest('letter');
    manifest.spreads['p3-p4'] = {
      mediaId: 'photo',
      fit: 'cover',
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
    };

    const ctx = new FakeContext();
    const sheet = sheetSizeMm('letter');
    const panel = panelRectMm('letter', 0, 0);
    const widthPx = 1400;
    const heightPx = Math.round(
      (widthPx * sheet.heightMm) / sheet.widthMm,
    );

    renderSheet(ctx, manifest, {
      widthPx,
      heightPx,
      guides: 'print',
      media: () => ({
        image: {} as CanvasImageSource,
        width: 200,
        height: 100,
      }),
    });

    const folds = ctx.lines.filter(
      (call) => call.style === SHEET_COLORS.fold,
    );
    const gutter = folds.find(
      (call) =>
        Math.abs(call.points[0].x - panel.width * 3) < 1e-9,
    );

    expect(gutter).toBeDefined();
    expect(gutter!.points[0].y).toBeCloseTo(panel.height, 10);
    expect(gutter!.points[1].y).toBeCloseTo(sheet.heightMm, 10);
  });

  it('can omit all guides from an export', () => {
    const manifest = createDefaultManifest('letter');
    const sheet = sheetSizeMm('letter');
    const ctx = new FakeContext();
    const widthPx = 1400;
    const heightPx = Math.round(
      (widthPx * sheet.heightMm) / sheet.widthMm,
    );

    renderSheet(ctx, manifest, {
      widthPx,
      heightPx,
      guides: 'none',
    });

    expect(ctx.lines).toHaveLength(0);
    expect(ctx.strokes).toHaveLength(0);
  });

  it('tints the selected panel', () => {
    const { ctx } = render('front-cover');
    const rect = panelRectMm('letter', 1, 1);

    const tint = ctx.fills.find(
      (call) => call.style === SHEET_COLORS.selection,
    );

    expect(tint).toMatchObject({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  });

  it('draws faint placeholders with panel rotation in the editor', () => {
    const { ctx } = render();
    const texts = ctx.texts.filter(
      (call) => call.style === SHEET_COLORS.placeholder,
    );

    expect(texts.map((call) => call.text)).toEqual(
      expect.arrayContaining([
        'FRONT COVER',
        'BACK COVER',
        '1',
        'PAGE 1',
        '6',
        'PAGE 6',
      ]),
    );
    expect(texts.find((call) => call.text === '6')?.rotation).toBeCloseTo(
      Math.PI,
      10,
    );
    expect(texts.find((call) => call.text === '1')?.rotation).toBeCloseTo(
      0,
      10,
    );
  });

  it('does not draw placeholders in print mode', () => {
    const { ctx } = render(null, 'print');

    expect(
      ctx.texts.filter((call) => call.style === SHEET_COLORS.placeholder),
    ).toHaveLength(0);
  });
});
