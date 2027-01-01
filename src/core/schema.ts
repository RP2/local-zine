import { z } from 'zod';
import {
  coverWrapElementsSchema,
  fontRefSchema,
  pageContainerSchema,
  spreadElementsSchema,
  starterCoverTextElements,
} from './elements';
import type { PlacedElement } from './elements';
import {
  MEDIA_ID_PATTERN,
  PAGE_IDS,
  PAPER_SIZES,
  SPREAD_IDS,
  SPREAD_PAGES,
} from './manifest-constants';
import type { PageId, PaperSize, SpreadId } from './manifest-constants';

export { MEDIA_ID_PATTERN, PAGE_IDS, PAPER_SIZES, SPREAD_IDS, SPREAD_PAGES };
export type { PageId, PaperSize, SpreadId };

export const FIT_MODES = ['cover', 'contain'] as const;
export type FitMode = (typeof FIT_MODES)[number];

export const CAPTION_ALIGNS = ['left', 'center', 'right'] as const;
export type CaptionAlign = (typeof CAPTION_ALIGNS)[number];

export const CAPTION_SIZES = ['sm', 'md', 'lg'] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export const IMAGE_ROTATIONS = [0, 90, 180, 270] as const;
export type ImageRotation = (typeof IMAGE_ROTATIONS)[number];

const imageStateSchema = z.object({
  mediaId: z.string().regex(MEDIA_ID_PATTERN).nullable().default(null),
  fit: z.enum(FIT_MODES).default('cover'),
  panX: z.number().default(0),
  panY: z.number().default(0),
  zoom: z.number().min(1).max(3).default(1),
  rotation: z
    .union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)])
    .default(0),
});

export const pageSchema = imageStateSchema.extend({
  caption: z.string().default(''),
  captionAlign: z.enum(CAPTION_ALIGNS).default('left'),
  captionSize: z.enum(CAPTION_SIZES).default('md'),
  captionBackground: z.boolean().default(true),
});

const coverSchema = z.object({
  title: z.string().default(''),
  subtitle: z.string().default(''),
  author: z.string().default(''),
  background: z.boolean().default(true),
});

const mediaRefSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

const pagesSchema = z.object({
  'front-cover': pageSchema,
  p1: pageSchema,
  p2: pageSchema,
  p3: pageSchema,
  p4: pageSchema,
  p5: pageSchema,
  p6: pageSchema,
  'back-cover': pageSchema,
});

const spreadsSchema = z.object({
  'p1-p2': imageStateSchema.nullable().default(null),
  'p3-p4': imageStateSchema.nullable().default(null),
  'p5-p6': imageStateSchema.nullable().default(null),
});

const mediaSchema = z
  .record(z.string().regex(MEDIA_ID_PATTERN), mediaRefSchema)
  .default({});

export const manifestV2Schema = z.object({
  version: z.literal(2),
  paper: z.enum(PAPER_SIZES),
  cover: coverSchema,
  pages: pagesSchema,
  spreads: spreadsSchema,
  media: mediaSchema,
});

/** Version 1 shape, kept only for migration. */
const manifestV1Schema = z.object({
  version: z.literal(1),
  paper: z.enum(PAPER_SIZES),
  cover: z.object({
    title: z.string().default(''),
    subtitle: z.string().default(''),
    author: z.string().default(''),
  }),
  pages: pagesSchema,
  media: mediaSchema,
});

export type ZinePage = z.infer<typeof pageSchema>;
export type Cover = z.infer<typeof coverSchema>;
export type MediaRef = z.infer<typeof mediaRefSchema>;
export type ImageState = z.infer<typeof imageStateSchema>;
export type ZineManifest = z.infer<typeof manifestV2Schema>;
type LegacyManifest = z.infer<typeof manifestV1Schema>;

function migrateV1(v1: LegacyManifest): ZineManifest {
  const pages = Object.fromEntries(
    PAGE_IDS.map((id) => {
      const page = v1.pages[id];
      return [
        id,
        {
          mediaId: page.mediaId,
          fit: page.fit,
          panX: page.panX,
          panY: page.panY,
          zoom: 1,
          rotation: 0,
          caption: page.caption,
          captionAlign: 'left',
          captionSize: 'md',
          captionBackground: true,
        },
      ];
    }),
  );

  return manifestV2Schema.parse({
    version: 2,
    paper: v1.paper,
    cover: { ...v1.cover, background: true },
    pages,
    spreads: {},
    media: v1.media,
  });
}

/** Parse either manifest version and always return a version 2 manifest. */
export const manifestSchema = z
  .union([manifestV1Schema, manifestV2Schema])
  .transform((value) => (value.version === 2 ? value : migrateV1(value)));

export function parseManifest(input: unknown): ZineManifest {
  return manifestSchema.parse(input);
}

