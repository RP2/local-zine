import { describe, expect, it } from 'vitest';
import { applyToPoint } from '../src/core/affine';
import {
  addStarterCoverText,
  collectCustomFontIds,
  collectMediaIds,
  collectQrKeys,
  convertElementScope,
  countMediaUsage,
  defaultImageFilters,
  defaultQrElement,
  elementToScopeMatrix,
  hasVisibleContent,
  imageElementSchema,
  isLegacyNormalizedText,
  isMediaUsed,
  moveElementInList,
  scopeOfElementInManifest,
  shapeElementSchema,
  starterCoverTextElements,
  strokeElementSchema,
  textElementSchema,
} from '../src/core/elements';
import type { Scope } from '../src/core/elements';
import { panelSizeMm, scopeToSheetMatrix } from '../src/core/geometry';
import { createDefaultManifestV3 } from '../src/core/schema';
import type {
  FontRef,
  ImageElement,
  PlacedElement,
  QrElement,
  ShapeElement,
  StrokeElement,
  TextElement,
} from '../src/core/elements';
import type { PaperSize, ZineManifestV3 } from '../src/core/schema';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function emptyManifest(paper: PaperSize = 'letter'): ZineManifestV3 {
  const manifest = createDefaultManifestV3(paper);
  manifest.pages['front-cover'].elements = [];
  return manifest;
}

function image(id: string, mediaId: string | null = 'photo'): ImageElement {
  return imageElementSchema.parse({
    kind: 'image',
    id,
    x: 2,
    y: 3,
    width: 20,
    height: 10,
    mediaId,
  });
}

function text(
  id: string,
  value = 'Caption',
  fontId = 'system:sans',
): TextElement {
  return textElementSchema.parse({
    kind: 'text',
    id,
    x: 2,
    y: 3,
    width: 40,
    height: 12,
    text: value,
    fontId,
    sizeMm: 3.2,
    color: '#ffffff',
  });
}

function shape(id: string): ShapeElement {
  return shapeElementSchema.parse({
    kind: 'shape',
    id,
    x: 7,
    y: 9,
    width: 20,
    height: 12,
    rotation: 37,
    shape: 'rect',
    fill: '#ff0000',
  });
}

function stroke(id: string): StrokeElement {
  return strokeElementSchema.parse({
    kind: 'stroke',
    id,
    x: 0,
    y: 0,
    width: 10,
    height: 10,
    points: [{ x: 1, y: 1 }],
  });
}

function qr(id: string, value = 'https://example.com'): QrElement {
  return { ...defaultQrElement(id), value };
}

function fontRef(hash: string): FontRef {
  return {
    label: hash,
    family: 'Custom',
    weight: 400,
    style: 'normal',
    format: 'woff2',
    hash,
  };
}

function expectClose(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1e-9);
}

function sheetCenter(
  paper: PaperSize,
  element: PlacedElement,
  scope: Scope,
): { x: number; y: number } {
  return applyToPoint(scopeToSheetMatrix(paper, scope), {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  });
}

