import { describe, expect, it } from 'vitest';
import {
  PAGE_IDS,
  createDefaultManifest,
  manifestSchema,
} from '../src/core/schema';

describe('manifest', () => {
  it('creates a versioned default manifest with all eight pages', () => {
    const manifest = createDefaultManifest();

    expect(manifest.version).toBe(1);
    expect(manifest.paper).toBe('letter');
    expect(manifest.cover).toEqual({ title: '', subtitle: '', author: '' });
    expect(Object.keys(manifest.pages).sort()).toEqual([...PAGE_IDS].sort());
    expect(manifest.media).toEqual({});
    for (const page of Object.values(manifest.pages)) {
      expect(page).toEqual({
        mediaId: null,
        fit: 'cover',
        panX: 0,
        panY: 0,
        caption: '',
      });
    }
  });

  it('accepts a fully specified manifest', () => {
    const manifest = createDefaultManifest('a4');
    manifest.cover.title = 'Summer';
    manifest.pages.p1.mediaId = 'photo-1';
    manifest.pages.p1.caption = 'At the lake';
    manifest.pages.p1.fit = 'contain';
    manifest.media['photo-1'] = { width: 4032, height: 3024 };

    expect(manifestSchema.parse(manifest)).toEqual(manifest);
  });

  it('rejects an unknown paper and an unknown version', () => {
    expect(() =>
      manifestSchema.parse({ ...createDefaultManifest(), paper: 'a3' }),
    ).toThrow();
    expect(() =>
      manifestSchema.parse({ ...createDefaultManifest(), version: 2 }),
    ).toThrow();
  });

  it('requires every page', () => {
    const manifest = createDefaultManifest() as Record<string, unknown>;
    const pages = { ...(manifest.pages as Record<string, unknown>) };
    delete pages.p1;
    expect(() => manifestSchema.parse({ ...manifest, pages })).toThrow();
  });

  it('rejects unsafe media ids', () => {
    expect(() =>
      manifestSchema.parse({
        ...createDefaultManifest(),
        media: { '../evil': { width: 1, height: 1 } },
      }),
    ).toThrow();

    expect(() =>
      manifestSchema.parse({
        ...createDefaultManifest(),
        pages: {
          ...createDefaultManifest().pages,
          p1: {
            ...createDefaultManifest().pages.p1,
            mediaId: '../evil',
          },
        },
      }),
    ).toThrow();
  });

  it('drops unknown fields instead of carrying them into the manifest', () => {
    const parsed = manifestSchema.parse({
      ...createDefaultManifest(),
      extra: 'ignored',
      pages: {
        ...createDefaultManifest().pages,
        p1: { ...createDefaultManifest().pages.p1, extra: 'ignored' },
      },
    });
    expect('extra' in parsed).toBe(false);
    expect('extra' in parsed.pages.p1).toBe(false);
  });
});
