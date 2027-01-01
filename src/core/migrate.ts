import {
  defaultImageFilters,
  type ImageElement,
  type PlacedElement,
  type ShapeElement,
  type TextElement,
} from './elements';
import { panelSizeMm, SAFE_MARGIN_MM } from './geometry';
import {
  legacyManifestV1V2Schema,
  manifestSchema,
  manifestV2Schema,
  manifestV3Schema,
  PAGE_IDS,
  spreadForPage,
  SPREAD_IDS,
  type ImageState,
  type PageId,
  type ZineManifest,
  type ZineManifestV3,
  type ZinePage,
} from './schema';
import {
  computeCoverSizes,
  layoutCaption,
  layoutCover,
  layoutTextElement,
  toTextContext,
  type TextContext,
} from './text';

type Measure = (text: string, fontCss: string) => number;

/** Structural fallback only; browser callers must inject canvas measurement. */
const defaultMeasure = (text: string): number => text.length;

function imageElement(
  id: string,
  state: ImageState,
  width: number,
  height: number,
  hidden: boolean,
): ImageElement {
  return {
    kind: 'image',
    id,
    x: 0,
    y: 0,
    width,
    height,
    rotation: 0,
    opacity: 1,
    hidden,
    locked: false,
    mediaId: state.mediaId,
    fill: state.fit === 'cover' ? 1 : 0,
    zoom: state.zoom,
    panX: state.panX,
    panY: state.panY,
    quarterTurn: state.rotation,
    borderWidthMm: 0,
    borderColor: '#000000',
    filters: defaultImageFilters(),
  };
}

function textBackground(enabled: boolean): TextElement['background'] {
  return { enabled, color: '#111111', opacity: 0.84 };
}

function textOutline(enabled: boolean, sizeMm: number): TextElement['outline'] {
  return {
    enabled,
    color: '#1a1a1a',
    widthMm: Math.max(0.18, sizeMm * 0.07),
  };
}

function captionElement(
  pageId: PageId,
  page: ZinePage,
  panelWidth: number,
  panelHeight: number,
  ctx: TextContext,
  hidden: boolean,
): TextElement {
  const block = layoutCaption(
    ctx,
    panelWidth,
    panelHeight,
    page.caption,
    SAFE_MARGIN_MM,
    { align: page.captionAlign, size: page.captionSize },
  );
  const firstLine = block?.lines[0];
  if (!block || !firstLine) {
    throw new Error(`Legacy caption layout has no lines for page ${pageId}.`);
  }
  const sizeMatch = /^\d+\s+(\d+(?:\.\d+)?)px\s/.exec(firstLine.font);
  if (!sizeMatch) {
    throw new Error(`Legacy caption font has no size for page ${pageId}.`);
  }
  const sizeMm = Number(sizeMatch[1]);

  return {
    kind: 'text',
    id: `page-${pageId}-caption`,
    x: block.bar.x,
    y: block.bar.y,
    width: block.bar.width,
    height: block.bar.height,
    rotation: 0,
    opacity: 1,
    hidden,
    locked: false,
    text: page.caption,
    textTransform: 'none',
    fontId: 'system:mono',
    sizeMm,
    lineHeight: 1.3,
    letterSpacingMm: 0,
    align: page.captionAlign,
    verticalAlign: 'top',
    paddingMm: 2.4,
    color: '#ffffff',
    background: textBackground(page.captionBackground),
    outline: textOutline(!page.captionBackground, sizeMm),
    autoFit: false,
  };
}

function withNaturalHeight(
  ctx: TextContext,
  element: TextElement,
): TextElement {
  const provisional = layoutTextElement(ctx, { ...element, height: 100000 });
  return {
    ...element,
    height: provisional.lines.length * element.sizeMm * element.lineHeight,
  };
}

