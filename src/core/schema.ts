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

export const MEDIA_ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;

export const pageSchema = z.object({
  mediaId: z.string().regex(MEDIA_ID_PATTERN).nullable().default(null),
  fit: z.enum(FIT_MODES).default('cover'),
  panX: z.number().default(0),
  panY: z.number().default(0),
  caption: z.string().default(''),
});

const coverSchema = z.object({
  title: z.string().default(''),
  subtitle: z.string().default(''),
  author: z.string().default(''),
});

const mediaRefSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const manifestSchema = z.object({
  version: z.literal(1),
  paper: z.enum(PAPER_SIZES),
  cover: coverSchema,
  pages: z.object({
    'front-cover': pageSchema,
    p1: pageSchema,
    p2: pageSchema,
    p3: pageSchema,
    p4: pageSchema,
    p5: pageSchema,
    p6: pageSchema,
    'back-cover': pageSchema,
  }),
  media: z
    .record(z.string().regex(MEDIA_ID_PATTERN), mediaRefSchema)
    .default({}),
});

export type ZinePage = z.infer<typeof pageSchema>;
export type Cover = z.infer<typeof coverSchema>;
export type MediaRef = z.infer<typeof mediaRefSchema>;
export type ZineManifest = z.infer<typeof manifestSchema>;

export function createDefaultManifest(paper: PaperSize = 'letter'): ZineManifest {
  return manifestSchema.parse({
    version: 1,
    paper,
    cover: {},
    pages: Object.fromEntries(PAGE_IDS.map((id) => [id, {}])),
  });
}
