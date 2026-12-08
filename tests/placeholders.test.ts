import { describe, expect, it } from 'vitest';
import { placeholderForPage } from '../src/core/placeholders';
import { createDefaultManifest } from '../src/core/schema';
import type { SpreadId, ZineManifest } from '../src/core/schema';

function activateSpread(manifest: ZineManifest, id: SpreadId = 'p1-p2') {
  manifest.spreads[id] = {
    mediaId: null,
    fit: 'cover',
    panX: 0,
    panY: 0,
    zoom: 1,
    rotation: 0,
  };
}

describe('page placeholders', () => {
  it('labels empty covers and interior pages', () => {
    const manifest = createDefaultManifest();

    expect(placeholderForPage(manifest, 'front-cover')).toEqual({
      title: 'FRONT COVER',
    });
    expect(placeholderForPage(manifest, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });
    expect(placeholderForPage(manifest, 'back-cover')).toEqual({
      title: 'BACK COVER',
    });
  });

  it('hides a page placeholder when the page has an image', () => {
    const manifest = createDefaultManifest();
    manifest.pages.p1.mediaId = 'photo';

    expect(placeholderForPage(manifest, 'p1')).toBeNull();
  });

  it('hides a page placeholder when the page has a caption', () => {
    const manifest = createDefaultManifest();
    manifest.pages.p2.caption = 'At the lake';

    expect(placeholderForPage(manifest, 'p2')).toBeNull();
  });

  it.each(['title', 'subtitle', 'author'] as const)(
    'hides the front cover placeholder when %s is set',
    (field) => {
      const manifest = createDefaultManifest();
      manifest.cover[field] = 'Summer';

      expect(placeholderForPage(manifest, 'front-cover')).toBeNull();
    },
  );

  it('hides both spread placeholders when the spread has an image', () => {
    const manifest = createDefaultManifest();
    activateSpread(manifest);
    manifest.spreads['p1-p2']!.mediaId = 'photo';

    expect(placeholderForPage(manifest, 'p1')).toBeNull();
    expect(placeholderForPage(manifest, 'p2')).toBeNull();
  });

  it('hides both spread placeholders when either sibling has a caption', () => {
    const manifest = createDefaultManifest();
    activateSpread(manifest);
    manifest.pages.p2.caption = 'At the lake';

    expect(placeholderForPage(manifest, 'p1')).toBeNull();
    expect(placeholderForPage(manifest, 'p2')).toBeNull();
  });

  it('hides both spread placeholders when either sibling has an image', () => {
    const manifest = createDefaultManifest();
    activateSpread(manifest);
    manifest.pages.p2.mediaId = 'photo';

    expect(placeholderForPage(manifest, 'p1')).toBeNull();
    expect(placeholderForPage(manifest, 'p2')).toBeNull();
  });

  it('keeps placeholders for an entirely empty active spread', () => {
    const manifest = createDefaultManifest();
    activateSpread(manifest);

    expect(placeholderForPage(manifest, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });
    expect(placeholderForPage(manifest, 'p2')).toEqual({
      title: '2',
      label: 'PAGE 2',
    });
  });
});