function coverElements(
  manifest: ZineManifest,
  panelWidth: number,
  panelHeight: number,
  ctx: TextContext,
): Array<ShapeElement | TextElement> {
  const { cover } = manifest;
  const layout = layoutCover(
    ctx,
    panelWidth,
    panelHeight,
    cover,
    SAFE_MARGIN_MM,
  );
  const metrics = computeCoverSizes(
    ctx,
    panelWidth,
    panelHeight,
    cover,
    SAFE_MARGIN_MM,
  );
  const elements: Array<ShapeElement | TextElement> = [];
  const topBar = layout.top?.bar;

  if (cover.background && topBar) {
    elements.push({
      kind: 'shape',
      id: 'cover-top-bar',
      x: topBar.x,
      y: topBar.y,
      width: topBar.width,
      height: topBar.height,
      rotation: 0,
      opacity: 0.84,
      hidden: false,
      locked: false,
      shape: 'rect',
      fill: '#111111',
      stroke: null,
      strokeWidthMm: 0,
    });
  }

  const requireTopBar = () => {
    if (!topBar) throw new Error('Legacy cover layout has no top bar.');
    return topBar;
  };

  if (cover.title.trim()) {
    const bar = requireTopBar();
    const sizeMm = metrics.titleSizeMm;
    elements.push(
      withNaturalHeight(ctx, {
        kind: 'text',
        id: 'cover-title',
        x: bar.x + 2.8,
        y: bar.y + 2.8,
        width: bar.width - 5.6,
        height: 1,
        rotation: 0,
        opacity: 1,
        hidden: false,
        locked: false,
        text: cover.title,
        textTransform: 'uppercase',
        fontId: 'system:display',
        sizeMm,
        lineHeight: 0.98,
        letterSpacingMm: 0,
        align: 'left',
        verticalAlign: 'top',
        paddingMm: 0,
        color: '#ffffff',
        background: textBackground(false),
        outline: textOutline(!cover.background, sizeMm),
        autoFit: false,
      }),
    );
  }

  if (cover.subtitle.trim()) {
    const bar = requireTopBar();
    const sizeMm = metrics.subtitleSizeMm;
    const titleLineCount = metrics.titleLines.length;
    elements.push(
      withNaturalHeight(ctx, {
        kind: 'text',
        id: 'cover-subtitle',
        x: bar.x + 2.8,
        y:
          bar.y +
          2.8 +
          titleLineCount * (metrics.titleSizeMm * 0.98) +
          (titleLineCount > 0 ? 2.5 : 0),
        width: bar.width - 5.6,
        height: 1,
        rotation: 0,
        opacity: 1,
        hidden: false,
        locked: false,
        text: cover.subtitle,
        textTransform: 'uppercase',
        fontId: 'system:mono',
        sizeMm,
        lineHeight: 1.3,
        letterSpacingMm: 0,
        align: 'left',
        verticalAlign: 'top',
        paddingMm: 0,
        color: '#ffffff',
        background: textBackground(false),
        outline: textOutline(!cover.background, sizeMm),
        autoFit: false,
      }),
    );
  }

  if (cover.author.trim()) {
    const bar = layout.author?.bar;
    if (!bar) throw new Error('Legacy cover layout has no author bar.');
    const sizeMm = metrics.authorSizeMm;
    elements.push({
      kind: 'text',
      id: 'cover-author',
      x: bar.x,
      y: bar.y,
      width: bar.width,
      height: bar.height,
      rotation: 0,
      opacity: 1,
      hidden: false,
      locked: false,
      text: cover.author,
      textTransform: 'uppercase',
      fontId: 'system:mono',
      sizeMm,
      lineHeight: 3.4 / sizeMm,
      letterSpacingMm: 0,
      align: 'center',
      verticalAlign: 'top',
      paddingMm: 2.8,
      color: '#ffffff',
      background: textBackground(cover.background),
      outline: textOutline(!cover.background, sizeMm),
      autoFit: false,
    });
  }

  return elements;
}

function rawVersion(raw: unknown): unknown {
  if (typeof raw === 'object' && raw !== null && 'version' in raw) {
    return (raw as { version: unknown }).version;
  }
  return undefined;
}

/** Migrate a legacy manifest without truncating or normalizing stored text. */
export function migrateToV3(raw: unknown, measure: Measure): ZineManifestV3 {
  const version = rawVersion(raw);
  if (version === 3) return manifestV3Schema.parse(raw);
  if (version !== 1 && version !== 2) {
    throw new Error(
      `Unsupported manifest version ${String(version)}. Update Local Zine to open this file.`,
    );
  }

  const legacy = legacyManifestV1V2Schema.parse(raw);
  // The existing public parser owns the unchanged v1 -> v2 data migration.
  const v2 =
    legacy.version === 1
      ? manifestSchema.parse(legacy)
      : manifestV2Schema.parse(legacy);
  const ctx = toTextContext(measure);
  const panel = panelSizeMm(v2.paper);
  const background = { color: '#ffffff', grain: 'off', seed: 1 } as const;

  const pages = Object.fromEntries(
    PAGE_IDS.map((pageId) => {
      const page = v2.pages[pageId];
      const elements: PlacedElement[] = [];
      if (page.mediaId !== null) {
        const spreadId = spreadForPage(pageId);
        elements.push(
          imageElement(
            `page-${pageId}-image`,
            page,
            panel.widthMm,
            panel.heightMm,
            Boolean(spreadId && v2.spreads[spreadId]),
          ),
        );
      }

      if (pageId === 'front-cover') {
        elements.push(...coverElements(v2, panel.widthMm, panel.heightMm, ctx));
      }
      if (page.caption.trim()) {
        elements.push(
          captionElement(
            pageId,
            page,
            panel.widthMm,
            panel.heightMm,
            ctx,
            pageId === 'front-cover',
          ),
        );
      }
      return [pageId, { background, elements }];
    }),
  ) as ZineManifestV3['pages'];

  const spreads = Object.fromEntries(
    SPREAD_IDS.map((spreadId) => {
      const state = v2.spreads[spreadId];
      return [
        spreadId,
        state?.mediaId != null
          ? [
              imageElement(
                `spread-${spreadId}-image`,
                state,
                panel.widthMm * 2,
                panel.heightMm,
                false,
              ),
            ]
          : [],
      ];
    }),
  ) as ZineManifestV3['spreads'];

  const media = Object.fromEntries(
    Object.entries(v2.media).map(([id, ref]) => [
      id,
      { ...ref, mime: 'image/jpeg' },
    ]),
  );

  return manifestV3Schema.parse({
    version: 3,
    paper: v2.paper,
    meta: { title: v2.cover.title, author: v2.cover.author },
    pages,
    spreads,
    coverWrap: [],
    media,
    fonts: {},
  });
}

/** Parse any supported manifest version into the v3 data model. */
export function parseManifestV3(
  input: unknown,
  measure: Measure = defaultMeasure,
): ZineManifestV3 {
  return migrateToV3(input, measure);
}
