# Local Zine MVP

## Problem Statement

Photographers and zine makers want a small photo zine from one sheet of paper without learning InDesign or Photoshop. Existing browser tools either upload photos, are closed source, or get the fold imposition wrong. A wrong imposition wastes paper and ink, and a flattened page does not tell you how to cut and fold. Privacy-conscious users also do not want their photos on someone else's server.

## Solution

Local Zine is a static, local-first browser app. The user places photos on eight pages, adds cover text and captions, and exports a 300 DPI JPG or PDF of the imposed sheet. The app shows the fold and cut guide. Photos never leave the device. No account, no server, no tracking.

## User Stories

1. As a photographer, I want to place one photo on each of the eight pages, so I can make a zine from a set of images.
2. As a privacy-conscious user, I want my photos to stay on my device, so I can trust the tool.
3. As a zine maker, I want cover and contain modes plus pan, so I can compose each photo inside its panel.
4. As a zine maker, I want a title, subtitle, author, and a caption per page, so the zine reads like a publication.
5. As a print user, I want a 300 DPI PDF or JPG at the exact paper size, so it prints at 100 percent without scaling.
6. As a first-time folder, I want a clear cut-and-fold guide, so the printed sheet becomes a booklet in the right order.
7. As a returning user, I want my work saved automatically, so a reload does not lose it. Should.
8. As an offline user, I want the app to work after the first load, so I can use it without a connection. Should.

## Implementation Decisions

- Static Astro site with one Svelte island for the editor. No server, no server rendering, no adapter.
- Canvas 2D renderer. A pure core renders a manifest to a canvas through an injected canvas factory, so the same code runs in the browser and in Node tests.
- Manifest-first state: the zine is a serializable object validated with zod. View state is separate.
- Paper: US Letter and A4, landscape, single-sided. Five millimeter safe margin.
- Imposition: four columns by two rows. The top row holds pages 6, 5, 4, 3, each rotated 180 degrees. The bottom row holds the back cover, front cover, page 1, and page 2, upright. Reading order is front cover, pages 1 through 6, back cover.
- Photo import: decode with `createImageBitmap`, honor orientation, downscale to a working size, and re-encode to strip metadata. Store the photo as a blob plus intrinsic size.
- Fit: cover fills the panel and crops; contain shows the whole photo. Pan is clamped so the panel stays covered or the photo stays inside.
- Text: title, subtitle, and author on the front cover. One caption per page. System font stacks only: heavy display, typewriter mono, and a serif fallback. No font downloads. Wrapping inside the safe margin.
- Export: render the sheet offscreen at 300 DPI. JPG through `toBlob`. PDF through `pdf-lib`, lazy-loaded. Letter is 3300 by 2550 pixels; A4 is 3508 by 2480 pixels. The PDF page is the paper size in millimeters.
- Persistence: IndexedDB autosave, debounced. Optional `.zine` file export and import. Should and Could.
- PWA: precache the app and fonts. Should.
- No backend, no accounts, no analytics, no network requests after load.

## Testing Decisions

- Unit tests for paper geometry and imposition: panels tile the sheet with no gaps or overlaps, the page-to-slot mapping is exact, and rotations are correct.
- A golden test for the reading order: front cover, pages 1 through 6, back cover.
- Unit test for export dimensions: Letter and A4 at 300 DPI.
- Browser test: upload fixture photos, fill eight panels, export, and assert the PDF page size and the JPG dimensions.
- Manual print proof: print a numbered sheet, fold it, and confirm pages 1 through 8 read upright in order.
- Network test: after load, assert no requests. A CSP that forbids external connections is the backstop.

## Out of Scope

- Library, accounts, sharing, publishing, comments, likes.
- Server storage, Functions, D1, R2, KV, analytics.
- Multi-photo pages, filters, zoom, rotate, crop handles.
- A3, Tabloid, duplex, saddle stitch, perfect binding.
- QR codes, custom fonts, CMYK, bleed.
- A separate mobile layout beyond a usable responsive editor.

## Further Notes

- Open questions: default paper by locale; HEIC support; maximum photo count and size; caption styling; whether `.zine` and PWA land in the first weekend or the next session.
- The fold mapping is adapted from `krthr/fanzines.app` (`app/utils/zineLayout.ts`, MIT). Verify with a printed numbered sheet before building the editor.
- Prior art and name collision notes are in `docs/RESEARCH.md`.
- The weekend cut is defined in the internal build plan.