describe('v3 element defaults', () => {
  it('returns fresh neutral image filters', () => {
    const first = defaultImageFilters();
    expect(first).toEqual({
      brightness: 100,
      contrast: 100,
      saturation: 100,
      grayscale: 0,
      sepia: 0,
      invert: 0,
      duotone: {
        enabled: false,
        shadow: '#000000',
        highlight: '#ffffff',
      },
      screen: { mode: 'none', level: 128, dotMm: 2 },
    });
    const second = defaultImageFilters();
    expect(second).not.toBe(first);
    expect(second.duotone).not.toBe(first.duotone);
    expect(second.screen).not.toBe(first.screen);
    first.duotone.enabled = true;
    first.screen.level = 1;
    expect(second.duotone.enabled).toBe(false);
    expect(second.screen.level).toBe(128);
  });

  it('creates a pure 32 mm QR starter with an explicit id', () => {
    expect(defaultQrElement('qr-new')).toEqual({
      kind: 'qr',
      id: 'qr-new',
      x: 0,
      y: 0,
      width: 32,
      height: 32,
      rotation: 0,
      opacity: 1,
      hidden: false,
      locked: false,
      value: 'https://',
      ecc: 'Q',
      darkColor: '#000000',
      lightColor: '#ffffff',
    });
    expect(defaultQrElement('qr-new')).not.toBe(defaultQrElement('qr-new'));
  });

  it('returns independent starter cover objects', () => {
    const panel = panelSizeMm('letter');
    const starters = starterCoverTextElements(panel.widthMm, panel.heightMm);
    starters[0].background.enabled = false;
    starters[1].outline.color = '#000000';
    expect(starters[1].background.enabled).toBe(true);
    expect(starters[0].outline.color).toBe('#1a1a1a');
    expect(
      starterCoverTextElements(panel.widthMm, panel.heightMm)[0].background
        .enabled,
    ).toBe(true);
  });
});

describe('visible element content', () => {
  it('applies kind-specific visibility and empty-content rules', () => {
    const visible: PlacedElement[] = [
      shape('shape'),
      stroke('stroke'),
      text('text', 'hello'),
      image('image', 'photo'),
      qr('qr', ' '),
    ];
    for (const element of visible) {
      expect(hasVisibleContent(element)).toBe(true);
      expect(hasVisibleContent({ ...element, hidden: true })).toBe(false);
    }

    expect(hasVisibleContent(text('empty-text', ''))).toBe(false);
    expect(hasVisibleContent(text('blank-text', ' \n\t '))).toBe(false);
    expect(hasVisibleContent(image('empty-image', null))).toBe(false);
    expect(hasVisibleContent(qr('empty-qr', ''))).toBe(false);
    expect(
      hasVisibleContent({ ...text('locked', 'visible'), locked: true }),
    ).toBe(true);
  });
});

describe('manifest element collectors', () => {
  it('collects sorted media ids and counts every reference including hidden', () => {
    const manifest = emptyManifest();
    manifest.pages.p6.elements = [
      { ...image('page-z', 'zeta'), hidden: true },
      image('page-null', null),
    ];
    manifest.pages.p1.elements = [image('page-a', 'alpha')];
    manifest.spreads['p3-p4'] = [image('spread-a', 'alpha')];
    manifest.coverWrap = [
      { ...image('cover-z', 'zeta'), hidden: true },
      text('not-media'),
    ];

    expect(collectMediaIds(manifest)).toEqual(['alpha', 'zeta']);
    expect(countMediaUsage(manifest)).toEqual({ alpha: 2, zeta: 2 });
    expect(isMediaUsed(manifest, 'alpha')).toBe(true);
    expect(isMediaUsed(manifest, 'zeta')).toBe(true);
    expect(isMediaUsed(manifest, 'missing')).toBe(false);
  });

  it('collects only custom font ids defined by the manifest, sorted and unique', () => {
    const manifest = emptyManifest();
    manifest.fonts[HASH_B] = fontRef(HASH_B);
    manifest.fonts[HASH_A] = fontRef(HASH_A);
    manifest.pages.p1.elements = [
      text('text-b', 'B', HASH_B),
      text('text-system', 'System', 'system:display'),
      text('text-bundled', 'Bundled', 'anton-400'),
    ];
    manifest.pages.p2.elements = [
      text('text-a', 'A', HASH_A),
      text('text-a-again', 'A again', HASH_A),
      text('text-missing', 'Missing', 'c'.repeat(64)),
    ];

    expect(collectCustomFontIds(manifest)).toEqual([HASH_A, HASH_B]);
  });

  it('collects unique QR encoding keys in deterministic container order', () => {
    const manifest = emptyManifest();
    manifest.pages.p2.elements = [qr('later-page', 'page')];
    manifest.pages.p1.elements = [
      qr('first-page', 'page'),
      { ...qr('hidden-qr', 'hidden'), hidden: true },
      qr('empty-qr', ''),
      { ...qr('other-ecc', 'page'), ecc: 'H' },
    ];
    manifest.spreads['p1-p2'] = [{ ...qr('spread-qr', 'spread'), ecc: 'M' }];
    manifest.spreads['p3-p4'] = [qr('duplicate-page', 'page')];
    manifest.coverWrap = [qr('cover-duplicate', 'page')];

    expect(collectQrKeys(manifest)).toEqual([
      { value: 'page', ecc: 'Q' },
      { value: 'page', ecc: 'H' },
      { value: 'spread', ecc: 'M' },
    ]);
  });

  it('locates an element scope across pages, spreads, and cover wrap', () => {
    const manifest = emptyManifest();
    manifest.pages.p4.elements = [qr('page-element')];
    manifest.spreads['p5-p6'] = [qr('spread-element')];
    manifest.coverWrap = [qr('cover-element')];

    expect(scopeOfElementInManifest(manifest, 'page-element')).toEqual({
      type: 'page',
      page: 'p4',
    });
    expect(scopeOfElementInManifest(manifest, 'spread-element')).toEqual({
      type: 'spread',
      spread: 'p5-p6',
    });
    expect(scopeOfElementInManifest(manifest, 'cover-element')).toEqual({
      type: 'cover-wrap',
    });
    expect(scopeOfElementInManifest(manifest, 'missing')).toBeUndefined();
  });
});

