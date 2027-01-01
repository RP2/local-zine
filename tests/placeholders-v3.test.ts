import { describe, expect, it } from 'vitest';
import {
  defaultQrElement,
  imageElementSchema,
  shapeElementSchema,
  textElementSchema,
} from '../src/core/elements';
import { panelSizeMm } from '../src/core/geometry';
import { placeholderForV3 } from '../src/core/placeholders';
import { createDefaultManifestV3 } from '../src/core/schema';
import type { ZineManifestV3 } from '../src/core/schema';

function emptyManifest(): ZineManifestV3 {
  const manifest = createDefaultManifestV3();
  manifest.pages['front-cover'].elements = [];
  return manifest;
}

function image(id = 'image') {
  return imageElementSchema.parse({
    kind: 'image',
    id,
    x: 0,
    y: 0,
    width: 20,
    height: 20,
    mediaId: 'photo',
  });
}

function text(id = 'caption') {
  return textElementSchema.parse({
    kind: 'text',
    id,
    x: 5,
    y: 5,
    width: 40,
    height: 10,
    text: 'A caption',
    fontId: 'system:sans',
    sizeMm: 3.2,
    color: '#ffffff',
  });
}

function shape(id: string, x: number, width = 10) {
  return shapeElementSchema.parse({
    kind: 'shape',
    id,
    x,
    y: 5,
    width,
    height: 10,
    shape: 'rect',
    fill: '#ff0000',
  });
}

describe('v3 page placeholders', () => {
  it('keeps FRONT COVER over the three empty default starter texts', () => {
    const manifest = createDefaultManifestV3();
    expect(manifest.pages['front-cover'].elements).toHaveLength(3);
    expect(placeholderForV3(manifest, 'front-cover')).toEqual({
      title: 'FRONT COVER',
    });
  });

  it('hides a placeholder for non-empty text or an assigned image', () => {
    const withText = emptyManifest();
    withText.pages.p1.elements = [text()];
    expect(placeholderForV3(withText, 'p1')).toBeNull();

    const withImage = emptyManifest();
    withImage.pages.p1.elements = [image()];
    expect(placeholderForV3(withImage, 'p1')).toBeNull();
  });

  it('ignores hidden-only images but respects locked visible images', () => {
    const hidden = emptyManifest();
    hidden.pages.p1.elements = [{ ...image(), hidden: true }];
    expect(placeholderForV3(hidden, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });

    const locked = emptyManifest();
    locked.pages.p1.elements = [{ ...image(), locked: true }];
    expect(placeholderForV3(locked, 'p1')).toBeNull();
  });

  it('checks actual spread-element overlap with each page panel', () => {
    const manifest = emptyManifest();
    const panel = panelSizeMm(manifest.paper);
    manifest.spreads['p1-p2'] = [shape('spread-left', 0)];

    expect(placeholderForV3(manifest, 'p1')).toBeNull();
    expect(placeholderForV3(manifest, 'p2')).toEqual({
      title: '2',
      label: 'PAGE 2',
    });

    manifest.spreads['p1-p2'] = [shape('spread-right', panel.widthMm + 1)];
    expect(placeholderForV3(manifest, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });
    expect(placeholderForV3(manifest, 'p2')).toBeNull();
  });

  it('hides an overlapping cover but not back cover or p1 for cover-wrap art', () => {
    const manifest = emptyManifest();
    const panel = panelSizeMm(manifest.paper);
    manifest.coverWrap = [shape('front-wrap', panel.widthMm + 5)];

    expect(placeholderForV3(manifest, 'front-cover')).toBeNull();
    expect(placeholderForV3(manifest, 'back-cover')).toEqual({
      title: 'BACK COVER',
    });
    expect(placeholderForV3(manifest, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });
  });

  it('ignores empty QR values and hides placeholders for non-empty QR values', () => {
    const empty = emptyManifest();
    empty.pages.p1.elements = [{ ...defaultQrElement('empty-qr'), value: '' }];
    expect(placeholderForV3(empty, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });

    const nonEmpty = emptyManifest();
    nonEmpty.pages.p1.elements = [defaultQrElement('nonempty-qr')];
    expect(placeholderForV3(nonEmpty, 'p1')).toBeNull();
  });

  it('uses legacy labels for back cover and interior pages', () => {
    const manifest = emptyManifest();
    expect(placeholderForV3(manifest, 'back-cover')).toEqual({
      title: 'BACK COVER',
    });
    expect(placeholderForV3(manifest, 'p1')).toEqual({
      title: '1',
      label: 'PAGE 1',
    });
    expect(placeholderForV3(manifest, 'p6')).toEqual({
      title: '6',
      label: 'PAGE 6',
    });
  });
});
