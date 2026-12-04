import {
  COLUMNS,
  IMPOSITION,
  SAFE_MARGIN_MM,
  cutLineMm,
  panelRectMm,
  panelSizeMm,
  sheetSizeMm,
} from './geometry';
import type { PageId, ZineManifest } from './schema';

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
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  stroke(): void;
  setLineDash(segments: number[]): void;
}

export interface RenderOptions {
  widthPx: number;
  heightPx: number;
  selected?: PageId | null;
  /** Draw the sheet 90 degrees clockwise into a portrait canvas. */
  rotated?: boolean;
}

/** Print colors are fixed. The sheet stays paper-white in every UI theme. */
export const SHEET_COLORS = {
  paper: '#ffffff',
  ink: '#1a1a1a',
  safe: '#c9c3ba',
  fold: '#7a756e',
  cut: '#b3261e',
  selection: '#f2efe8',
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
  const { widthPx, heightPx, selected = null, rotated = false } = options;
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
    if (selected !== slot.page) continue;
    const rect = panelRectMm(manifest.paper, slot.col, slot.row);
    ctx.fillStyle = SHEET_COLORS.selection;
    ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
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

  // Sheet edge and solid column dividers. The centre lines are folds, so they
  // stay clear here and get the dotted treatment below.
  ctx.setLineDash([]);
  ctx.strokeStyle = SHEET_COLORS.ink;
  ctx.lineWidth = hairline;
  ctx.strokeRect(0, 0, sheet.widthMm, sheet.heightMm);

  for (let col = 1; col < COLUMNS; col += 1) {
    const x = col * panel.widthMm;
    if (Math.abs(x - sheet.widthMm / 2) < 1e-9) continue;
    line(ctx, x, 0, x, sheet.heightMm);
  }

  // Fold axes run the full sheet. The cut is drawn over them, centered.
  ctx.setLineDash([1.6, 1.6]);
  ctx.strokeStyle = SHEET_COLORS.fold;
  ctx.lineWidth = hairline * 1.1;
  line(ctx, 0, sheet.heightMm / 2, sheet.widthMm, sheet.heightMm / 2);
  line(ctx, sheet.widthMm / 2, 0, sheet.widthMm / 2, sheet.heightMm);

  const cut = cutLineMm(manifest.paper);
  ctx.setLineDash([2, 1.5]);
  ctx.strokeStyle = SHEET_COLORS.cut;
  ctx.lineWidth = hairline * 2;
  line(ctx, cut.x, cut.y, cut.x + cut.length, cut.y);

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
