import { describe, expect, it } from 'vitest';
import {
  defaultQrElement,
  imageElementSchema,
  imageFiltersSchema,
  pageContainerSchema,
  qrElementSchema,
  starterCoverTextElements,
  strokeElementSchema,
  textElementSchema,
} from '../src/core/elements';
import { panelSizeMm } from '../src/core/geometry';
import {
  PAGE_IDS,
  createDefaultManifest,
  createDefaultManifestV3,
  legacyManifestV1V2Schema,
  manifestV3Schema,
  parseManifest,
} from '../src/core/schema';
import type { PaperSize } from '../src/core/schema';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function rawManifestV3(paper: PaperSize = 'letter') {
  return {
    version: 3,
    paper,
    meta: {},
    pages: Object.fromEntries(PAGE_IDS.map((id) => [id, {}])),
    spreads: {},
  };
}

function imageInput(id = 'image-1') {
  return {
    kind: 'image',
    id,
    x: 0,
    y: 0,
    width: 20,
    height: 10,
  };
}

function textInput(id = 'text-1') {
  return {
    kind: 'text',
    id,
    x: 0,
    y: 0,
    width: 40,
    height: 10,
    text: 'Caption',
    fontId: 'system:sans',
    sizeMm: 3.2,
    color: '#FFFFFF',
  };
}

function expectIssuePath(input: unknown, path: Array<string | number>): void {
  const result = manifestV3Schema.safeParse(input);
  expect(result.success).toBe(false);
  if (result.success) return;
  expect(
    result.error.issues.some(
      (issue) => issue.path.join('.') === path.join('.'),
    ),
  ).toBe(true);
}

