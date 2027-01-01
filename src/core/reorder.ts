import { SPREAD_PAGES, spreadForPage } from './schema';
import type { PageId, SpreadId, ZineManifestV3 } from './schema';

type V3PageContainer = ZineManifestV3['pages']['p1'];
type V3Element = ZineManifestV3['pages']['p1']['elements'][number];

export const INTERIOR_PAGES: readonly PageId[] = [
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'p6',
];

/** A spread pair slot is linked when it has at least one non-hidden element. */
export function isSpreadLinked(
  manifest: ZineManifestV3,
  spreadId: SpreadId,
): boolean {
  return manifest.spreads[spreadId].some((element) => !element.hidden);
}

function isInterior(page: PageId): boolean {
  return INTERIOR_PAGES.includes(page);
}

function swapEntries<V>(record: Record<string, V>, a: string, b: string): void {
  const temp = record[a];
  record[a] = record[b];
  record[b] = temp;
}

/**
 * Swap two interior pages. Linked pairs travel together: when either page's
 * canonical pair slot is linked, both whole pair slots swap pages and spread
 * lists so spread lists never orphan their pages. Spread-local coordinates
 * are identical across slots and need no transform. Covers and no-ops leave
 * the manifest unchanged.
 */
export function swapInterior(
  manifest: ZineManifestV3,
  fromPage: PageId,
  toPage: PageId,
): ZineManifestV3 {
  if (!isInterior(fromPage) || !isInterior(toPage)) return manifest;
  if (fromPage === toPage) return manifest;

  const pairA = spreadForPage(fromPage);
  const pairB = spreadForPage(toPage);
  if (!pairA || !pairB) return manifest;

  const pages: Record<string, V3PageContainer> = { ...manifest.pages };
  const spreads: Record<string, V3Element[]> = { ...manifest.spreads };

  if (pairA === pairB) {
    swapEntries(pages, fromPage, toPage);
  } else if (
    isSpreadLinked(manifest, pairA) ||
    isSpreadLinked(manifest, pairB)
  ) {
    const [a0, a1] = SPREAD_PAGES[pairA];
    const [b0, b1] = SPREAD_PAGES[pairB];
    swapEntries(pages, a0, b0);
    swapEntries(pages, a1, b1);
    swapEntries(spreads, pairA, pairB);
  } else {
    swapEntries(pages, fromPage, toPage);
  }

  return { ...manifest, pages, spreads } as ZineManifestV3;
}

/**
 * Swap an interior page with its neighbor at `index + delta` in interior
 * reading order `p1`..`p6`. No-op at the ends.
 */
export function moveInteriorByOffset(
  manifest: ZineManifestV3,
  pageId: PageId,
  delta: number,
): ZineManifestV3 {
  if (!isInterior(pageId)) return manifest;
  const index = INTERIOR_PAGES.indexOf(pageId);
  const neighbor = INTERIOR_PAGES[index + delta];
  if (!neighbor) return manifest;
  return swapInterior(manifest, pageId, neighbor);
}
