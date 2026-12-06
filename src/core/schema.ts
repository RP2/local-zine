import { z } from 'zod';

/** Logical pages in reading order. */
export const PAGE_IDS = [
  'front-cover',
  'p1',
  'p2',
  'p3',
  'p4',
  'p5',
  'p6',
  'back-cover',
] as const;

export type PageId = (typeof PAGE_IDS)[number];

export const PAPER_SIZES = ['letter', 'a4'] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

export const FIT_MODES = ['cover', 'contain'] as const;
export type FitMode = (typeof FIT_MODES)[number];

export const CAPTION_ALIGNS = ['left', 'center', 'right'] as const;
export type CaptionAlign = (typeof CAPTION_ALIGNS)[number];

export const CAPTION_SIZES = ['sm', 'md', 'lg'] as const;
export type CaptionSize = (typeof CAPTION_SIZES)[number];

export const IMAGE_ROTATIONS = [0, 90, 180, 270] as const;
export type ImageRotation = (typeof IMAGE_ROTATIONS)[number];

/** Interior spreads. Covers stay single pages. */
export const SPREAD_IDS = ['p1-p2', 'p3-p4', 'p5-p6'] as const;
export type SpreadId = (typeof SPREAD_IDS)[number];

export const SPREAD_PAGES: Record<SpreadId, readonly [PageId, PageId]> = {
  'p1-p2': ['p1', 'p2'],
  'p3-p4': ['p3', 'p4'],
  'p5-p6': ['p5', 'p6'],
};

export const MEDIA_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

const imageStateSchema = z.object({
  mediaId: z.string().regex(MEDIA_ID_PATTERN).nullable().default(null),
  fit: z.enum(FIT_MODES).default('cover'),
  panX: z.number().default(0),
  panY: z.number().default(0),
  zoom: z.number().min(1).max(3).default(1),
  rotation: z.union([
    z.literal(0),
    z.literal(90),
    z.literal(180),
    z.literal(270),
  ]).default(0),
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

export function createDefaultManifest(paper: PaperSize = 'letter'): ZineManifest {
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
