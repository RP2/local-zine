import { z } from 'zod';
import {
  applyToPoint,
  invert,
  multiply,
  rotationAboutDeg,
  translation,
} from './affine';
import type { Matrix } from './affine';
import { panelForPage, panelSizeMm, scopeToSheetMatrix } from './geometry';
import {
  MEDIA_ID_PATTERN,
  PAGE_IDS,
  SPREAD_IDS,
  SPREAD_PAGES,
} from './manifest-constants';
import type { PageId, PaperSize, SpreadId } from './manifest-constants';
import type { ZineManifestV3 } from './schema';

export type Scope =
  | { type: 'page'; page: PageId }
  | { type: 'spread'; spread: SpreadId }
  | { type: 'cover-wrap' };

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/)
  .transform((color) => color.toLowerCase());

export const baseElementSchema = z.object({
  id: z.string().regex(MEDIA_ID_PATTERN),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  rotation: z.number().min(0).lt(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  hidden: z.boolean().default(false),
  locked: z.boolean().default(false),
});

export const imageFiltersSchema = z.object({
  brightness: z.number().min(0).max(200).default(100),
  contrast: z.number().min(0).max(200).default(100),
  saturation: z.number().min(0).max(200).default(100),
  grayscale: z.number().min(0).max(100).default(0),
  sepia: z.number().min(0).max(100).default(0),
  invert: z.number().min(0).max(100).default(0),
  duotone: z
    .object({
      enabled: z.boolean().default(false),
      shadow: hexColorSchema.default('#000000'),
      highlight: hexColorSchema.default('#ffffff'),
    })
    .default(() => ({
      enabled: false,
      shadow: '#000000',
      highlight: '#ffffff',
    })),
  screen: z
    .object({
      mode: z.enum(['none', 'threshold', 'dither', 'halftone']).default('none'),
      level: z.number().min(0).max(255).default(128),
      dotMm: z.number().min(0.6).max(20).default(2),
    })
    .default(() => ({ mode: 'none' as const, level: 128, dotMm: 2 })),
});

export type ImageFilters = z.infer<typeof imageFiltersSchema>;

/** Neutral image treatment with fresh nested objects on every call. */
export function defaultImageFilters(): ImageFilters {
  return {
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
  };
}

export const imageElementSchema = baseElementSchema.extend({
  kind: z.literal('image'),
  mediaId: z.string().regex(MEDIA_ID_PATTERN).nullable().default(null),
  fill: z.number().min(0).max(1).default(1),
  zoom: z.number().min(1).max(3).default(1),
  panX: z.number().min(-1).max(1).default(0),
  panY: z.number().min(-1).max(1).default(0),
  quarterTurn: z
    .union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])
    .default(0),
  borderColor: hexColorSchema.default('#000000'),
  borderWidthMm: z.number().min(0).default(0),
  filters: imageFiltersSchema.default(() => defaultImageFilters()),
});

export const textAlignSchema = z.enum(['left', 'center', 'right']);
export const verticalAlignSchema = z.enum(['top', 'middle', 'bottom']);

export const textElementSchema = baseElementSchema.extend({
  kind: z.literal('text'),
  text: z.string(),
  textTransform: z.enum(['none', 'uppercase']).default('none'),
  fontId: z.string(),
  sizeMm: z.number().min(0.5).max(100),
  lineHeight: z.number().min(0.7).max(3).default(1.2),
  letterSpacingMm: z.number().min(-0.5).max(10).default(0),
  align: textAlignSchema.default('left'),
  verticalAlign: verticalAlignSchema.default('top'),
  paddingMm: z.number().min(0).max(20).default(0),
  color: hexColorSchema,
  background: z
    .object({
      enabled: z.boolean().default(false),
      color: hexColorSchema.default('#111111'),
      opacity: z.number().min(0).max(1).default(0.84),
    })
    .default(() => ({
      enabled: false,
      color: '#111111',
      opacity: 0.84,
    })),
  outline: z
    .object({
      enabled: z.boolean().default(false),
      color: hexColorSchema.default('#1a1a1a'),
      widthMm: z.number().min(0).default(0.18),
    })
    .default(() => ({
      enabled: false,
      color: '#1a1a1a',
      widthMm: 0.18,
    })),
  autoFit: z.boolean().default(false),
});

