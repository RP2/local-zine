import {
  COLUMNS,
  IMPOSITION,
  SAFE_MARGIN_MM,
  cutLineMm,
  panelRectMm,
  panelSizeMm,
  sheetSizeMm,
} from './geometry';
import { layoutImage } from './image';
import { layoutCaption, layoutCover } from './text';
import type { Panel } from './geometry';
import type { Cover, PageId, ZineManifest, ZinePage } from './schema';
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
  measureText(text: string): { width: number };
  fillText(text: string, x: number, y: number): void;
  setLineDash(segments: number[]): void;
}

export interface RenderMedia {
  image: CanvasImageSource;
  width: number;
  height: number;
}

export type MediaResolver = (id: string) => RenderMedia | undefined;

export type RenderGuides = 'editor' | 'print';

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
  const sheet = sheetSizeMm(manifest.paper);
  const panel = panelSizeMm(manifest.paper);
  const pxPerMm = rotated
    ? widthPx / sheet.heightMm
    : widthPx / sheet.widthMm;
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

  for (const slot of IMPOSITION) {
    const rect = panelRectMm(manifest.paper, slot.col, slot.row);
    const page = manifest.pages[slot.page];

    if (!print && selected === slot.page) {
      ctx.fillStyle = SHEET_COLORS.selection;
      ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
    }

    if (page.mediaId && media) {
      const item = media(page.mediaId);
      if (item) drawPageImage(ctx, slot, rect, page, item);
    }

    if (slot.page === 'front-cover') {
      drawCoverText(ctx, slot, rect, manifest.cover);
    } else if (page.caption) {
      drawCaptionText(ctx, slot, rect, page.caption);
    }
  }

  if (!print) {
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

    // Sheet edge and solid column dividers. The centre lines are folds, so
    // they stay clear here and get the dotted treatment below.
    ctx.setLineDash([]);
    ctx.strokeStyle = SHEET_COLORS.ink;
    ctx.lineWidth = hairline;
    ctx.strokeRect(0, 0, sheet.widthMm, sheet.heightMm);

    for (let col = 1; col < COLUMNS; col += 1) {
      const x = col * panel.widthMm;
      if (Math.abs(x - sheet.widthMm / 2) < 1e-9) continue;
      line(ctx, x, 0, x, sheet.heightMm);
    }
  }

  // Fold axes run the full sheet. The cut is drawn over them, centered.
  ctx.setLineDash([1.6, 1.6]);
  ctx.strokeStyle = SHEET_COLORS.fold;
  ctx.lineWidth = hairline * 1.1;

  if (print) {
    for (let col = 1; col < COLUMNS; col += 1) {
      const x = col * panel.widthMm;
      line(ctx, x, 0, x, sheet.heightMm);
    }
    line(ctx, 0, sheet.heightMm / 2, sheet.widthMm, sheet.heightMm / 2);
  } else {
    line(ctx, 0, sheet.heightMm / 2, sheet.widthMm, sheet.heightMm / 2);
    line(ctx, sheet.widthMm / 2, 0, sheet.widthMm / 2, sheet.heightMm);
  }

  const cut = cutLineMm(manifest.paper);

  // Paper underlay so the cut reads over any photo, including red content.
  ctx.setLineDash([]);
  ctx.strokeStyle = SHEET_COLORS.paper;
  ctx.lineWidth = hairline * 4;
  line(ctx, cut.x, cut.y, cut.x + cut.length, cut.y);

  ctx.setLineDash([2, 1.5]);
  ctx.strokeStyle = SHEET_COLORS.cut;
  ctx.lineWidth = hairline * 2;
  line(ctx, cut.x, cut.y, cut.x + cut.length, cut.y);

  if (!print && selected) {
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

function drawPageImage(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  page: ZinePage,
  media: RenderMedia,
): void {
  const layout = layoutImage({
    panelWidth: rect.width,
    panelHeight: rect.height,
    imageWidth: media.width,
    imageHeight: media.height,
    fit: page.fit,
    panX: page.panX,
    panY: page.panY,
  });

  withPanel(ctx, slot, rect, () => {
    ctx.drawImage(
      media.image,
      layout.x,
      layout.y,
      layout.width,
      layout.height,
    );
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
    if (layout.top) drawTextBlock(ctx, layout.top);
    if (layout.author) drawTextBlock(ctx, layout.author);
  });
}

function drawCaptionText(
  ctx: RenderContext,
  slot: Panel,
  rect: { x: number; y: number; width: number; height: number },
  caption: string,
): void {
  const block = layoutCaption(
    ctx,
    rect.width,
    rect.height,
    caption,
    SAFE_MARGIN_MM,
  );
  if (!block) return;

  withPanel(ctx, slot, rect, () => drawTextBlock(ctx, block));
}

function drawTextBlock(ctx: RenderContext, block: TextBlock): void {
  ctx.fillStyle = SHEET_COLORS.bar;
  ctx.fillRect(
    block.bar.x,
    block.bar.y,
    block.bar.width,
    block.bar.height,
  );

  ctx.fillStyle = SHEET_COLORS.textPaper;
  ctx.textBaseline = 'top';

  for (const line of block.lines) {
    ctx.font = line.font;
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
