# 0007 — Unified element layers over fixed page slots

- Status: Accepted
- Date: 2026-12-27

## Context

Manifest version 2 splits content into fixed slots: one photo state per page, one shared image state per interior spread, one caption per page, and title, subtitle, and author on the cover. Version 1.1 deferred multi-photo pages, crop handles, and free placement. Post-MVP work needs custom image sizing, placement, and composition without keeping special-case content stores for every surface.

Physical adjacency on the sheet is not reading adjacency in every case: front cover sits next to page 1 on the sheet, yet opening the cover separates them along the fold. Only interior pairs p1-p2, p3-p4, and p5-p6 open flat as facing spreads. Back cover and front cover (columns 0 and 1 of the bottom row, both upright) do meet at the outer spine fold of the closed zine and form one continuous outside cover wrap.

## Decision

Model visible content as elements in a version 3 manifest. Each element has a `kind` (`image`, `text`, `shape`, `stroke`, or `qr`), position, size, rotation, stacking order, visibility, lock state, opacity, and a scope:

- Page scope: one `PageId`, rendered in page-local millimetres, clipped to that panel.
- Spread scope: one `SpreadId` (`p1-p2`, `p3-p4`, or `p5-p6`), rendered across the union of the two facing panels, below page-scoped elements on those pages.
- Cover wrap scope: rendered across the union of back cover and front cover (columns 0 and 1, row 1, rotation 0), below page-scoped elements on the covers. Interior pages never take cover wrap scope, and covers never take interior spread scope.

Scope is expressed by which container list holds the element (a page's list, an interior spread's list, or the cover-wrap list) rather than a separate scope field on the element, so scope and storage cannot disagree. Element kinds map to scopes as follows: all kinds may use page scope; stroke elements are page-scoped only (a stroke belongs to one page, matching the glossary). Spread and cover-wrap scopes accept image, text, shape, and QR kinds so headlines and graphics can span deliberately. Within any composite scope, composite-scoped elements render first, then each page's own elements render in page reading order. Array order of an element list is stacking order within that list.

Manifest also keeps a small `meta: { title, author }` for filenames, document metadata, and templates — not tied to any on-page position. Version 1 and version 2 manifests migrate losslessly into elements:

- Element `text` always stores the full original strings (`cover.title`, `cover.subtitle`, `cover.author`, `page.caption`) — never legacy layout's ellipsized display lines. Legacy cover layout's all-caps treatment is represented by `textTransform: 'uppercase'` on migrated cover text elements so rendered glyphs match version 2 while stored text keeps original case. Text is never silently truncated with an ellipsis; overflow and safe-margin violations are non-printing warnings in editor and pre-export checks.
- Legacy layout functions (called with an injected text measurement context) supply bar boxes and font metrics only. Bar rectangles match version 2 (`cover.background` and `captionBackground` toggles respected; no bar drawn when off). A two-font cover block uses one shared bar rectangle shape only when `cover.background` is on, with background-less title and subtitle text elements above it. Subtitle is always emitted when `cover.subtitle` is non-empty, even if legacy layout dropped it on overflow.
- A page's own photo that was hidden by an active spread object in version 2 migrates with `hidden: true` (matching the version 2 renderer's non-null spread-object visibility check) and can be unhidden explicitly. Version 2 never rendered `page.caption` on `front-cover`, though its schema allowed one: any non-empty `front-cover` `page.caption` is preserved as a `hidden: true` text element reachable in the layers panel so visual parity and data preservation both hold. `back-cover` captions rendered in version 2 and migrate as normal visible text elements.
- Page images precede page text in each page's element array so photos never cover migrated captions. Scope conversion of an element between scopes converts coordinates in pure core, rejects non-page target scopes for strokes, and swapping linked interior pages swaps whole canonical pair slots so spread lists always stay in the matching `spreads[SpreadId]` container.

## Consequences

- One renderer and one inspector model serve pages, interior spreads, cover wrap, covers, captions, and multi-photo collages.
- Moving an element between page and spread scope replaces the special-case spread toggle; wrapping covers uses the same mechanism.
- Text boxes wrap inside their width; overflow past box height or outside the 5 mm safe margin raises warnings, never data loss.
- Element coordinate spaces are local millimetres (page space, spread reading-order space, or cover-wrap space); mapping to sheet space happens once in geometry so 180-degree top-row panels and preview/export/print match.
- Tests assert coordinate mapping for every scope and rotation, stacking precedence between composite and page scopes, and lossless v1/v2 migration.

## Alternatives considered

- Background photo slot plus overlay layers: smaller migration, but keeps spread special cases and prevents reordering large photos freely.
- Preset collage slots only: fast for novices, but limits compositional freedom and does not unify covers and captions.
- Free cross-panel bleed based on sheet adjacency: allows art to bleed across non-wrapping boundaries such as front cover and page 1, producing broken compositions when folded.
- Keeping cover fields as fixed-position non-element text: prevents free typographic placement on the cover and keeps dual text rendering paths.
