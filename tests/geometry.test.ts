import { describe, expect, it } from 'vitest';
import {
  COLUMNS,
  PANEL_COUNT,
  PAPER_MM,
  PRINT_DPI,
  ROWS,
  SAFE_MARGIN_MM,
  mmToPx,
  cutLineMm,
  panelAtPointMm,
  panelPixels,
  panelRectMm,
  panelSizeMm,
  sheetPixels,
  sheetSizeMm,
  spreadRectMm,
} from '../src/core/geometry';

const PAPERS = ['letter', 'a4'] as const;

describe('paper geometry', () => {
  it('ships two landscape papers', () => {
    for (const paper of PAPERS) {
      expect(PAPER_MM[paper].widthMm).toBeGreaterThan(PAPER_MM[paper].heightMm);
    }
  });

  it('uses a 5 mm safe margin and a 4 by 2 panel grid', () => {
    expect(SAFE_MARGIN_MM).toBe(5);
    expect(COLUMNS).toBe(4);
    expect(ROWS).toBe(2);
    expect(PANEL_COUNT).toBe(8);
  });

  it('matches the documented millimetre dimensions', () => {
    expect(PAPER_MM.letter).toEqual({ widthMm: 279.4, heightMm: 215.9 });
    expect(PAPER_MM.a4).toEqual({ widthMm: 297, heightMm: 210 });
    expect(panelSizeMm('letter')).toEqual({ widthMm: 69.85, heightMm: 107.95 });
    expect(panelSizeMm('a4')).toEqual({ widthMm: 74.25, heightMm: 105 });
  });

  for (const paper of PAPERS) {
    it(`tiles the ${paper} sheet with no gaps or overlaps`, () => {
      const sheet = PAPER_MM[paper];
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLUMNS; col++) {
          const panel = panelRectMm(paper, col, row);
          expect(panel.x).toBeCloseTo(col * panel.width, 10);
          expect(panel.y).toBeCloseTo(row * panel.height, 10);
          expect(panel.x + panel.width).toBeLessThanOrEqual(
            sheet.widthMm + 1e-9,
          );
          expect(panel.y + panel.height).toBeLessThanOrEqual(
            sheet.heightMm + 1e-9,
          );
        }
      }
      expect(COLUMNS * panelSizeMm(paper).widthMm).toBeCloseTo(
        sheet.widthMm,
        10,
      );
      expect(ROWS * panelSizeMm(paper).heightMm).toBeCloseTo(
        sheet.heightMm,
        10,
      );
    });
  }

  it('rejects panel coordinates outside the sheet', () => {
    expect(() => panelRectMm('letter', COLUMNS, 0)).toThrow();
    expect(() => panelRectMm('letter', 0, ROWS)).toThrow();
    expect(() => panelRectMm('letter', -1, 0)).toThrow();
  });

  it('covers two adjacent panels for each interior spread', () => {
    const panel = panelSizeMm('letter');

    expect(spreadRectMm('letter', 'p1-p2')).toEqual({
      x: panel.widthMm * 2,
      y: panel.heightMm,
      width: panel.widthMm * 2,
      height: panel.heightMm,
    });
    expect(spreadRectMm('letter', 'p3-p4')).toEqual({
      x: panel.widthMm * 2,
      y: 0,
      width: panel.widthMm * 2,
      height: panel.heightMm,
    });
    expect(spreadRectMm('letter', 'p5-p6')).toEqual({
      x: 0,
      y: 0,
      width: panel.widthMm * 2,
      height: panel.heightMm,
    });
  });

  it('converts millimetres at the print DPI', () => {
    expect(PRINT_DPI).toBe(300);
    expect(mmToPx(25.4)).toBe(300);
    expect(mmToPx(25.4, 600)).toBe(600);
  });

  it('matches the documented sheet and panel pixel sizes at 300 DPI', () => {
    expect(sheetPixels('letter')).toEqual({ width: 3300, height: 2550 });
    expect(sheetPixels('a4')).toEqual({ width: 3508, height: 2480 });
    expect(panelPixels('letter')).toEqual({ width: 825, height: 1275 });
    expect(panelPixels('a4')).toEqual({ width: 877, height: 1240 });
  });

  it('centers the single cut across the two middle columns', () => {
    for (const paper of PAPERS) {
      const sheet = PAPER_MM[paper];
      const cut = cutLineMm(paper);

      expect(cut.length).toBeCloseTo(sheet.widthMm / 2, 10);
      expect(cut.x).toBeCloseTo(sheet.widthMm / 4, 10);
      expect(cut.x + cut.length).toBeCloseTo((sheet.widthMm * 3) / 4, 10);
      expect(cut.y).toBeCloseTo(sheet.heightMm / 2, 10);
    }

    expect(cutLineMm('letter').length).toBeCloseTo(139.7, 10);
    expect(cutLineMm('a4').length).toBeCloseTo(148.5, 10);
  });

  it('maps a point in millimetres to the panel under it', () => {
    const sheet = sheetSizeMm('letter');
    const panel = panelSizeMm('letter');

    expect(panelAtPointMm('letter', 0, 0)?.page).toBe('p6');
    expect(
      panelAtPointMm('letter', sheet.widthMm - 0.001, sheet.heightMm - 0.001)
        ?.page,
    ).toBe('p2');
    expect(
      panelAtPointMm('letter', panel.widthMm * 2.5, panel.heightMm * 1.5)?.page,
    ).toBe('p1');

    expect(panelAtPointMm('letter', -0.001, 0)).toBeUndefined();
    expect(panelAtPointMm('letter', sheet.widthMm, 0)).toBeUndefined();
    expect(panelAtPointMm('letter', 0, sheet.heightMm)).toBeUndefined();
  });
});