export function createDefaultManifest(
  paper: PaperSize = 'letter',
): ZineManifest {
  return manifestV2Schema.parse({
    version: 2,
    paper,
    cover: {},
    pages: Object.fromEntries(PAGE_IDS.map((id) => [id, {}])),
    spreads: {},
  });
}

export function spreadForPage(page: PageId): SpreadId | undefined {
  return SPREAD_IDS.find((id) => SPREAD_PAGES[id].includes(page));
}

/** Raw v1/v2 input union used by the separate v3 migration path. */
export const legacyManifestV1V2Schema = z.union([
  manifestV1Schema,
  manifestV2Schema,
]);

const mediaRefV3Schema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mime: z.enum(['image/jpeg', 'image/png']),
});

const manifestV3ObjectSchema = z.object({
  version: z.literal(3),
  paper: z.enum(PAPER_SIZES),
  meta: z.object({
    title: z.string().default(''),
    author: z.string().default(''),
  }),
  pages: z.object({
    'front-cover': pageContainerSchema,
    p1: pageContainerSchema,
    p2: pageContainerSchema,
    p3: pageContainerSchema,
    p4: pageContainerSchema,
    p5: pageContainerSchema,
    p6: pageContainerSchema,
    'back-cover': pageContainerSchema,
  }),
  spreads: z.object({
    'p1-p2': spreadElementsSchema,
    'p3-p4': spreadElementsSchema,
    'p5-p6': spreadElementsSchema,
  }),
  coverWrap: coverWrapElementsSchema,
  media: z
    .record(z.string().regex(MEDIA_ID_PATTERN), mediaRefV3Schema)
    .default(() => ({})),
  fonts: z
    .record(z.string().regex(/^[a-f0-9]{64}$/), fontRefSchema)
    .default(() => ({})),
});

export const manifestV3Schema = manifestV3ObjectSchema.superRefine(
  (manifest, ctx) => {
    const elementIds = new Set<string>();

    const visit = (
      element: PlacedElement,
      path: Array<string | number>,
      scope: 'page' | 'spread' | 'cover-wrap',
    ) => {
      if (elementIds.has(element.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `Duplicate element id: ${element.id}`,
          path: [...path, 'id'],
        });
      } else {
        elementIds.add(element.id);
      }

      if (scope !== 'page' && element.kind === 'stroke') {
        ctx.addIssue({
          code: 'custom',
          message: 'Stroke elements are valid only in page scope.',
          path: [...path, 'kind'],
        });
      }
      if (
        element.kind === 'qr' &&
        Math.abs(element.height - element.width) >= 1e-6
      ) {
        ctx.addIssue({
          code: 'custom',
          message: 'QR element width and height must be equal.',
          path: [...path, 'height'],
        });
      }
      if (
        element.kind === 'image' &&
        element.mediaId !== null &&
        !Object.prototype.hasOwnProperty.call(manifest.media, element.mediaId)
      ) {
        ctx.addIssue({
          code: 'custom',
          message: `Missing media reference: ${element.mediaId}`,
          path: [...path, 'mediaId'],
        });
      }
      if (element.kind === 'text' && element.fontId.length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: 'Text element fontId must not be empty.',
          path: [...path, 'fontId'],
        });
      }
    };

    for (const page of PAGE_IDS) {
      manifest.pages[page].elements.forEach((element, index) =>
        visit(element, ['pages', page, 'elements', index], 'page'),
      );
    }
    for (const spread of SPREAD_IDS) {
      manifest.spreads[spread].forEach((element, index) =>
        visit(element, ['spreads', spread, index], 'spread'),
      );
    }
    manifest.coverWrap.forEach((element, index) =>
      visit(element, ['coverWrap', index], 'cover-wrap'),
    );

    for (const [id, font] of Object.entries(manifest.fonts)) {
      if (font.hash !== id) {
        ctx.addIssue({
          code: 'custom',
          message: 'Font record key must equal its hash.',
          path: ['fonts', id, 'hash'],
        });
      }
    }
  },
);

export type ZineManifestV3 = z.infer<typeof manifestV3Schema>;

const V3_PANEL_MM: Record<PaperSize, { width: number; height: number }> = {
  letter: { width: 279.4 / 4, height: 215.9 / 2 },
  a4: { width: 297 / 4, height: 210 / 2 },
};

/** Create an empty v3 zine with classic starter boxes on the front cover. */
export function createDefaultManifestV3(
  paper: PaperSize = 'letter',
): ZineManifestV3 {
  const panel = V3_PANEL_MM[paper];
  return manifestV3Schema.parse({
    version: 3,
    paper,
    meta: {},
    pages: Object.fromEntries(
      PAGE_IDS.map((id) => [
        id,
        {
          elements:
            id === 'front-cover'
              ? starterCoverTextElements(panel.width, panel.height)
              : [],
        },
      ]),
    ),
    spreads: {},
  });
}

export { migrateToV3, parseManifestV3 } from './migrate';
