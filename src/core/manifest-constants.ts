/** Logical pages in reading order. */
export const PAGE_IDS = [
  'front-cover',
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'p6',
  'back-cover',
] as const;

export type PageId = (typeof PAGE_IDS)[number];

export const PAPER_SIZES = ['letter', 'a4'] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

/** Interior spreads. Covers stay single pages. */
export const SPREAD_IDS = ['p1-p2', 'p3-p4', 'p5-p6'] as const;
export type SpreadId = (typeof SPREAD_IDS)[number];

export const SPREAD_PAGES: Record<SpreadId, readonly [PageId, PageId]> = {
  'p1-p2': ['p1', 'p2'],
  'p3-p4': ['p3', 'p4'],
  'p5-p6': ['p5', 'p6'],
};

export const MEDIA_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