export const shapeKindSchema = z.enum([
  'rect',
  'ellipse',
  'triangle',
  'line',
  'star',
]);

export const shapeElementSchema = baseElementSchema.extend({
  kind: z.literal('shape'),
  shape: shapeKindSchema,
  fill: hexColorSchema.nullable().default(null),
  stroke: hexColorSchema.nullable().default(null),
  strokeWidthMm: z.number().min(0).default(0),
});

export const strokeElementSchema = baseElementSchema.extend({
  kind: z.literal('stroke'),
  points: z.array(z.object({ x: z.number(), y: z.number() })).max(2000),
  color: hexColorSchema.default('#000000'),
  widthMm: z.number().min(0.1).max(30).default(0.8),
});

export const qrElementSchema = baseElementSchema.extend({
  kind: z.literal('qr'),
  value: z.string().max(300).default(''),
  ecc: z.enum(['L', 'M', 'Q', 'H']).default('Q'),
  darkColor: hexColorSchema.default('#000000'),
  lightColor: hexColorSchema.default('#ffffff'),
});

export const placedElementSchema = z.discriminatedUnion('kind', [
  imageElementSchema,
  textElementSchema,
  shapeElementSchema,
  strokeElementSchema,
  qrElementSchema,
]);

export const pageBackgroundSchema = z.object({
  color: hexColorSchema.default('#ffffff'),
  grain: z.enum(['off', 'fine', 'newsprint']).default('off'),
  seed: z.number().int().nonnegative().default(1),
});

export const pageContainerSchema = z.object({
  background: pageBackgroundSchema.default(() => ({
    color: '#ffffff',
    grain: 'off' as const,
    seed: 1,
  })),
  elements: z
    .array(placedElementSchema)
    .max(100)
    .default(() => []),
});

export const spreadElementsSchema = z
  .array(placedElementSchema)
  .max(150)
  .default(() => []);

export const coverWrapElementsSchema = z
  .array(placedElementSchema)
  .max(150)
  .default(() => []);

export const fontRefSchema = z.object({
  label: z.string(),
  family: z.string(),
  weight: z.number().int().min(100).max(900),
  style: z.string(),
  format: z.enum(['ttf', 'otf', 'woff', 'woff2']),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
});

export type BaseElement = z.infer<typeof baseElementSchema>;
export type ImageElement = z.infer<typeof imageElementSchema>;
export type TextAlign = z.infer<typeof textAlignSchema>;
export type VerticalAlign = z.infer<typeof verticalAlignSchema>;
export type TextElement = z.infer<typeof textElementSchema>;
export type ShapeKind = z.infer<typeof shapeKindSchema>;
export type ShapeElement = z.infer<typeof shapeElementSchema>;
export type StrokeElement = z.infer<typeof strokeElementSchema>;
export type QrElement = z.infer<typeof qrElementSchema>;
export type PlacedElement = z.infer<typeof placedElementSchema>;
export type PageBackground = z.infer<typeof pageBackgroundSchema>;
export type FontRef = z.infer<typeof fontRefSchema>;

/** A new, unplaced 32 mm QR square with an editable URL starter value. */
export function defaultQrElement(id: string): QrElement {
  return {
    kind: 'qr',
    id,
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
  };
}

