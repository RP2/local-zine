import { describe, expect, it } from 'vitest';
import {
  defaultImageFilters,
  isLegacyNormalizedText,
  type ImageElement,
  type PlacedElement,
  type TextElement,
} from '../src/core/elements';
import { panelSizeMm, SAFE_MARGIN_MM } from '../src/core/geometry';
import {
  migrateToV3,
  parseManifestV3 as parseManifestV3FromMigrate,
} from '../src/core/migrate';
import {
  createDefaultManifest,
  createDefaultManifestV3,
  manifestV3Schema,
  PAGE_IDS,
  parseManifest,
  parseManifestV3 as parseManifestV3FromSchema,
  spreadForPage,
  type PageId,
  type ZineManifest,
  type ZineManifestV3,
} from '../src/core/schema';
import {
  computeCoverSizes,
  layoutCaption,
  layoutCover,
  layoutTextElement,
  toTextContext,
} from '../src/core/text';

const measure = (text: string, fontCss: string): number => {
  const match = /(\d+(?:\.\d+)?)px/.exec(fontCss);
  const size = match ? Number(match[1]) : 3;
  return text.length * size * 0.5;
};

function allElements(manifest: ZineManifestV3): PlacedElement[] {
  return [
    ...PAGE_IDS.flatMap((page) => manifest.pages[page].elements),
    ...Object.values(manifest.spreads).flat(),
    ...manifest.coverWrap,
  ];
}

