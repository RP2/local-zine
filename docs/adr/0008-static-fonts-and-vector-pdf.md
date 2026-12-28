# 0008 — Static self-hosted font faces and shared display list for PDF

- Status: Accepted
- Date: 2026-12-27

## Context

Version 2 renders text with three system font stacks and embeds one 300 DPI JPEG of the whole sheet into the PDF. System glyphs vary across devices, PDF text is raster and unselectable, and users cannot pick fonts per block. Post-MVP adds per-element typography, self-hosted fonts, and user-imported font files while keeping zero runtime third-party requests and the manifest-first DOM-free core (ADR-0004).

Primary-source checks (2026-12-27):

- `ctx.filter` is flag-only in Safari 18 and iOS Safari per MDN browser-compat-data, so filters cannot rely on it for cross-browser parity.
- `@pdf-lib/fontkit` (MIT, ~342 KB gzip in the lazy export chunk) supports TTF, OTF, WOFF, and WOFF2 and strips `new Function()` so strict `script-src 'self'` CSP stays intact.
- pdf-lib custom fonts embed as Type0/CIDFontType2 with a ToUnicode CMap (vector, selectable text). `embedFont(..., { subset: true })` is flaky for some fonts.
- pdf-lib and fontkit apply font advance widths without variable-axis selection exposed by `embedFont` options, so variable WOFF2 files risk rendering the default weight in PDF when Canvas renders a bold axis.
- OFL permits app bundling with copyright and license text. Two zine-appropriate faces (Special Elite, Permanent Marker) are Apache-2.0, not OFL; both permit bundling with license text.

## Decision

1. One synchronous pure display-list builder resolves a manifest into ordered `DisplayCommand` values through one shared `DisplayDeps` interface (`measure`, `fontAscent`, `qrMatrix`, `isFontAvailable`). Commands carry element-local geometry, an affine matrix to target space, and nested clip polygons in the same local space (scope clip for text; scope clip plus frame clip for images). Both the Canvas 2D renderer (preview, thumbnails, Book preview, JPG, PNG) and the PDF writer consume this display list. View state stays outside the manifest.
2. Bundle Pack A (ten font families) as static per-weight and per-style files served from same-origin font paths with license files (`OFL.txt` or Apache license text plus copyright notice): `.woff2` files from non-RFN upstream sources, or unmodified upstream Original Version `.ttf` files for any family whose Reserved Font Name forbids distributing subsetted files under that name (registry records `fileExt` per face). Load them lazily via `FontFace` only when used; never subset Reserved Font Name fonts without renaming; keep a font credits page and per-font license texts. System font stacks remain selectable and are the zero-download fallback.
3. Give every font face a stable registry id (bundled id or SHA-256 content hash for user-imported files) and load it into the document under a unique internal CSS family name derived from that id. Text elements reference the face id. Bold and italic controls switch to an actual loaded face of the same family when available and are disabled with an explanation when not, avoiding faux-bold divergence between Canvas and PDF.
4. PDF export lazy-loads `pdf-lib` and `@pdf-lib/fontkit`. Text lines whose face bytes embed cleanly and whose styling is vector-supported draw as vector `drawText` (full font embed by default). Canvas font kerning is `'none'` and letter spacing is applied uniformly so Canvas line breaks and widths match pdf-lib advance sums. Text using system stacks, failed font embeds, outlined text without vector stroke support, or unsupported letter spacing falls back to a per-text-element transparent PNG rendered at 300 DPI by the same Canvas text renderer — sized to the union of element box and full laid-out line bounds and clipped to the element's scope only, never to box height, so overflowing text is never cut off.
5. Each image element's inner photo content is resolved once through a shared frame-bitmap resolver into a frame-space RGBA buffer at target pixel density (placement via `layoutImage` with `rotation` set from `quarterTurn` plus center rotation drawing, then pure pixel filters with explicit `pxPerMm`), cached by the full visual frame key (media, fill, zoom, pan, quarter turn, rounded frame pixel size, filters). Canvas and PDF both draw that resolved frame bitmap unrotated into the local `(0, 0, frameW, frameH)` box under the element's affine matrix, with vector border drawn as a following display-list command. Frames with any alpha below 255 or a non-`none` screen mode encode as PNG to avoid JPEG ringing and preserve transparent letterboxes; other frames encode as JPEG quality 0.95. Direct source-JPEG embedding of unfiltered photos is an optional later optimization.

## Consequences

- `@pdf-lib/fontkit` and `uqr` are the only new runtime dependencies planned. `@pdf-lib/fontkit` loads only on PDF export; neither enters initial page load.
- One layout path guarantees geometry parity between preview, JPG, PNG, and PDF; tests assert display-list commands directly.
- Per-element raster fallback for system-stack or unembeddable text keeps WYSIWYG correct at 300 DPI without blocking vector text for bundled and embeddable imported fonts.
- Font files are not force-precached on service-worker install (existing precache globs omit font extensions); same-origin runtime caching caches used fonts for offline reuse, and font bytes are fetched via same-origin `fetch` under existing `connect-src 'self'` CSP.
- Bundled fonts ship under OFL or Apache-2.0 with license files in each font directory and attribution on a credits page. Documents created with the fonts are not covered by the font licenses (OFL condition 5).

## Alternatives considered

- Keep 300 DPI whole-sheet JPEG PDF: zero new PDF dependency and exact pixel parity, but text stays soft-edged at zoom and unselectable, and full-sheet JPEG causes halftone ringing. PNG export covers lossless raster needs but does not fix PDF text.
- Variable font files with CSS weight axis: smaller per-family download, but pdf-lib embeds default master weight unless instanced ahead of time, and Canvas variable-weight support varies by browser. Static instances avoid the mismatch.
- Konva or Fabric scene graph: 57–92 KB gzip plus an external render loop that would displace the existing Canvas renderer and ADR-0003/0004 seams. Hand-rolled pure geometry reuses the existing renderer.
- Faux bold and italic synthesis on text: easy in Canvas, unsupported equivalently in pdf-lib vector text. Switching to real faces avoids divergence.
