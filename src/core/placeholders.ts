import { applyPoints, multiply } from './affine';
import { elementToScopeMatrix, hasVisibleContent } from './elements';
import type { PlacedElement, Scope } from './elements';
import { panelForPage, panelRectMm, scopeToSheetMatrix } from './geometry';
import type { Rect } from './geometry';
import { SPREAD_PAGES, spreadForPage } from './schema';
import type { PageId, ZineManifest, ZineManifestV3 } from './schema';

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

function elementOverlapsRect(
  element: PlacedElement,
  scope: Scope,
  manifest: ZineManifestV3,
  rect: Rect,
): boolean {
  const matrix = multiply(
    scopeToSheetMatrix(manifest.paper, scope),
    elementToScopeMatrix(element),
  );
  const corners = applyPoints(matrix, [
    { x: 0, y: 0 },
    { x: element.width, y: 0 },
    { x: element.width, y: element.height },
    { x: 0, y: element.height },
  ]);
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);

  return (
    right >= rect.x &&
    left <= rect.x + rect.width &&
    bottom >= rect.y &&
    top <= rect.y + rect.height
  );
}

/** Return an empty-page label unless visible v3 content overlaps the page. */
export function placeholderForV3(
  manifest: ZineManifestV3,
  page: PageId,
): PagePlaceholder | null {
  if (manifest.pages[page].elements.some(hasVisibleContent)) return null;

  const panel = panelForPage(page);
  const panelRect = panelRectMm(manifest.paper, panel.col, panel.row);
  const spread = spreadForPage(page);
  if (
    spread &&
    manifest.spreads[spread].some(
      (element) =>
        hasVisibleContent(element) &&
        elementOverlapsRect(
          element,
          { type: 'spread', spread },
          manifest,
          panelRect,
        ),
    )
  ) {
    return null;
  }

  if (
    (page === 'front-cover' || page === 'back-cover') &&
    manifest.coverWrap.some(
      (element) =>
        hasVisibleContent(element) &&
        elementOverlapsRect(
          element,
          { type: 'cover-wrap' },
          manifest,
          panelRect,
        ),
    )
  ) {
    return null;
  }

  if (page === 'front-cover') return { title: 'FRONT COVER' };
  if (page === 'back-cover') return { title: 'BACK COVER' };
  const number = page.slice(1);
  return { title: number, label: `PAGE ${number}` };
}