function expectValidManifest(manifest: ZineManifestV3): void {
  expect(manifestV3Schema.parse(manifest)).toEqual(manifest);
  const ids = allElements(manifest).map((element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
}

function migrateValid(raw: unknown): ZineManifestV3 {
  const manifest = migrateToV3(raw, measure);
  expectValidManifest(manifest);
  return manifest;
}

function pageElement(
  manifest: ZineManifestV3,
  page: PageId,
  id: string,
): PlacedElement {
  const element = manifest.pages[page].elements.find((item) => item.id === id);
  expect(element, `Missing element ${id}`).toBeDefined();
  return element!;
}

function textElement(
  manifest: ZineManifestV3,
  page: PageId,
  id: string,
): TextElement {
  const element = pageElement(manifest, page, id);
  expect(element.kind).toBe('text');
  return element as TextElement;
}

function imageElement(
  manifest: ZineManifestV3,
  page: PageId,
  id: string,
): ImageElement {
  const element = pageElement(manifest, page, id);
  expect(element.kind).toBe('image');
  return element as ImageElement;
}

function expectMmEqual(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1e-9);
}

function legacyCaption(manifest: ZineManifest, pageId: PageId) {
  const page = manifest.pages[pageId];
  const panel = panelSizeMm(manifest.paper);
  const block = layoutCaption(
    toTextContext(measure),
    panel.widthMm,
    panel.heightMm,
    page.caption,
    SAFE_MARGIN_MM,
    { align: page.captionAlign, size: page.captionSize },
  );
  expect(block).toBeDefined();
  expect(block!.lines.length).toBeGreaterThan(0);
  return block!;
}

function expectFiniteNumbers(value: unknown): void {
  if (typeof value === 'number') {
    expect(Number.isFinite(value)).toBe(true);
  } else if (Array.isArray(value)) {
    value.forEach(expectFiniteNumbers);
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach(expectFiniteNumbers);
  }
}

function makeV1Fixture() {
  const v2 = createDefaultManifest('a4');
  v2.cover = {
    title: 'Summer',
    subtitle: 'Zine',
    author: 'Riley',
    background: true,
  };
  v2.pages.p1.mediaId = 'photo-1';
  v2.pages.p1.fit = 'contain';
  v2.pages.p1.panX = 0.3;
  v2.pages.p1.caption = 'At the lake';
  v2.media['photo-1'] = { width: 600, height: 400 };

  return {
    version: 1 as const,
    paper: v2.paper,
    cover: {
      title: v2.cover.title,
      subtitle: v2.cover.subtitle,
      author: v2.cover.author,
    },
    pages: Object.fromEntries(
      PAGE_IDS.map((id) => {
        const page = v2.pages[id];
        return [
          id,
          {
            mediaId: page.mediaId,
            fit: page.fit,
            panX: page.panX,
            panY: page.panY,
            caption: page.caption,
          },
        ];
      }),
    ),
    media: v2.media,
  };
}

describe('v1/v2 to v3 migration', () => {
  it('migrates an empty v2 manifest to empty white v3 pages', () => {
    const migrated = migrateValid(createDefaultManifest());

    expect(migrated.version).toBe(3);
    expect(migrated.meta).toEqual({ title: '', author: '' });
    expect(migrated.coverWrap).toEqual([]);
    expect(migrated.fonts).toEqual({});
    for (const page of PAGE_IDS) {
      expect(migrated.pages[page]).toEqual({
        background: { color: '#ffffff', grain: 'off', seed: 1 },
        elements: [],
      });
    }
    expect(migrated.spreads).toEqual({
      'p1-p2': [],
      'p3-p4': [],
      'p5-p6': [],
    });
  });

  it('maps every page photo field into a full-panel image element', () => {
    const v2 = createDefaultManifest();
    v2.media['photo-1'] = { width: 1600, height: 1200 };
    Object.assign(v2.pages.p1, {
      mediaId: 'photo-1',
      fit: 'contain',
      zoom: 2,
      panX: 0.25,
      panY: -0.5,
      rotation: 270,
    });
    Object.assign(v2.pages.p2, {
      mediaId: 'photo-1',
      fit: 'cover',
    });

    const migrated = migrateValid(v2);
    const image = imageElement(migrated, 'p1', 'page-p1-image');
    const coverImage = imageElement(migrated, 'p2', 'page-p2-image');
    const panel = panelSizeMm(v2.paper);

    expect(image).toMatchObject({
      kind: 'image',
      x: 0,
      y: 0,
      width: panel.widthMm,
      height: panel.heightMm,
      rotation: 0,
      opacity: 1,
      hidden: false,
      locked: false,
      mediaId: 'photo-1',
      fill: 0,
      zoom: 2,
      panX: 0.25,
      panY: -0.5,
      quarterTurn: 270,
      borderWidthMm: 0,
      borderColor: '#000000',
    });
    expect(image.filters).toEqual(defaultImageFilters());
    expect(coverImage.fill).toBe(1);
    expect(coverImage.hidden).toBe(false);
  });

  it('migrates spread photos and preserves all three page-hidden branches', () => {
    const v2 = createDefaultManifest();
    for (const id of ['photo-page', 'photo-spread']) {
      v2.media[id] = { width: 1600, height: 1200 };
    }
    for (const page of PAGE_IDS.filter((id) => spreadForPage(id))) {
      v2.pages[page].mediaId = 'photo-page';
    }
    v2.spreads['p1-p2'] = {
      mediaId: 'photo-spread',
      fit: 'contain',
      panX: 0.2,
      panY: -0.1,
      zoom: 2,
      rotation: 90,
    };
    v2.spreads['p5-p6'] = {
      mediaId: null,
      fit: 'cover',
      panX: 0,
      panY: 0,
      zoom: 1,
      rotation: 0,
    };

    const migrated = migrateValid(v2);
    const panel = panelSizeMm(v2.paper);

    expect(migrated.spreads['p3-p4']).toEqual([]);
    expect(migrated.spreads['p5-p6']).toEqual([]);
    expect(migrated.spreads['p1-p2']).toHaveLength(1);
    expect(migrated.spreads['p1-p2'][0]).toMatchObject({
      kind: 'image',
      id: 'spread-p1-p2-image',
      x: 0,
      y: 0,
      width: panel.widthMm * 2,
      height: panel.heightMm,
      rotation: 0,
      hidden: false,
      mediaId: 'photo-spread',
      fill: 0,
      zoom: 2,
      panX: 0.2,
      panY: -0.1,
      quarterTurn: 90,
      borderWidthMm: 0,
      borderColor: '#000000',
      filters: defaultImageFilters(),
    });

    for (const page of ['p1', 'p2', 'p5', 'p6'] as const) {
      expect(imageElement(migrated, page, `page-${page}-image`).hidden).toBe(
        true,
      );
    }
    for (const page of ['p3', 'p4'] as const) {
      expect(imageElement(migrated, page, `page-${page}-image`).hidden).toBe(
        false,
      );
    }
  });

  it('keeps normalized captions at legacy bar and line positions', () => {
    const v2 = createDefaultManifest();
    v2.media['photo-1'] = { width: 1600, height: 1200 };
    v2.pages.p2.mediaId = 'photo-1';
    Object.assign(v2.pages.p2, {
      caption: 'At the lake',
      captionAlign: 'right',
      captionSize: 'lg',
      captionBackground: false,
    });
    Object.assign(v2.pages.p3, {
      caption: 'A quiet street',
      captionAlign: 'center',
      captionSize: 'md',
      captionBackground: true,
    });

    const migrated = migrateValid(v2);
    expect(migrated.pages.p2.elements.map((element) => element.id)).toEqual([
      'page-p2-image',
      'page-p2-caption',
    ]);

    for (const pageId of ['p2', 'p3'] as const) {
      const source = v2.pages[pageId];
      const legacy = legacyCaption(v2, pageId);
      const element = textElement(migrated, pageId, `page-${pageId}-caption`);
      const sizeMm = Number(/(\d+(?:\.\d+)?)px/.exec(legacy.lines[0].font)![1]);
      const laidOut = layoutTextElement(toTextContext(measure), element);

      expect(isLegacyNormalizedText(source.caption)).toBe(true);
      expect(element.text).toBe(source.caption);
      expect(element).toMatchObject({
        x: legacy.bar.x,
        y: legacy.bar.y,
        width: legacy.bar.width,
        height: legacy.bar.height,
        paddingMm: 2.4,
        align: source.captionAlign,
        verticalAlign: 'top',
        sizeMm,
        lineHeight: 1.3,
        letterSpacingMm: 0,
        textTransform: 'none',
        fontId: 'system:mono',
        color: '#ffffff',
        hidden: false,
        autoFit: false,
      });
      expect(element.background).toEqual({
        enabled: source.captionBackground,
        color: '#111111',
        opacity: 0.84,
      });
      expect(element.outline).toEqual({
        enabled: !source.captionBackground,
        color: '#1a1a1a',
        widthMm: Math.max(0.18, sizeMm * 0.07),
      });
      expect(laidOut.overflowMm).toBe(0);
      expect(laidOut.lines).toHaveLength(legacy.lines.length);

      // Both coordinates are top-edge y in page-local mm; never add ascent here.
      laidOut.lines.forEach((line, index) => {
        const old = legacy.lines[index];
        expectMmEqual(element.x + line.x, old.x);
        expectMmEqual(element.y + line.lineTopY, old.y);
        expect(line.text).toBe(old.text);
        expectMmEqual(
          line.fontSizeMm,
          Number(/(\d+(?:\.\d+)?)px/.exec(old.font)![1]),
        );
      });
    }
  });

  it('retains a legacy-ellipsized caption in full and reports overflow', () => {
    const caption = 'word '.repeat(2000).trim();
    const v2 = createDefaultManifest();
    v2.pages.p4.caption = caption;
    const legacy = legacyCaption(v2, 'p4');
    expect(legacy.lines.map((line) => line.text).join(' ')).not.toBe(caption);
    expect(legacy.lines.map((line) => line.text).join(' ').length).toBeLessThan(
      caption.length,
    );

    const migrated = migrateValid(v2);
    const element = textElement(migrated, 'p4', 'page-p4-caption');
    const laidOut = layoutTextElement(toTextContext(measure), element);

    expect(element.text).toBe(caption);
    expect(element.text).not.toContain('…');
    expect(laidOut.overflowMm).toBeGreaterThan(0);
    expect(laidOut.lines.length).toBeGreaterThan(legacy.lines.length);
    expect(laidOut.lines.some((line) => line.text.includes('…'))).toBe(false);
  });

  it('preserves non-normalized caption whitespace and uses v3 wrapping', () => {
    const caption = '  two  spaces\nline';
    const v2 = createDefaultManifest();
    v2.pages.p6.caption = caption;

    const migrated = migrateValid(v2);
    const element = textElement(migrated, 'p6', 'page-p6-caption');
    const laidOut = layoutTextElement(toTextContext(measure), element);

    expect(isLegacyNormalizedText(caption)).toBe(false);
    expect(element.text).toBe(caption);
    expect(laidOut.lines.map((line) => line.text)).toEqual([
      'two spaces',
      'line',
    ]);
  });

  it('migrates a normal cover with exact bars, fields, order, and line tops', () => {
    const v2 = createDefaultManifest();
    v2.media['cover-photo'] = { width: 1600, height: 1200 };
    v2.pages['front-cover'].mediaId = 'cover-photo';
    v2.cover = {
      title: 'Summer',
      subtitle: 'A photo zine',
      author: 'Riley',
      background: true,
    };
    const panel = panelSizeMm(v2.paper);
    const legacy = layoutCover(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    const metrics = computeCoverSizes(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    expect(legacy.top).toBeDefined();
    expect(legacy.author).toBeDefined();

    const migrated = migrateValid(v2);
    const elements = migrated.pages['front-cover'].elements;
    expect(elements.map((element) => element.id)).toEqual([
      'page-front-cover-image',
      'cover-top-bar',
      'cover-title',
      'cover-subtitle',
      'cover-author',
    ]);

    const bar = elements[1];
    expect(bar).toMatchObject({
      kind: 'shape',
      shape: 'rect',
      x: legacy.top!.bar.x,
      y: legacy.top!.bar.y,
      width: legacy.top!.bar.width,
      height: legacy.top!.bar.height,
      fill: '#111111',
      stroke: null,
      strokeWidthMm: 0,
      opacity: 0.84,
      hidden: false,
      locked: false,
    });

    const title = textElement(migrated, 'front-cover', 'cover-title');
    const subtitle = textElement(migrated, 'front-cover', 'cover-subtitle');
    const author = textElement(migrated, 'front-cover', 'cover-author');
    const titleLayout = layoutTextElement(toTextContext(measure), title);
    const subtitleLayout = layoutTextElement(toTextContext(measure), subtitle);
    const authorLayout = layoutTextElement(toTextContext(measure), author);

    expect(
      imageElement(migrated, 'front-cover', 'page-front-cover-image').hidden,
    ).toBe(false);
    expect(title).toMatchObject({
      x: legacy.top!.bar.x + 2.8,
      y: legacy.top!.bar.y + 2.8,
      width: legacy.top!.bar.width - 5.6,
      paddingMm: 0,
      sizeMm: metrics.titleSizeMm,
      lineHeight: 0.98,
      verticalAlign: 'top',
      align: 'left',
      text: v2.cover.title,
      textTransform: 'uppercase',
      fontId: 'system:display',
      color: '#ffffff',
      background: { enabled: false, color: '#111111', opacity: 0.84 },
      outline: { enabled: false },
    });
    expect(subtitle).toMatchObject({
      x: legacy.top!.bar.x + 2.8,
      y:
        legacy.top!.bar.y +
        2.8 +
        metrics.titleLines.length * (metrics.titleSizeMm * 0.98) +
        (metrics.titleLines.length > 0 ? 2.5 : 0),
      width: legacy.top!.bar.width - 5.6,
      paddingMm: 0,
      sizeMm: metrics.subtitleSizeMm,
      lineHeight: 1.3,
      verticalAlign: 'top',
      align: 'left',
      text: v2.cover.subtitle,
      textTransform: 'uppercase',
      fontId: 'system:mono',
      color: '#ffffff',
      background: { enabled: false, color: '#111111', opacity: 0.84 },
      outline: { enabled: false },
    });
    expect(author).toMatchObject({
      x: legacy.author!.bar.x,
      y: legacy.author!.bar.y,
      width: legacy.author!.bar.width,
      height: legacy.author!.bar.height,
      paddingMm: 2.8,
      sizeMm: metrics.authorSizeMm,
      lineHeight: 3.4 / metrics.authorSizeMm,
      align: 'center',
      verticalAlign: 'top',
      text: v2.cover.author,
      textTransform: 'uppercase',
      fontId: 'system:mono',
      color: '#ffffff',
      background: { enabled: true, color: '#111111', opacity: 0.84 },
      outline: { enabled: false },
      autoFit: false,
    });

    for (const [element, laidOut] of [
      [title, titleLayout],
      [subtitle, subtitleLayout],
    ] as const) {
      expect(element.height).toBeGreaterThan(0);
      expect(laidOut.lines.length).toBeGreaterThan(0);
      expect(laidOut.overflowMm).toBe(0);
    }
    expect(authorLayout.overflowMm).toBe(0);
    expect(authorLayout.lines).toHaveLength(legacy.author!.lines.length);
    authorLayout.lines.forEach((line, index) => {
      expectMmEqual(author.y + line.lineTopY, legacy.author!.lines[index].y);
    });

    const legacyTitleLines = legacy.top!.lines.filter((line) =>
      line.font.startsWith('700 '),
    );
    const legacySubtitleLines = legacy.top!.lines.filter((line) =>
      line.font.startsWith('400 '),
    );
    expect(legacySubtitleLines.length).toBeGreaterThan(0);
    expect(titleLayout.lines).toHaveLength(legacyTitleLines.length);
    expect(subtitleLayout.lines).toHaveLength(legacySubtitleLines.length);

    titleLayout.lines.forEach((line, index) => {
      expectMmEqual(title.y + line.lineTopY, legacyTitleLines[index].y);
      expectMmEqual(title.x + line.x, legacyTitleLines[index].x);
      expect(line.text).toBe(legacyTitleLines[index].text);
    });
    subtitleLayout.lines.forEach((line, index) => {
      expectMmEqual(subtitle.y + line.lineTopY, legacySubtitleLines[index].y);
      expectMmEqual(subtitle.x + line.x, legacySubtitleLines[index].x);
      expect(line.text).toBe(legacySubtitleLines[index].text);
    });
  });

  it('uses outlines and no bar shape when cover background is false', () => {
    const v2 = createDefaultManifest();
    v2.cover = {
      title: 'Summer',
      subtitle: 'A photo zine',
      author: 'Riley',
      background: false,
    };

    const migrated = migrateValid(v2);
    const elements = migrated.pages['front-cover'].elements;
    expect(elements.some((element) => element.kind === 'shape')).toBe(false);

    for (const id of ['cover-title', 'cover-subtitle', 'cover-author']) {
      const element = textElement(migrated, 'front-cover', id);
      expect(element.outline).toEqual({
        enabled: true,
        color: '#1a1a1a',
        widthMm: Math.max(0.18, element.sizeMm * 0.07),
      });
      expect(element.background.enabled).toBe(false);
    }
  });

  it('migrates a subtitle-only cover without a title gap or invalid sizes', () => {
    const v2 = createDefaultManifest();
    v2.cover = {
      title: '',
      subtitle: 'Only subtitle',
      author: '',
      background: true,
    };
    const panel = panelSizeMm(v2.paper);
    const metrics = computeCoverSizes(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    const legacy = layoutCover(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    expect(metrics.titleLines).toEqual([]);
    expect(Number.isFinite(metrics.titleSizeMm)).toBe(true);
    expect(Number.isFinite(metrics.subtitleSizeMm)).toBe(true);
    expect(legacy.top).toBeDefined();

    const migrated = migrateValid(v2);
    const subtitle = textElement(migrated, 'front-cover', 'cover-subtitle');
    const laidOut = layoutTextElement(toTextContext(measure), subtitle);

    expect(subtitle.y).toBe(legacy.top!.bar.y + 2.8);
    expect(subtitle.height).toBeGreaterThan(0);
    expect(laidOut.overflowMm).toBe(0);
    expect(
      migrated.pages['front-cover'].elements.some(
        (element) => element.id === 'cover-title',
      ),
    ).toBe(false);
    expectFiniteNumbers(migrated);
  });

  it('retains a subtitle dropped by legacy cover overflow', () => {
    const v2 = createDefaultManifest();
    v2.cover = {
      title: 'a very long title '.repeat(80).trim(),
      subtitle: 'an equally long subtitle '.repeat(80).trim(),
      author: 'Riley',
      background: true,
    };
    const panel = panelSizeMm(v2.paper);
    const legacy = layoutCover(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    const metrics = computeCoverSizes(
      toTextContext(measure),
      panel.widthMm,
      panel.heightMm,
      v2.cover,
      SAFE_MARGIN_MM,
    );
    expect(metrics.subtitleLines.length).toBeGreaterThan(0);
    expect(legacy.top).toBeDefined();
    expect(legacy.top!.lines.some((line) => line.font.startsWith('400 '))).toBe(
      false,
    );

    const migrated = migrateValid(v2);
    const title = textElement(migrated, 'front-cover', 'cover-title');
    const subtitle = textElement(migrated, 'front-cover', 'cover-subtitle');
    const subtitleLayout = layoutTextElement(toTextContext(measure), subtitle);

    expect(subtitle.text).toBe(v2.cover.subtitle);
    expect(subtitle.text).not.toContain('…');
    expect(subtitle.height).toBeGreaterThan(0);
    expect(subtitleLayout.overflowMm).toBe(0);
    expectFiniteNumbers(subtitle);
    expect(subtitle.y + subtitleLayout.lines[0].lineTopY).toBeGreaterThan(
      title.y + title.height,
    );
    expect(subtitle.y + subtitle.height).toBeGreaterThan(panel.heightMm);
  });

  it('preserves a front-cover caption as hidden after the author', () => {
    const v2 = createDefaultManifest();
    v2.cover = {
      title: 'Summer',
      subtitle: '',
      author: 'Riley',
      background: true,
    };
    v2.pages['front-cover'].caption = 'Secret caption';
    v2.pages['back-cover'].caption = 'Visible caption';

    const migrated = migrateValid(v2);
    const elements = migrated.pages['front-cover'].elements;
    expect(elements.map((element) => element.id)).toEqual([
      'cover-top-bar',
      'cover-title',
      'cover-author',
      'page-front-cover-caption',
    ]);
    const hidden = textElement(
      migrated,
      'front-cover',
      'page-front-cover-caption',
    );
    const visible = textElement(
      migrated,
      'back-cover',
      'page-back-cover-caption',
    );

    expect(elements.at(-1)?.id).toBe(hidden.id);
    expect(hidden.hidden).toBe(true);
    expect(hidden.text).toBe('Secret caption');
    expect(visible.hidden).toBe(false);
    expect(visible.text).toBe('Visible caption');
  });

  it('migrates v1 through legacy defaults before applying v3 rules', () => {
    const migrated = migrateValid(makeV1Fixture());
    const image = imageElement(migrated, 'p1', 'page-p1-image');

    expect(migrated.version).toBe(3);
    expect(migrated.paper).toBe('a4');
    expect(migrated.meta).toEqual({ title: 'Summer', author: 'Riley' });
    expect(image).toMatchObject({
      fill: 0,
      zoom: 1,
      panX: 0.3,
      quarterTurn: 0,
    });
    expect(migrated.spreads).toEqual({
      'p1-p2': [],
      'p3-p4': [],
      'p5-p6': [],
    });
    expect(
      textElement(migrated, 'front-cover', 'cover-title').background.enabled,
    ).toBe(false);
  });

  it('copies every legacy media record and marks it as JPEG', () => {
    const v2 = createDefaultManifest();
    v2.media['photo-one'] = { width: 600, height: 400 };
    v2.media['photo-two'] = { width: 800, height: 600 };

    const migrated = migrateValid(v2);

    expect(migrated.media).toEqual({
      'photo-one': { width: 600, height: 400, mime: 'image/jpeg' },
      'photo-two': { width: 800, height: 600, mime: 'image/jpeg' },
    });
  });

  it('validates v3 input without changing it', () => {
    const v3 = createDefaultManifestV3('a4');
    v3.meta = { title: 'Already v3', author: 'Riley' };

    const migrated = migrateValid(v3);

    expect(migrated).toEqual(v3);
  });

  it('rejects an unknown version with an update instruction', () => {
    const raw = { ...createDefaultManifest(), version: 99 };

    expect(() => migrateToV3(raw, measure)).toThrow(/version 99/i);
    expect(() => migrateToV3(raw, measure)).toThrow(/update Local Zine/i);
  });

  it('exports v3 parsers from both modules and leaves legacy parsing unchanged', () => {
    const v1 = makeV1Fixture();
    const v2 = createDefaultManifest();
    const v3 = createDefaultManifestV3();

    for (const parse of [
      parseManifestV3FromSchema,
      parseManifestV3FromMigrate,
    ]) {
      for (const raw of [v1, v2, v3]) {
        const parsed = parse(raw);
        expect(parsed.version).toBe(3);
        expectValidManifest(parsed);
      }
      const withMeasure = parse(v2, measure);
      expect(withMeasure.version).toBe(3);
      expectValidManifest(withMeasure);
    }

    expect(parseManifest(v2)).toEqual(v2);
    expect(parseManifest(v2).version).toBe(2);
  });
});