describe('manifest v3 schema', () => {
  it('applies page, element, filter, and text defaults', () => {
    const raw = rawManifestV3();
    raw.pages['front-cover'] = {
      elements: [
        {
          kind: 'qr',
          id: 'qr-1',
          x: 1,
          y: 2,
          width: 32,
          height: 32,
          darkColor: '#AABBCC',
          lightColor: '#DDEEFF',
        },
      ],
      background: { color: '#ABCDEF' },
    };

    const parsed = manifestV3Schema.parse(raw);

    expect(parsed.meta).toEqual({ title: '', author: '' });
    expect(parsed.media).toEqual({});
    expect(parsed.fonts).toEqual({});
    expect(parsed.coverWrap).toEqual([]);
    expect(parsed.spreads).toEqual({
      'p1-p2': [],
      'p3-p4': [],
      'p5-p6': [],
    });
    expect(parsed.pages.p1).toEqual({
      background: { color: '#ffffff', grain: 'off', seed: 1 },
      elements: [],
    });
    expect(parsed.pages['front-cover'].background).toEqual({
      color: '#abcdef',
      grain: 'off',
      seed: 1,
    });
    expect(parsed.pages['front-cover'].elements[0]).toEqual({
      kind: 'qr',
      id: 'qr-1',
      x: 1,
      y: 2,
      width: 32,
      height: 32,
      rotation: 0,
      opacity: 1,
      hidden: false,
      locked: false,
      value: '',
      ecc: 'Q',
      darkColor: '#aabbcc',
      lightColor: '#ddeeff',
    });

    expect(imageElementSchema.parse(imageInput())).toMatchObject({
      mediaId: null,
      fill: 1,
      zoom: 1,
      panX: 0,
      panY: 0,
      quarterTurn: 0,
      borderColor: '#000000',
      borderWidthMm: 0,
      opacity: 1,
      hidden: false,
      locked: false,
      filters: {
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
      },
    });
    expect(textElementSchema.parse(textInput())).toMatchObject({
      textTransform: 'none',
      lineHeight: 1.2,
      letterSpacingMm: 0,
      align: 'left',
      verticalAlign: 'top',
      paddingMm: 0,
      autoFit: false,
      background: {
        enabled: false,
        color: '#111111',
        opacity: 0.84,
      },
      outline: {
        enabled: false,
        color: '#1a1a1a',
        widthMm: 0.18,
      },
    });
  });

  it('enforces numeric bounds at both edges', () => {
    const cases = [
      {
        schema: qrElementSchema,
        input: { ...defaultQrElement('qr') },
        key: 'opacity',
        low: 0,
        high: 1,
      },
      {
        schema: imageElementSchema,
        input: imageInput(),
        key: 'fill',
        low: 0,
        high: 1,
      },
      {
        schema: imageElementSchema,
        input: imageInput(),
        key: 'zoom',
        low: 1,
        high: 3,
      },
      {
        schema: imageElementSchema,
        input: imageInput(),
        key: 'panX',
        low: -1,
        high: 1,
      },
      {
        schema: imageElementSchema,
        input: imageInput(),
        key: 'panY',
        low: -1,
        high: 1,
      },
      {
        schema: textElementSchema,
        input: textInput(),
        key: 'sizeMm',
        low: 0.5,
        high: 100,
      },
      {
        schema: textElementSchema,
        input: textInput(),
        key: 'lineHeight',
        low: 0.7,
        high: 3,
      },
      {
        schema: textElementSchema,
        input: textInput(),
        key: 'letterSpacingMm',
        low: -0.5,
        high: 10,
      },
      {
        schema: textElementSchema,
        input: textInput(),
        key: 'paddingMm',
        low: 0,
        high: 20,
      },
    ] as const;

    for (const { schema, input, key, low, high } of cases) {
      expect(schema.safeParse({ ...input, [key]: low }).success).toBe(true);
      expect(schema.safeParse({ ...input, [key]: high }).success).toBe(true);
      expect(schema.safeParse({ ...input, [key]: low - 0.001 }).success).toBe(
        false,
      );
      expect(schema.safeParse({ ...input, [key]: high + 0.001 }).success).toBe(
        false,
      );
    }

    const stroke = {
      kind: 'stroke',
      id: 'stroke-1',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      points: [],
    };
    for (const widthMm of [0.1, 30]) {
      expect(
        strokeElementSchema.safeParse({ ...stroke, widthMm }).success,
      ).toBe(true);
    }
    for (const widthMm of [0.099, 30.001]) {
      expect(
        strokeElementSchema.safeParse({ ...stroke, widthMm }).success,
      ).toBe(false);
    }

    for (const [key, low, high] of [
      ['level', 0, 255],
      ['dotMm', 0.6, 20],
    ] as const) {
      const base = { screen: { [key]: low } };
      expect(imageFiltersSchema.safeParse(base).success).toBe(true);
      expect(
        imageFiltersSchema.safeParse({ screen: { [key]: high } }).success,
      ).toBe(true);
      expect(
        imageFiltersSchema.safeParse({ screen: { [key]: low - 0.001 } })
          .success,
      ).toBe(false);
      expect(
        imageFiltersSchema.safeParse({ screen: { [key]: high + 0.001 } })
          .success,
      ).toBe(false);
    }

    expect(
      qrElementSchema.safeParse({ ...defaultQrElement('qr'), rotation: 0 })
        .success,
    ).toBe(true);
    expect(
      qrElementSchema.safeParse({
        ...defaultQrElement('qr'),
        rotation: 359.999,
      }).success,
    ).toBe(true);
    expect(
      qrElementSchema.safeParse({ ...defaultQrElement('qr'), rotation: -0.001 })
        .success,
    ).toBe(false);
    expect(
      qrElementSchema.safeParse({ ...defaultQrElement('qr'), rotation: 360 })
        .success,
    ).toBe(false);
  });

  it('limits QR values, stroke points, and container element counts', () => {
    expect(
      qrElementSchema.safeParse({
        ...defaultQrElement('qr'),
        value: 'x'.repeat(300),
      }).success,
    ).toBe(true);
    expect(
      qrElementSchema.safeParse({
        ...defaultQrElement('qr'),
        value: 'x'.repeat(301),
      }).success,
    ).toBe(false);

    const stroke = {
      kind: 'stroke',
      id: 'stroke-1',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      points: Array.from({ length: 2000 }, () => ({ x: 1, y: 2 })),
    };
    expect(strokeElementSchema.safeParse(stroke).success).toBe(true);
    expect(
      strokeElementSchema.safeParse({
        ...stroke,
        points: [...stroke.points, { x: 3, y: 4 }],
      }).success,
    ).toBe(false);

    const pageElements = Array.from({ length: 100 }, (_, index) =>
      defaultQrElement(`qr-${index}`),
    );
    expect(
      pageContainerSchema.safeParse({ elements: pageElements }).success,
    ).toBe(true);
    expect(
      pageContainerSchema.safeParse({
        elements: [...pageElements, defaultQrElement('qr-100')],
      }).success,
    ).toBe(false);

    const spreadElements = Array.from({ length: 150 }, (_, index) =>
      defaultQrElement(`qr-${index}`),
    );
    const withSpread = createDefaultManifestV3();
    withSpread.pages['front-cover'].elements = [];
    withSpread.spreads['p1-p2'] = spreadElements;
    expect(manifestV3Schema.safeParse(withSpread).success).toBe(true);
    withSpread.spreads['p1-p2'] = [
      ...spreadElements,
      defaultQrElement('qr-150'),
    ];
    expect(manifestV3Schema.safeParse(withSpread).success).toBe(false);

    const withCoverWrap = createDefaultManifestV3();
    withCoverWrap.pages['front-cover'].elements = [];
    withCoverWrap.coverWrap = spreadElements;
    expect(manifestV3Schema.safeParse(withCoverWrap).success).toBe(true);
    withCoverWrap.coverWrap = [...spreadElements, defaultQrElement('qr-150')];
    expect(manifestV3Schema.safeParse(withCoverWrap).success).toBe(false);
  });

  it('rejects duplicate element ids across every container', () => {
    const manifest = createDefaultManifestV3();
    manifest.pages.p1.elements = [defaultQrElement('duplicate')];
    manifest.spreads['p3-p4'] = [defaultQrElement('duplicate')];

    expectIssuePath(manifest, ['spreads', 'p3-p4', 0, 'id']);
  });

  it('rejects strokes in spread and cover-wrap scope with precise paths', () => {
    const stroke = strokeElementSchema.parse({
      kind: 'stroke',
      id: 'stroke-1',
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      points: [{ x: 1, y: 1 }],
    });
    const inPage = createDefaultManifestV3();
    inPage.pages.p1.elements = [stroke];
    expect(manifestV3Schema.safeParse(inPage).success).toBe(true);

    const inSpread = createDefaultManifestV3();
    inSpread.spreads['p1-p2'] = [stroke];
    expectIssuePath(inSpread, ['spreads', 'p1-p2', 0, 'kind']);

    const inCoverWrap = createDefaultManifestV3();
    inCoverWrap.coverWrap = [stroke];
    expectIssuePath(inCoverWrap, ['coverWrap', 0, 'kind']);
  });

  it('enforces square QR frames within the specified epsilon', () => {
    const valid = createDefaultManifestV3();
    valid.pages.p1.elements = [
      { ...defaultQrElement('qr'), width: 32, height: 32 + 0.0000005 },
    ];
    expect(manifestV3Schema.safeParse(valid).success).toBe(true);

    valid.pages.p1.elements = [
      { ...defaultQrElement('qr'), width: 32, height: 32.001 },
    ];
    expectIssuePath(valid, ['pages', 'p1', 'elements', 0, 'height']);
  });

  it('checks image media references and v3 media mime types', () => {
    const manifest = createDefaultManifestV3();
    manifest.pages.p1.elements = [
      imageElementSchema.parse({ ...imageInput(), mediaId: 'photo-1' }),
    ];
    expectIssuePath(manifest, ['pages', 'p1', 'elements', 0, 'mediaId']);

    manifest.pages.p1.elements = [
      imageElementSchema.parse({ ...imageInput(), mediaId: null }),
    ];
    expect(manifestV3Schema.safeParse(manifest).success).toBe(true);

    manifest.pages.p1.elements = [
      imageElementSchema.parse({ ...imageInput(), mediaId: 'photo-1' }),
    ];
    manifest.media['photo-1'] = {
      width: 100,
      height: 80,
      mime: 'image/png',
    };
    expect(manifestV3Schema.safeParse(manifest).success).toBe(true);
    expect(
      manifestV3Schema.safeParse({
        ...manifest,
        media: { 'photo-1': { width: 100, height: 80 } },
      }).success,
    ).toBe(false);
    expect(
      manifestV3Schema.safeParse({
        ...manifest,
        media: {
          'photo-1': { width: 100, height: 80, mime: 'image/webp' },
        },
      }).success,
    ).toBe(false);
  });

  it('validates custom font records and allows missing custom references', () => {
    const manifest = createDefaultManifestV3();
    manifest.fonts[HASH_A] = {
      label: 'Custom',
      family: 'Custom Family',
      weight: 400,
      style: 'normal',
      format: 'woff2',
      hash: HASH_A,
    };
    expect(manifestV3Schema.safeParse(manifest).success).toBe(true);

    const mismatched = {
      ...manifest,
      fonts: {
        [HASH_A]: { ...manifest.fonts[HASH_A], hash: HASH_B },
      },
    };
    expectIssuePath(mismatched, ['fonts', HASH_A, 'hash']);

    expect(
      manifestV3Schema.safeParse({
        ...manifest,
        fonts: {
          [HASH_A.toUpperCase()]: manifest.fonts[HASH_A],
        },
      }).success,
    ).toBe(false);

    manifest.pages.p1.elements = [
      textElementSchema.parse({ ...textInput(), fontId: HASH_B }),
    ];
    expect(manifestV3Schema.safeParse(manifest).success).toBe(true);
    manifest.pages.p1.elements = [
      textElementSchema.parse({ ...textInput(), fontId: 'system:sans' }),
    ];
    (manifest.pages.p1.elements[0] as { fontId: string }).fontId = '';
    expectIssuePath(manifest, ['pages', 'p1', 'elements', 0, 'fontId']);
  });
});