describe('element scope transforms', () => {
  it('rotates element-local geometry about its center', () => {
    const element = shapeElementSchema.parse({
      kind: 'shape',
      id: 'shape',
      x: 10,
      y: 20,
      width: 30,
      height: 40,
      rotation: 90,
      shape: 'rect',
    });
    const matrix = elementToScopeMatrix(element);

    expect(applyToPoint(matrix, { x: 15, y: 20 })).toEqual({ x: 25, y: 40 });
    const topLeft = applyToPoint(matrix, { x: 0, y: 0 });
    expectClose(topLeft.x, 45);
    expectClose(topLeft.y, 25);

    const unrotated = elementToScopeMatrix({ ...element, rotation: 0 });
    expect(applyToPoint(unrotated, { x: 0, y: 0 })).toEqual({ x: 10, y: 20 });
  });

  it.each(['letter', 'a4'] as const)(
    'preserves sheet center and size across scope round trips on %s',
    (paper) => {
      const cases: Array<[Scope, Scope]> = [
        [
          { type: 'page', page: 'p1' },
          { type: 'spread', spread: 'p1-p2' },
        ],
        [
          { type: 'page', page: 'p3' },
          { type: 'spread', spread: 'p3-p4' },
        ],
        [
          { type: 'page', page: 'p3' },
          { type: 'spread', spread: 'p1-p2' },
        ],
        [{ type: 'page', page: 'front-cover' }, { type: 'cover-wrap' }],
        [{ type: 'page', page: 'back-cover' }, { type: 'cover-wrap' }],
      ];

      for (const [from, to] of cases) {
        const original = shape('convert');
        const converted = convertElementScope(original, from, to, paper);
        const beforeCenter = sheetCenter(paper, original, from);
        const afterCenter = sheetCenter(paper, converted, to);
        expectClose(afterCenter.x, beforeCenter.x);
        expectClose(afterCenter.y, beforeCenter.y);
        expect(converted.width).toBe(original.width);
        expect(converted.height).toBe(original.height);

        const restored = convertElementScope(converted, to, from, paper);
        expectClose(restored.x, original.x);
        expectClose(restored.y, original.y);
        expectClose(restored.rotation, original.rotation);
        expect(restored.width).toBe(original.width);
        expect(restored.height).toBe(original.height);
      }
    },
  );

  it('applies panel orientation deltas and preserves same-page rotation', () => {
    const original = shape('rotate');
    const p3: Scope = { type: 'page', page: 'p3' };
    const uprightSpread: Scope = { type: 'spread', spread: 'p1-p2' };
    expect(
      convertElementScope(original, p3, uprightSpread, 'letter').rotation,
    ).toBe(217);
    expect(convertElementScope(original, p3, p3, 'letter')).toEqual(original);
  });

  it('rejects pen strokes moved to a non-page scope', () => {
    const pen = stroke('pen');
    const from: Scope = { type: 'page', page: 'p1' };
    expect(() =>
      convertElementScope(
        pen,
        from,
        { type: 'spread', spread: 'p1-p2' },
        'letter',
      ),
    ).toThrow(Error);
    expect(() =>
      convertElementScope(pen, from, { type: 'cover-wrap' }, 'letter'),
    ).toThrow(Error);
    expect(
      convertElementScope(pen, from, { type: 'page', page: 'p2' }, 'letter'),
    ).toMatchObject({
      kind: 'stroke',
      id: 'pen',
    });
  });
});

