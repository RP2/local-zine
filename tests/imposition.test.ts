import { describe, expect, it } from 'vitest';
import {
  COLUMNS,
  IMPOSITION,
  READING_ORDER,
  ROWS,
  panelForPage,
  placementAt,
} from '../src/core/geometry';
import type { PageId } from '../src/core/schema';

describe('imposition', () => {
  it('places every page exactly once', () => {
    expect(IMPOSITION).toHaveLength(8);
    const pages = IMPOSITION.map((panel) => panel.page).sort();
    expect(pages).toEqual([...READING_ORDER].sort());
    expect(new Set(pages).size).toBe(8);
  });

  it('uses every physical slot exactly once', () => {
    const slots = IMPOSITION.map((panel) => `${panel.col},${panel.row}`).sort();
    const expected = Array.from({ length: ROWS * COLUMNS }, (_, index) => {
      return `${index % COLUMNS},${Math.floor(index / COLUMNS)}`;
    }).sort();
    expect(slots).toEqual(expected);
  });

  it('matches the documented page, column, row, and rotation mapping', () => {
    const expected: Record<PageId, [number, number, 0 | 180]> = {
      p6: [0, 0, 180],
      p5: [1, 0, 180],
      p4: [2, 0, 180],
      p3: [3, 0, 180],
      'back-cover': [0, 1, 0],
      'front-cover': [1, 1, 0],
      p1: [2, 1, 0],
      p2: [3, 1, 0],
    };

    for (const page of READING_ORDER) {
      const panel = panelForPage(page);
      expect([panel.col, panel.row, panel.rotation]).toEqual(expected[page]);
    }
  });

  it('rotates the top row and leaves the bottom row upright', () => {
    for (const panel of IMPOSITION) {
      expect(panel.rotation).toBe(panel.row === 0 ? 180 : 0);
    }
  });

  it('reads front cover, pages 1 through 6, back cover', () => {
    expect(READING_ORDER).toEqual([
      'front-cover',
      'p1',
      'p2',
      'p3',
      'p4',
      'p5',
      'p6',
      'back-cover',
    ]);
  });

  it('looks up a placement by physical slot', () => {
    expect(placementAt(0, 0)?.page).toBe('p6');
    expect(placementAt(1, 1)?.page).toBe('front-cover');
    expect(placementAt(COLUMNS, 0)).toBeUndefined();
  });
});
