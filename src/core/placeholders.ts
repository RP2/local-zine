import { SPREAD_PAGES, spreadForPage } from './schema';
import type { PageId, ZineManifest } from './schema';

export interface PagePlaceholder {
  title: string;
  label?: string;
}

function hasText(value: string): boolean {
  return value.trim().length > 0;
}

/** Return the preview label for an empty page, or null when content exists. */
export function placeholderForPage(
  manifest: ZineManifest,
  page: PageId,
): PagePlaceholder | null {
  const spreadId = spreadForPage(page);
  const spread = spreadId ? manifest.spreads[spreadId] : null;

  if (spreadId && spread) {
    const siblings = SPREAD_PAGES[spreadId];
    const hasSpreadContent =
      Boolean(spread.mediaId) ||
      siblings.some(
        (id) =>
          Boolean(manifest.pages[id].mediaId) ||
          hasText(manifest.pages[id].caption),
      );
    if (hasSpreadContent) return null;
  }

  const state = manifest.pages[page];
  if (state.mediaId || hasText(state.caption)) return null;

  if (page === 'front-cover') {
    if (
      hasText(manifest.cover.title) ||
      hasText(manifest.cover.subtitle) ||
      hasText(manifest.cover.author)
    ) {
      return null;
    }
    return { title: 'FRONT COVER' };
  }

  if (page === 'back-cover') return { title: 'BACK COVER' };

  const number = page.slice(1);
  return { title: number, label: `PAGE ${number}` };
}