/** Classic empty cover text boxes, positioned inside the 5 mm safe area. */
export function starterCoverTextElements(
  panelW: number,
  panelH: number,
): TextElement[] {
  const common = () => ({
    text: '',
    textTransform: 'uppercase' as const,
    rotation: 0,
    opacity: 1,
    hidden: false,
    locked: false,
    verticalAlign: 'top' as const,
    color: '#ffffff',
    autoFit: false,
    letterSpacingMm: 0,
    background: {
      enabled: true,
      color: '#111111',
      opacity: 0.84,
    },
    outline: {
      enabled: false,
      color: '#1a1a1a',
      widthMm: 0.18,
    },
  });

  return [
    {
      ...common(),
      kind: 'text',
      id: 'cover-title',
      x: 5,
      y: 5,
      width: panelW - 10,
      height: 26,
      fontId: 'system:display',
      sizeMm: 7.5,
      lineHeight: 0.98,
      align: 'left',
      paddingMm: 2.8,
    },
    {
      ...common(),
      kind: 'text',
      id: 'cover-subtitle',
      x: 5,
      y: 33,
      width: panelW - 10,
      height: 12,
      fontId: 'system:mono',
      sizeMm: 3.15,
      lineHeight: 1.3,
      align: 'left',
      paddingMm: 2.8,
    },
    {
      ...common(),
      kind: 'text',
      id: 'cover-author',
      x: 5,
      y: panelH - 15,
      width: panelW - 10,
      height: 10,
      fontId: 'system:mono',
      sizeMm: 2.8,
      lineHeight: 3.4 / 2.8,
      align: 'center',
      paddingMm: 2.4,
    },
  ];
}

interface ScopedManifestElement {
  element: PlacedElement;
  scope: Scope;
}

function manifestElements(manifest: ZineManifestV3): ScopedManifestElement[] {
  const scoped: ScopedManifestElement[] = [];
  for (const page of PAGE_IDS) {
    for (const element of manifest.pages[page].elements) {
      scoped.push({ element, scope: { type: 'page', page } });
    }
  }
  for (const spread of SPREAD_IDS) {
    for (const element of manifest.spreads[spread]) {
      scoped.push({ element, scope: { type: 'spread', spread } });
    }
  }
  for (const element of manifest.coverWrap) {
    scoped.push({ element, scope: { type: 'cover-wrap' } });
  }
  return scoped;
}

/** Whether an element suppresses empty-page placeholders and exports content. */
export function hasVisibleContent(element: PlacedElement): boolean {
  if (element.hidden) return false;
  if (element.kind === 'text' && element.text.trim().length === 0) return false;
  if (element.kind === 'image' && element.mediaId === null) return false;
  if (element.kind === 'qr' && element.value.length === 0) return false;
  return true;
}

/** Sorted unique media ids referenced by image elements in every scope. */
export function collectMediaIds(manifest: ZineManifestV3): string[] {
  const ids = new Set<string>();
  for (const { element } of manifestElements(manifest)) {
    if (element.kind === 'image' && element.mediaId !== null) {
      ids.add(element.mediaId);
    }
  }
  return [...ids].sort();
}

/** Count image references, including hidden elements, in every scope. */
export function countMediaUsage(
  manifest: ZineManifestV3,
): Record<string, number> {
  const counts = new Map<string, number>();
  for (const { element } of manifestElements(manifest)) {
    if (element.kind === 'image' && element.mediaId !== null) {
      counts.set(element.mediaId, (counts.get(element.mediaId) ?? 0) + 1);
    }
  }
  return Object.fromEntries(counts);
}

/**
 * Sorted custom font ids referenced by text and defined in `manifest.fonts`.
 * Bundled/system fallback classification belongs to the Phase 5 font registry.
 */
export function collectCustomFontIds(manifest: ZineManifestV3): string[] {
  const ids = new Set<string>();
  for (const { element } of manifestElements(manifest)) {
    if (
      element.kind === 'text' &&
      Object.prototype.hasOwnProperty.call(manifest.fonts, element.fontId)
    ) {
      ids.add(element.fontId);
    }
  }
  return [...ids].sort();
}

/** Unique non-empty, visible QR payloads in canonical traversal order. */
export function collectQrKeys(
  manifest: ZineManifestV3,
): Array<{ value: string; ecc: QrElement['ecc'] }> {
  const keys: Array<{ value: string; ecc: QrElement['ecc'] }> = [];
  const seen = new Set<string>();
  for (const { element } of manifestElements(manifest)) {
    if (element.kind !== 'qr' || element.hidden || element.value.length === 0) {
      continue;
    }
    const key = JSON.stringify([element.value, element.ecc]);
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push({ value: element.value, ecc: element.ecc });
  }
  return keys;
}

