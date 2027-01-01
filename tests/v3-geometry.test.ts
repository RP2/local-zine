import { describe, expect, it } from 'vitest';
import { applyToPoint, invert } from '../src/core/affine';
import {
  BOOK_PREVIEW_VIEWS,
  coverWrapRectMm,
  pageUprightToSheetMatrix,
  panelForPage,
  panelRectMm,
  panelSizeMm,
  scopeRectMm,
  scopeToSheetMatrix,
  spreadRectMm,
} from '../src/core/geometry';
import type { Rect } from '../src/core/geometry';
import { PAGE_IDS, SPREAD_IDS, SPREAD_PAGES } from '../src/core/schema';
import type { PaperSize } from '../src/core/schema';
import type { Scope } from '../src/core/elements';

const PAPERS = ['letter', 'a4'] as const;

function expectPointClose(
  actual: { x: number; y: number },
  expected: { x: number; y: number },
): void {
  expect(Math.abs(actual.x - expected.x)).toBeLessThanOrEqual(1e-9);
  expect(Math.abs(actual.y - expected.y)).toBeLessThanOrEqual(1e-9);
}

function legacyScopeRect(paper: PaperSize, scope: Scope): Rect {
  if (scope.type === 'page') {
    const panel = panelForPage(scope.page);
    return panelRectMm(paper, panel.col, panel.row);
  }
  if (scope.type === 'spread') return spreadRectMm(paper, scope.spread);
  const back = panelForPage('back-cover');
  const front = panelForPage('front-cover');
  const a = panelRectMm(paper, back.col, back.row);
  const b = panelRectMm(paper, front.col, front.row);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.max(a.x + a.width, b.x + b.width) - Math.min(a.x, b.x),
    height: Math.max(a.y + a.height, b.y + b.height) - Math.min(a.y, b.y),
  };
}

function legacyScopeRotation(scope: Scope): 0 | 180 {
  if (scope.type === 'cover-wrap') return 0;
  const page =
    scope.type === 'page' ? scope.page : SPREAD_PAGES[scope.spread][0];
  return panelForPage(page).rotation;
}

function allScopes(): Scope[] {
  return [
    ...PAGE_IDS.map((page): Scope => ({ type: 'page', page })),
    ...SPREAD_IDS.map((spread): Scope => ({ type: 'spread', spread })),
    { type: 'cover-wrap' },
  ];
}

describe('v3 scope rectangles', () => {
  it.each(PAPERS)('unions back and front cover panels on %s', (paper) => {
    const panel = panelSizeMm(paper);
    expect(coverWrapRectMm(paper)).toEqual({
      x: 0,
      y: panel.heightMm,
      width: panel.widthMm * 2,
      height: panel.heightMm,
    });
  });

  it.each(PAPERS)(
    'returns the exact page, spread, and cover-wrap rect on %s',
    (paper) => {
      for (const scope of allScopes()) {
        expect(scopeRectMm(paper, scope)).toEqual(
          legacyScopeRect(paper, scope),
        );
      }
    },
  );
});

describe('v3 scope sheet transforms', () => {
  it.each(PAPERS)(
    'matches legacy withPanel corner math for every scope on %s',
    (paper) => {
      for (const scope of allScopes()) {
        const rect = legacyScopeRect(paper, scope);
        const rotation = legacyScopeRotation(scope);
        const matrix = scopeToSheetMatrix(paper, scope);
        const corners = [
          { x: 0, y: 0 },
          { x: rect.width, y: 0 },
          { x: rect.width, y: rect.height },
          { x: 0, y: rect.height },
          { x: rect.width / 2, y: rect.height / 2 },
        ];

        for (const point of corners) {
          const upright =
            rotation === 180
              ? { x: rect.width - point.x, y: rect.height - point.y }
              : point;
          expectPointClose(applyToPoint(matrix, point), {
            x: rect.x + upright.x,
            y: rect.y + upright.y,
          });
        }
      }
    },
  );

  it.each(PAPERS)(
    'round-trips upright page coordinates through sheet space on %s',
    (paper) => {
      const panel = panelSizeMm(paper);
      for (const page of PAGE_IDS) {
        const matrix = pageUprightToSheetMatrix(paper, page);
        const inverse = invert(matrix);
        const samples = [
          { x: 0, y: 0 },
          { x: panel.widthMm, y: 0 },
          { x: panel.widthMm, y: panel.heightMm },
          { x: 0, y: panel.heightMm },
          { x: 13.25, y: 41.75 },
        ];
        for (const point of samples) {
          expectPointClose(
            applyToPoint(inverse, applyToPoint(matrix, point)),
            point,
          );
        }

        const panelSlot = panelForPage(page);
        const rect = panelRectMm(paper, panelSlot.col, panelSlot.row);
        expectPointClose(applyToPoint(matrix, { x: 0, y: 0 }), {
          x: rect.x + (panelSlot.rotation === 180 ? rect.width : 0),
          y: rect.y + (panelSlot.rotation === 180 ? rect.height : 0),
        });
      }
    },
  );
});

describe('book preview views', () => {
  it('flattens facing views into logical page reading order', () => {
    expect(BOOK_PREVIEW_VIEWS).toEqual([
      { kind: 'page', page: 'front-cover' },
      { kind: 'spread', spread: 'p1-p2' },
      { kind: 'spread', spread: 'p3-p4' },
      { kind: 'spread', spread: 'p5-p6' },
      { kind: 'page', page: 'back-cover' },
    ]);
    expect(
      BOOK_PREVIEW_VIEWS.flatMap((view) =>
        view.kind === 'page' ? [view.page] : SPREAD_PAGES[view.spread],
      ),
    ).toEqual(PAGE_IDS);
  });
});