describe('default manifest v3', () => {
  it.each(['letter', 'a4'] as const)(
    'creates safe classic cover starters on %s',
    (paper) => {
      const manifest = createDefaultManifestV3(paper);
      const panel = panelSizeMm(paper);

      expect(manifest.version).toBe(3);
      expect(manifest.paper).toBe(paper);
      expect(manifest.meta).toEqual({ title: '', author: '' });
      expect(Object.keys(manifest.pages).sort()).toEqual([...PAGE_IDS].sort());
      expect(manifest.spreads).toEqual({
        'p1-p2': [],
        'p3-p4': [],
        'p5-p6': [],
      });
      expect(manifest.coverWrap).toEqual([]);
      expect(manifest.media).toEqual({});
      expect(manifest.fonts).toEqual({});
      expect(manifestV3Schema.parse(manifest)).toEqual(manifest);

      for (const id of PAGE_IDS) {
        expect(manifest.pages[id].background).toEqual({
          color: '#ffffff',
          grain: 'off',
          seed: 1,
        });
        if (id !== 'front-cover')
          expect(manifest.pages[id].elements).toEqual([]);
      }

      const starters = manifest.pages['front-cover'].elements;
      expect(starters.map((element) => element.id)).toEqual([
        'cover-title',
        'cover-subtitle',
        'cover-author',
      ]);
      expect(starters).toEqual(
        starterCoverTextElements(panel.widthMm, panel.heightMm),
      );
      expect(starters[0]).toMatchObject({
        kind: 'text',
        text: '',
        x: 5,
        y: 5,
        width: panel.widthMm - 10,
        height: 26,
        sizeMm: 7.5,
        lineHeight: 0.98,
        paddingMm: 2.8,
        fontId: 'system:display',
        align: 'left',
        textTransform: 'uppercase',
        color: '#ffffff',
        background: { enabled: true, color: '#111111', opacity: 0.84 },
        outline: { enabled: false, color: '#1a1a1a', widthMm: 0.18 },
      });
      expect(starters[1]).toMatchObject({
        x: 5,
        y: 33,
        width: panel.widthMm - 10,
        height: 12,
        sizeMm: 3.15,
        lineHeight: 1.3,
        paddingMm: 2.8,
        fontId: 'system:mono',
        align: 'left',
      });
      expect(starters[2]).toMatchObject({
        x: 5,
        y: panel.heightMm - 15,
        width: panel.widthMm - 10,
        height: 10,
        sizeMm: 2.8,
        lineHeight: 3.4 / 2.8,
        paddingMm: 2.4,
        fontId: 'system:mono',
        align: 'center',
      });

      for (const element of starters) {
        if (element.kind !== 'text') throw new Error('Expected starter text');
        expect(element.x).toBeGreaterThanOrEqual(5);
        expect(element.y).toBeGreaterThanOrEqual(5);
        expect(element.x + element.width).toBeLessThanOrEqual(
          panel.widthMm - 5,
        );
        expect(element.y + element.height).toBeLessThanOrEqual(
          panel.heightMm - 5,
        );
        expect(element.rotation).toBe(0);
        expect(element.opacity).toBe(1);
        expect(element.hidden).toBe(false);
        expect(element.locked).toBe(false);
        expect(element.verticalAlign).toBe('top');
        expect(element.autoFit).toBe(false);
        expect(element.letterSpacingMm).toBe(0);
        expect(element.textTransform).toBe('uppercase');
      }
      for (let index = 1; index < starters.length; index += 1) {
        expect(
          starters[index - 1].y + starters[index - 1].height,
        ).toBeLessThanOrEqual(starters[index].y);
      }
    },
  );
});

describe('legacy manifest exports', () => {
  it('keeps the v2 factory and parser behavior unchanged', () => {
    const legacy = createDefaultManifest('a4');
    expect(legacy.version).toBe(2);
    expect(parseManifest(legacy)).toEqual(legacy);
    expect(legacyManifestV1V2Schema.parse(legacy)).toEqual(legacy);

    const v1 = {
      version: 1,
      paper: 'letter',
      cover: {},
      pages: Object.fromEntries(PAGE_IDS.map((id) => [id, {}])),
      media: {},
    };
    expect(legacyManifestV1V2Schema.parse(v1).version).toBe(1);
    expect(parseManifest(v1).version).toBe(2);
  });
});