/** Whether any image element, including a hidden one, references a media id. */
export function isMediaUsed(
  manifest: ZineManifestV3,
  mediaId: string,
): boolean {
  return manifestElements(manifest).some(
    ({ element }) => element.kind === 'image' && element.mediaId === mediaId,
  );
}

/** Find the container scope for an element id. */
export function scopeOfElementInManifest(
  manifest: ZineManifestV3,
  elementId: string,
): Scope | undefined {
  return manifestElements(manifest).find(
    ({ element }) => element.id === elementId,
  )?.scope;
}

/** `T(x,y) · T(w/2,h/2) · R(rotation) · T(-w/2,-h/2)`. */
export function elementToScopeMatrix(element: {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}): Matrix {
  return multiply(
    translation(element.x, element.y),
    rotationAboutDeg(element.rotation, element.width / 2, element.height / 2),
  );
}

function scopeSheetRotation(scope: Scope): 0 | 180 {
  if (scope.type === 'cover-wrap') return 0;
  const page =
    scope.type === 'page' ? scope.page : SPREAD_PAGES[scope.spread][0];
  return panelForPage(page).rotation;
}

function sameScope(a: Scope, b: Scope): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'page' && b.type === 'page') return a.page === b.page;
  if (a.type === 'spread' && b.type === 'spread') {
    return a.spread === b.spread;
  }
  return a.type === 'cover-wrap' && b.type === 'cover-wrap';
}

function normalizeRotation(rotation: number): number {
  return ((rotation % 360) + 360) % 360;
}

/**
 * Convert an unrotated box between scope spaces while preserving its size and
 * visual sheet center. Center mapping is `inverse(targetSheet) · sourceSheet`;
 * element rotation adds `targetPanelRotation - sourcePanelRotation`.
 */
export function convertElementScope<T extends PlacedElement>(
  element: T,
  from: Scope,
  to: Scope,
  paper: PaperSize,
): T {
  if (element.kind === 'stroke' && to.type !== 'page') {
    throw new Error('Stroke elements can only be moved to page scope.');
  }
  if (sameScope(from, to)) return { ...element };

  const sourceCenter = {
    x: element.x + element.width / 2,
    y: element.y + element.height / 2,
  };
  const sheetCenter = applyToPoint(
    scopeToSheetMatrix(paper, from),
    sourceCenter,
  );
  const targetCenter = applyToPoint(
    invert(scopeToSheetMatrix(paper, to)),
    sheetCenter,
  );

  return {
    ...element,
    x: targetCenter.x - element.width / 2,
    y: targetCenter.y - element.height / 2,
    rotation: normalizeRotation(
      element.rotation + scopeSheetRotation(to) - scopeSheetRotation(from),
    ),
  };
}

/** Return a new bottom-to-top list with one element moved in z-order. */
export function moveElementInList<T extends { id: string }>(
  elements: readonly T[],
  id: string,
  direction: 'front' | 'forward' | 'backward' | 'back',
): T[] {
  const next = [...elements];
  const index = next.findIndex((element) => element.id === id);
  if (index < 0) return next;

  const target =
    direction === 'front'
      ? next.length - 1
      : direction === 'back'
        ? 0
        : direction === 'forward'
          ? Math.min(next.length - 1, index + 1)
          : Math.max(0, index - 1);
  if (target === index) return next;

  const [element] = next.splice(index, 1);
  next.splice(target, 0, element);
  return next;
}

/** Explicit-button action: append only absent fixed-id cover starter texts. */
export function addStarterCoverText(manifest: ZineManifestV3): ZineManifestV3 {
  const panel = panelSizeMm(manifest.paper);
  const elements = manifest.pages['front-cover'].elements;
  const ids = new Set(elements.map((element) => element.id));
  for (const starter of starterCoverTextElements(
    panel.widthMm,
    panel.heightMm,
  )) {
    if (ids.has(starter.id)) continue;
    elements.push(starter);
    ids.add(starter.id);
  }
  return manifest;
}

/** Whether legacy wrapping would preserve this string's whitespace exactly. */
export function isLegacyNormalizedText(value: string): boolean {
  return value === value.trim() && !/[\n\r\t]| {2,}/.test(value);
}