describe('element list and cover starter operations', () => {
  const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const ids = (elements: Array<{ id: string }>) =>
    elements.map((element) => element.id);

  it('moves z-order in all four directions without mutating the input', () => {
    expect(ids(moveElementInList(items, 'b', 'front'))).toEqual([
      'a',
      'c',
      'd',
      'b',
    ]);
    expect(ids(moveElementInList(items, 'b', 'forward'))).toEqual([
      'a',
      'c',
      'b',
      'd',
    ]);
    expect(ids(moveElementInList(items, 'c', 'backward'))).toEqual([
      'a',
      'c',
      'b',
      'd',
    ]);
    expect(ids(moveElementInList(items, 'c', 'back'))).toEqual([
      'c',
      'a',
      'b',
      'd',
    ]);
    expect(ids(items)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns a new unchanged array at bounds or for a missing id', () => {
    for (const moved of [
      moveElementInList(items, 'd', 'front'),
      moveElementInList(items, 'd', 'forward'),
      moveElementInList(items, 'a', 'backward'),
      moveElementInList(items, 'a', 'back'),
      moveElementInList(items, 'missing', 'front'),
    ]) {
      expect(ids(moved)).toEqual(['a', 'b', 'c', 'd']);
      expect(moved).not.toBe(items);
    }
  });

  it('adds only missing starter cover ids and is idempotent', () => {
    const manifest = createDefaultManifestV3();
    const title = manifest.pages['front-cover'].elements[0];
    if (title.kind !== 'text') throw new Error('Expected title text');
    title.text = 'Keep me';
    manifest.pages['front-cover'].elements.splice(1, 1);

    expect(addStarterCoverText(manifest)).toBe(manifest);
    expect(
      manifest.pages['front-cover'].elements.map((element) => element.id),
    ).toEqual(['cover-title', 'cover-author', 'cover-subtitle']);
    expect(title.text).toBe('Keep me');
    const snapshot = manifest.pages['front-cover'].elements;
    expect(addStarterCoverText(manifest)).toBe(manifest);
    expect(manifest.pages['front-cover'].elements).toEqual(snapshot);

    manifest.pages['front-cover'].elements = [];
    addStarterCoverText(manifest);
    expect(
      manifest.pages['front-cover'].elements.map((element) => element.id),
    ).toEqual(['cover-title', 'cover-subtitle', 'cover-author']);
  });
});

describe('legacy text normalization predicate', () => {
  it('accepts trimmed single-space text and rejects legacy-collapsed whitespace', () => {
    for (const value of [
      '',
      'Hello',
      'Hello world',
      'Two  spaces'.replace('  ', ' '),
      'Hello\u00a0world',
    ]) {
      expect(isLegacyNormalizedText(value)).toBe(true);
    }
    for (const value of [
      ' leading',
      'trailing ',
      'two  spaces',
      'three   spaces',
      'line\nbreak',
      'carriage\rreturn',
      'tab\tseparated',
    ]) {
      expect(isLegacyNormalizedText(value)).toBe(false);
    }
  });
});
