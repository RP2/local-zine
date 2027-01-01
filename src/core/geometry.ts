import { multiply, rotationDeg, translation } from './affine';
import type { Matrix } from './affine';
import type { Scope } from './elements';
import { PAGE_IDS, SPREAD_PAGES } from './manifest-constants';
import type { PageId, PaperSize, SpreadId } from './manifest-constants';

export interface SizeMm {
  widthMm: number;
  heightMm: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HorizontalLine {
  x: number;
  y: number;
  length: number;
}

export interface Panel {
  page: PageId;
  col: number;
  row: number;
  rotation: 0 | 180;
}

export const COLUMNS = 4;
export const ROWS = 2;
export const PANEL_COUNT = COLUMNS * ROWS;
export const SAFE_MARGIN_MM = 5;
export const PRINT_DPI = 300;

export const PAPER_MM: Record<PaperSize, SizeMm> = {
  letter: { widthMm: 279.4, heightMm: 215.9 },
  a4: { widthMm: 297, heightMm: 210 },
};

/**
 * Page to physical slot mapping. Source of truth: docs/FOLD.md.
 * The top row is rotated 180 degrees so it reads upright after folding.
 */
export const IMPOSITION: readonly Panel[] = [
  { page: 'p6', col: 0, row: 0, rotation: 180 },
  { page: 'p5', col: 1, row: 0, rotation: 180 },
  { page: 'p4', col: 2, row: 0, rotation: 180 },
  { page: 'p3', col: 3, row: 0, rotation: 180 },
  { page: 'back-cover', col: 0, row: 1, rotation: 0 },
  { page: 'front-cover', col: 1, row: 1, rotation: 0 },
  { page: 'p1', col: 2, row: 1, rotation: 0 },
  { page: 'p2', col: 3, row: 1, rotation: 0 },
];

/** Logical pages in reading order. */
export const READING_ORDER = PAGE_IDS;

export function sheetSizeMm(paper: PaperSize): SizeMm {
  return { ...PAPER_MM[paper] };
}

export function panelSizeMm(paper: PaperSize): SizeMm {
  const sheet = PAPER_MM[paper];
  return {
    widthMm: sheet.widthMm / COLUMNS,
    heightMm: sheet.heightMm / ROWS,
  };
}

export function panelRectMm(paper: PaperSize, col: number, row: number): Rect {
  if (!Number.isInteger(col) || !Number.isInteger(row)) {
    throw new RangeError(`Panel coordinates must be integers: ${col},${row}`);
  }
  if (col < 0 || col >= COLUMNS || row < 0 || row >= ROWS) {
    throw new RangeError(`Panel coordinates out of range: ${col},${row}`);
  }
  const panel = panelSizeMm(paper);
  return {
    x: col * panel.widthMm,
    y: row * panel.heightMm,
    width: panel.widthMm,
    height: panel.heightMm,
  };
}

export function mmToPx(mm: number, dpi: number = PRINT_DPI): number {
  return (mm / 25.4) * dpi;
}

export function sheetPixels(
  paper: PaperSize,
  dpi: number = PRINT_DPI,
): { width: number; height: number } {
  const sheet = PAPER_MM[paper];
  return {
    width: Math.round(mmToPx(sheet.widthMm, dpi)),
    height: Math.round(mmToPx(sheet.heightMm, dpi)),
  };
}

export function panelPixels(
  paper: PaperSize,
  dpi: number = PRINT_DPI,
): { width: number; height: number } {
  const sheet = sheetPixels(paper, dpi);
  return {
    width: sheet.width / COLUMNS,
    height: sheet.height / ROWS,
  };
}

/**
 * The single cut: horizontal at the sheet centre, spanning the two middle
 * columns. Half the sheet width, centered on the vertical centre line.
 */
export function cutLineMm(paper: PaperSize): HorizontalLine {
  const sheet = PAPER_MM[paper];
  const length = sheet.widthMm / 2;
  return {
    x: (sheet.widthMm - length) / 2,
    y: sheet.heightMm / 2,
    length,
  };
}

export function panelForPage(page: PageId): Panel {
  const panel = IMPOSITION.find((entry) => entry.page === page);
  if (!panel) {
    throw new Error(`No panel for page: ${page}`);
  }
  return panel;
}

function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** The physical rectangle covered by an interior spread on the sheet. */
export function spreadRectMm(paper: PaperSize, spread: SpreadId): Rect {
  const [first, second] = SPREAD_PAGES[spread];
  const a = panelForPage(first);
  const b = panelForPage(second);
  return unionRect(
    panelRectMm(paper, a.col, a.row),
    panelRectMm(paper, b.col, b.row),
  );
}

/** The continuous back-cover/front-cover surface on the imposed sheet. */
export function coverWrapRectMm(paper: PaperSize): Rect {
  const back = panelForPage('back-cover');
  const front = panelForPage('front-cover');
  return unionRect(
    panelRectMm(paper, back.col, back.row),
    panelRectMm(paper, front.col, front.row),
  );
}

/** Physical sheet rectangle corresponding to an element scope. */
export function scopeRectMm(paper: PaperSize, scope: Scope): Rect {
  if (scope.type === 'page') {
    const panel = panelForPage(scope.page);
    return panelRectMm(paper, panel.col, panel.row);
  }
  if (scope.type === 'spread') return spreadRectMm(paper, scope.spread);
  return coverWrapRectMm(paper);
}

/**
 * Map upright scope-local millimetres to imposed-sheet millimetres.
 * This is the affine equivalent of legacy render.ts `withPanel`.
 */
export function scopeToSheetMatrix(paper: PaperSize, scope: Scope): Matrix {
  const rect = scopeRectMm(paper, scope);
  const rotation =
    scope.type === 'cover-wrap'
      ? 0
      : panelForPage(
          scope.type === 'page' ? scope.page : SPREAD_PAGES[scope.spread][0],
        ).rotation;

  return multiply(
    translation(rect.x + rect.width / 2, rect.y + rect.height / 2),
    multiply(
      rotationDeg(rotation),
      translation(-rect.width / 2, -rect.height / 2),
    ),
  );
}

/** Map one page's upright local coordinates to its imposed panel. */
export function pageUprightToSheetMatrix(
  paper: PaperSize,
  pageId: PageId,
): Matrix {
  return scopeToSheetMatrix(paper, { type: 'page', page: pageId });
}

export type BookPreviewView =
  { kind: 'page'; page: PageId } | { kind: 'spread'; spread: SpreadId };

/** Facing views in logical reading order. */
export const BOOK_PREVIEW_VIEWS = [
  { kind: 'page', page: 'front-cover' },
  { kind: 'spread', spread: 'p1-p2' },
  { kind: 'spread', spread: 'p3-p4' },
  { kind: 'spread', spread: 'p5-p6' },
  { kind: 'page', page: 'back-cover' },
] as const satisfies readonly BookPreviewView[];

export function placementAt(col: number, row: number): Panel | undefined {
  return IMPOSITION.find((entry) => entry.col === col && entry.row === row);
}

export function panelAtPointMm(
  paper: PaperSize,
  xMm: number,
  yMm: number,
): Panel | undefined {
  const sheet = PAPER_MM[paper];
  if (xMm < 0 || yMm < 0 || xMm >= sheet.widthMm || yMm >= sheet.heightMm) {
    return undefined;
  }
  const panel = panelSizeMm(paper);
  const col = Math.min(COLUMNS - 1, Math.floor(xMm / panel.widthMm));
  const row = Math.min(ROWS - 1, Math.floor(yMm / panel.heightMm));
  return placementAt(col, row);
}
