import {
  COLUMNS,
  IMPOSITION,
  ROWS,
  SAFE_MARGIN_MM,
  cutLineMm,
  panelForPage,
  panelRectMm,
  panelSizeMm,
  sheetSizeMm,
  spreadRectMm,
} from './geometry';
import { layoutImage } from './image';
import { layoutCaption, layoutCover } from './text';
import { SPREAD_IDS, SPREAD_PAGES, spreadForPage } from './schema';
import { placeholderForPage } from './placeholders';
import type { PagePlaceholder } from './placeholders';
import type { Panel } from './geometry';
import type {
  Cover,
  ImageState,
  PageId,
  ZineManifest,
  ZinePage,
} from './schema';
import type { TextBlock } from './text';

/** The drawing surface the renderer needs. `CanvasRenderingContext2D` satisfies it. */
export interface RenderContext {
  fillStyle: string | object;
  strokeStyle: string | object;
  lineWidth: number;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  fillRect(x: number, y: number, width: number, height: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
  beginPath(): void;
  rect(x: number, y: number, width: number, height: number): void;
  clip(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  drawImage(
    image: CanvasImageSource,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
  font: string;
  textBaseline: string;
  lineJoin: string;
  measureText(text: string): { width: number };
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
  setLineDash(segments: number[]): void;
}

export interface RenderMedia {
  image: CanvasImageSource;
  width: number;
  height: number;
}

export type MediaResolver = (id: string) => RenderMedia | undefined;

export type RenderGuides = 'editor' | 'print' | 'none';

export interface RenderOptions {
  widthPx: number;
  heightPx: number;
  selected?: PageId | null;
  /** Draw the sheet 90 degrees clockwise into a portrait canvas. */
  rotated?: boolean;
  /** Editor shows borders and safe margins. Print shows only fold and cut. */
  guides?: RenderGuides;
  media?: MediaResolver;
}

/** Print colors are fixed. The sheet stays paper-white in every UI theme. */
export const SHEET_COLORS = {
  paper: '#ffffff',
  ink: '#1a1a1a',
  safe: '#c9c3ba',
  fold: '#7a756e',
  cut: '#b3261e',
  selection: '#f2efe8',
  placeholder: 'rgba(26, 26, 26, 0.14)',
  bar: 'rgba(17, 17, 17, 0.84)',
  textPaper: '#ffffff',
} as const;

/**
 * Draw the imposed sheet in millimetres. Callers set the canvas backing size;
 * CSS scales the result to fit the viewport without changing this geometry.
 */
export function renderSheet(
  ctx: RenderContext,
  manifest: ZineManifest,
  options: RenderOptions,
): void {
  const {
    widthPx,
    heightPx,
    selected = null,
    rotated = false,
    guides = 'editor',
    media,
  } = options;
  const print = guides === 'print';
  const editor = guides === 'editor';
  const showGuides = guides !== 'none';
  const sheet = sheetSizeMm(manifest.paper);
  const panel = panelSizeMm(manifest.paper);
  const pxPerMm = rotated ? widthPx / sheet.heightMm : widthPx / sheet.widthMm;
  const hairline = 1.5 / pxPerMm;

  ctx.save();

  if (rotated) {
    // Portrait canvas: map sheet x to canvas y, sheet y to canvas -x.
    ctx.translate(widthPx, 0);
    ctx.rotate(Math.PI / 2);
    ctx.scale(widthPx / sheet.heightMm, heightPx / sheet.widthMm);
  } else {
    ctx.scale(widthPx / sheet.widthMm, heightPx / sheet.heightMm);
  }

  ctx.fillStyle = SHEET_COLORS.paper;
  ctx.fillRect(0, 0, sheet.widthMm, sheet.heightMm);

  if (editor && selected) {
    for (const slot of IMPOSITION) {
      if (slot.page !== selected) continue;
      const rect = panelRectMm(manifest.paper, slot.col, slot.row);
      ctx.fillStyle = SHEET_COLORS.selection;
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }
  }

  // Interior spreads draw once across the union, before the panel loop.
  for (const id of SPREAD_IDS) {
    const spread = manifest.spreads[id];
    if (!spread?.mediaId || !media) continue;
    const item = media(spread.mediaId);
    if (!item) continue;
    const slot = panelForPage(SPREAD_PAGES[id][0]);
    drawImageBlock(ctx, slot, spreadRectMm(manifest.paper, id), spread, item);
  }

  for (const slot of IMPOSITION) {
    const spreadId = spreadForPage(slot.page);
    if (spreadId && manifest.spreads[spreadId]) continue;

    const rect = panelRectMm(manifest.paper, slot.col, slot.row);
    const page = manifest.pages[slot.page];
    if (page.mediaId && media) {
      const item = media(page.mediaId);
      if (item) drawImageBlock(ctx, slot, rect, page, item);
    }
  }

  for (const slot of IMPOSITION) {
    const rect = panelRectMm(manifest.paper, slot.col, slot.row);
    const page = manifest.pages[slot.page];

    if (slot.page === 'front-cover') {
      drawCoverText(ctx, slot, rect, manifest.cover);
    } else if (page.caption) {
      drawCaptionText(ctx, slot, rect, page);
    }
  }

  if (editor) {
    for (const slot of IMPOSITION) {
      const placeholder = placeholderForPage(manifest, slot.page);
      if (!placeholder) continue;
      const rect = panelRectMm(manifest.paper, slot.col, slot.row);
      drawPlaceholder(ctx, slot, rect, placeholder);
    }

    for (const slot of IMPOSITION) {
      const rect = panelRectMm(manifest.paper, slot.col, slot.row);
      ctx.setLineDash([1.2, 1.2]);
      ctx.strokeStyle = SHEET_COLORS.safe;
      ctx.lineWidth = hairline * 0.75;
      ctx.strokeRect(
        rect.x + SAFE_MARGIN_MM,
        rect.y + SAFE_MARGIN_MM,
        rect.width - SAFE_MARGIN_MM * 2,
        rect.height - SAFE_MARGIN_MM * 2,
      );
    }

    // Sheet edge and column dividers. The centre line is a fold, so it gets
    // the dotted treatment below with the other creases.
    ctx.setLineDash([]);
    ctx.strokeStyle = SHEET_COLORS.ink;
    ctx.lineWidth = hairline;
    ctx.strokeRect(0, 0, sheet.widthMm, sheet.heightMm);

    ctx.setLineDash([1.6, 1.6]);
    ctx.lineWidth = hairline * 1.1;
    for (let col = 1; col < COLUMNS; col += 1) {
      const x = col * panel.widthMm;
      if (Math.abs(x - sheet.widthMm / 2) < 1e-9) continue;
      line(ctx, x, 0, x, sheet.heightMm);
    }
  }

  if (showGuides) {
    // Fold axes run the full sheet. The cut is drawn over them, centered.
    ctx.setLineDash([1.6, 1.6]);
    ctx.strokeStyle = SHEET_COLORS.fold;
    ctx.lineWidth = hairline * 1.1;

  if (print) {
    // A spread image should not have a guide printed through it. Keep the
    // crease on the other row, and keep the full line when no spread uses it.
    const coveredRows = new Map<number, Set<number>>();
    for (const id of SPREAD_IDS) {
      if (!manifest.spreads[id]?.mediaId) continue;
      const [first, second] = SPREAD_PAGES[id];
      const a = panelForPage(first);
      const b = panelForPage(second);
      const col = Math.max(a.col, b.col);
      const rows = coveredRows.get(col) ?? new Set<number>();
      rows.add(a.row);
      coveredRows.set(col, rows);
    }

    for (let col = 1; col < COLUMNS; col += 1) {
      const x = col * panel.widthMm;
      const rows = coveredRows.get(col);
      if (!rows) {
        line(ctx, x, 0, x, sheet.heightMm);
        continue;
      }
      for (let row = 0; row < ROWS; row += 1) {
        if (rows.has(row)) continue;
        line(
          ctx,
          x,
          row * panel.heightMm,
          x,
          (row + 1) * panel.heightMm,
        );
      }
    }
    line(ctx, 0, sheet.heightMm / 2, sheet.widthMm, sheet.heightMm / 2);
  } else {
    line(ctx, 0, sheet.heightMm / 2, sheet.widthMm, sheet.heightMm / 2);
    line(ctx, sheet.widthMm / 2, 0, sheet.widthMm / 2, sheet.heightMm);
  }

  const cut = cutLineMm(manifest.paper);

  // Editor-only paper underlay so the cut reads over any photo. Export keeps
  // the red dotted line clean, with no white halo.
  if (!print) {
    ctx.setLineDash([]);
    ctx.strokeStyle = SHEET_COLORS.paper;
    ctx.lineWidth = hairline * 4;
    line(ctx, cut.x, cut.y, cut.x + cut.length, cut.y);
  }

  // Export uses the same dotted rhythm and weight as the folds, so the cut
  // stays legible without a heavy line across the artwork. Red still marks it.
  ctx.setLineDash(print ? [1.6, 1.6] : [2, 1.5]);
  ctx.strokeStyle = SHEET_COLORS.cut;
  ctx.lineWidth = hairline * (print ? 1.1 : 2);
  line(ctx, cut.x, cut.y, cut.x + cut.length, cut.y);
  }

  if (editor && selected) {
    const slot = IMPOSITION.find((item) => item.page === selected);
    if (slot) {
      const rect = panelRectMm(manifest.paper, slot.col, slot.row);
      ctx.setLineDash([]);
      ctx.strokeStyle = SHEET_COLORS.ink;
      ctx.lineWidth = hairline * 2;
      ctx.strokeRect(
        rect.x + hairline,
        rect.y + hairline,
        rect.width - hairline * 2,
        rect.height - hairline * 2,
      );
    }
  }

  ctx.restore();
}

function drawImageBlock(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  state: ImageState,
  media: RenderMedia,
): void {
  const layout = layoutImage({
    panelWidth: rect.width,
    panelHeight: rect.height,
    imageWidth: media.width,
    imageHeight: media.height,
    fit: state.fit,
    panX: state.panX,
    panY: state.panY,
    zoom: state.zoom,
    rotation: state.rotation,
  });

  withPanel(ctx, slot, rect, () => {
    if (layout.rotation === 0) {
      ctx.drawImage(
        media.image,
        layout.x,
        layout.y,
        layout.width,
        layout.height,
      );
      return;
    }

    ctx.save();
    ctx.translate(layout.x + layout.width / 2, layout.y + layout.height / 2);
    ctx.rotate((layout.rotation * Math.PI) / 180);
    ctx.drawImage(
      media.image,
      -layout.drawWidth / 2,
      -layout.drawHeight / 2,
      layout.drawWidth,
      layout.drawHeight,
    );
    ctx.restore();
  });
}

function drawCoverText(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  cover: Cover,
): void {
  const layout = layoutCover(
    ctx,
    rect.width,
    rect.height,
    cover,
    SAFE_MARGIN_MM,
  );
  if (!layout.top && !layout.author) return;

  withPanel(ctx, slot, rect, () => {
    if (layout.top) drawTextBlock(ctx, layout.top, cover.background);
    if (layout.author) drawTextBlock(ctx, layout.author, cover.background);
  });
}

function drawCaptionText(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  page: ZinePage,
): void {
  const block = layoutCaption(
    ctx,
    rect.width,
    rect.height,
    page.caption,
    SAFE_MARGIN_MM,
    { align: page.captionAlign, size: page.captionSize },
  );
  if (!block) return;

  withPanel(ctx, slot, rect, () =>
    drawTextBlock(ctx, block, page.captionBackground),
  );
}

function drawPlaceholder(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  placeholder: PagePlaceholder,
): void {
  withPanel(ctx, slot, rect, () => {
    const maxSize = Math.min(rect.width, rect.height) * 0.26;
    ctx.font = `800 ${maxSize}px system-ui, sans-serif`;
    const measured = ctx.measureText(placeholder.title).width;
    const size = Math.min(
      maxSize,
      (maxSize * rect.width * 0.8) / Math.max(measured, 1),
    );

    ctx.textBaseline = 'middle';
    ctx.fillStyle = SHEET_COLORS.placeholder;
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    const titleWidth = ctx.measureText(placeholder.title).width;
    const titleY = rect.height / 2 - (placeholder.label ? size * 0.35 : 0);
    ctx.fillText(placeholder.title, (rect.width - titleWidth) / 2, titleY);

    if (!placeholder.label) return;
    const labelSize = Math.max(2, size * 0.28);
    ctx.font = `600 ${labelSize}px ui-monospace, monospace`;
    const labelWidth = ctx.measureText(placeholder.label).width;
    ctx.fillText(
      placeholder.label,
      (rect.width - labelWidth) / 2,
      rect.height / 2 + size * 0.55,
    );
  });
}

function fontSize(font: string): number {
  const match = font.match(/([\d.]+)px/);
  return match ? Number(match[1]) : 3;
}

function drawTextBlock(
  ctx: RenderContext,
  block: TextBlock,
  background: boolean,
): void {
  ctx.textBaseline = 'top';

  if (background) {
    ctx.fillStyle = SHEET_COLORS.bar;
    ctx.fillRect(block.bar.x, block.bar.y, block.bar.width, block.bar.height);
  } else {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = SHEET_COLORS.ink;
  }

  ctx.fillStyle = SHEET_COLORS.textPaper;

  for (const line of block.lines) {
    ctx.font = line.font;
    if (!background) {
      ctx.lineWidth = Math.max(0.18, fontSize(line.font) * 0.07);
      ctx.strokeText(line.text, line.x, line.y);
    }
    ctx.fillText(line.text, line.x, line.y);
  }
}

function withPanel(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  draw: () => void,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.width, rect.height);
  ctx.clip();
  ctx.translate(rect.x + rect.width / 2, rect.y + rect.height / 2);
  if (slot.rotation === 180) ctx.rotate(Math.PI);
  ctx.translate(-rect.width / 2, -rect.height / 2);
  draw();
  ctx.restore();
}

function line(
  ctx: RenderContext,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
