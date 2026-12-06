import { describe, expect, it } from 'vitest';
import {
  PAGE_IDS,
  createDefaultManifest,
  manifestSchema,
  spreadForPage,
} from '../src/core/schema';

describe('manifest', () => {
  it('creates a versioned default manifest with all eight pages', () => {
    const manifest = createDefaultManifest();

    expect(manifest.version).toBe(2);
    expect(manifest.paper).toBe('letter');
    expect(manifest.cover).toEqual({
      title: '',
      subtitle: '',
      author: '',
      background: true,
    });
    expect(Object.keys(manifest.pages).sort()).toEqual([...PAGE_IDS].sort());
    expect(manifest.media).toEqual({});
    expect(manifest.spreads).toEqual({
      'p1-p2': null,
      'p3-p4': null,
      'p5-p6': null,
    });
    for (const page of Object.values(manifest.pages)) {
      expect(page).toEqual({
        mediaId: null,
        fit: 'cover',
        panX: 0,
        panY: 0,
        zoom: 1,
        rotation: 0,
        caption: '',
        captionAlign: 'left',
        captionSize: 'md',
        captionBackground: true,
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
      manifestSchema.parse({ ...createDefaultManifest(), version: 3 }),
    ).toThrow();
  });

  it('migrates a version 1 manifest and preserves page state', () => {
    const migrated = manifestSchema.parse({
      version: 1,
      paper: 'a4',
      cover: { title: 'Summer', subtitle: 'Zine', author: 'Riley' },
      pages: Object.fromEntries(
        PAGE_IDS.map((id) => [
          id,
          {
            mediaId: id === 'p1' ? 'photo-1' : null,
            fit: id === 'p1' ? 'contain' : 'cover',
            panX: id === 'p1' ? 0.3 : 0,
            panY: 0,
            caption: id === 'p1' ? 'At the lake' : '',
          },
        ]),
      ),
      media: { 'photo-1': { width: 600, height: 400 } },
    });

    expect(migrated.version).toBe(2);
    expect(migrated.paper).toBe('a4');
    expect(migrated.cover).toEqual({
      title: 'Summer',
      subtitle: 'Zine',
      author: 'Riley',
      background: true,
    });
    expect(migrated.pages.p1).toMatchObject({
      mediaId: 'photo-1',
      fit: 'contain',
      panX: 0.3,
      zoom: 1,
      rotation: 0,
      caption: 'At the lake',
      captionAlign: 'left',
      captionSize: 'md',
      captionBackground: true,
    });
    expect(migrated.spreads['p3-p4']).toBeNull();
    expect(migrated.media['photo-1']).toEqual({ width: 600, height: 400 });
  });

  it('maps pages to their fixed interior spread', () => {
    expect(spreadForPage('p1')).toBe('p1-p2');
    expect(spreadForPage('p2')).toBe('p1-p2');
    expect(spreadForPage('p3')).toBe('p3-p4');
    expect(spreadForPage('p4')).toBe('p3-p4');
    expect(spreadForPage('p5')).toBe('p5-p6');
    expect(spreadForPage('p6')).toBe('p5-p6');
    expect(spreadForPage('front-cover')).toBeUndefined();
    expect(spreadForPage('back-cover')).toBeUndefined();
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
