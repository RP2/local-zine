# Context

Glossary for Local Zine. Terms only. No implementation detail.

## Zine

An eight-page folded booklet made from one sheet of paper with one cut. The product Local Zine creates.

## Sheet

The physical paper the zine is printed on. US Letter or A4, landscape. The sheet is divided into eight panels.

## Page

A logical page of the zine in reading order: front cover, pages 1 through 6, back cover. A page is what the reader sees.

## Panel

One physical cell on the sheet. The sheet has four columns and two rows, so eight panels. Each panel holds exactly one page.

## Imposition

The mapping from pages to panels, including each panel's rotation on the sheet. The top row is rotated 180 degrees so it reads upright after folding.

## Spread

Two pages that face each other in the folded zine: pages 1 and 2, pages 3 and 4, and pages 5 and 6. Front cover and back cover appear alone in book preview.

## Cover

The front cover and back cover. A typical front cover carries title, subtitle, and author as text elements. Covers participate in cover wrap scope.

## Cover wrap

The outside of the folded zine: back cover, spine fold, and front cover in one continuous surface.

## Element

An item placed on a page, spread, or cover wrap with a position, size, rotation, and stacking order. Kinds are image, text, shape, stroke, and QR block. Pages compose from elements rather than fixed photo and caption slots.

## Scope

Where an element belongs on the zine. Page scope belongs to one page and clips to it. Spread scope belongs to one interior spread and draws across both facing pages beneath page-scoped elements. Cover wrap scope belongs to the cover wrap and draws beneath page-scoped cover elements. Interior pages never take cover wrap scope, and covers never take interior spread scope. Strokes have only page scope.

## Page background

The surface color and optional paper grain beneath every element on a page. Each page owns its background.

## Caption

A text element placed on a page, typically below or over a photo. Not a fixed slot.

## Text background

The bar behind text, with its own color and opacity. When turned off, text can use an outline or print directly on the page art.

## Fill

How a photo fills its frame, a continuous value from contain (0) to cover (1). Contain shows the whole photo. Cover fills the frame and crops overflow. Intermediate values blend the two.

## Pan

Moving a photo inside its frame after fill, to choose the visible part.

## Effective PPI

The resolution of a placed photo at its current printed size. 300 PPI is the print target; values below 150 PPI risk soft print.

## Gutter

The fold between two facing pages. Faces and fine type near it may be displaced by fold thickness; the editor warns rather than forbids placement.

## Safe margin

The 5 mm band at the panel edge that printers may clip. The editor warns when text crosses it and never forbids or truncates placement.

## Photo tray

The set of photos imported into a zine, shown as thumbnails and available to place on pages or spreads. Removing a photo from a page leaves it in the photo tray.

## Layout preset

A reusable arrangement of elements for a page or spread. Applying a preset moves existing photos into its frames.

## Theme

A coordinated set of colors, text styles, and image treatments that can be applied to a zine.

## Stroke

A freehand pen mark drawn on a page as a smooth path with color, width, and opacity. Used for doodles, arrows, and signatures.

## QR block

An element encoding a URL or short text as a locally generated QR matrix with a quiet zone, drawn without network access.

## Sheet view

The editor view showing the whole imposed sheet as it prints, with fold and cut guides.

## Focus view

An enlarged editing view of one page, one interior spread, or the cover wrap for precise placement, sizing, and cropping. Separate from the sheet view.

## Book preview

An editor view of the zine in reading order, showing facing spreads upright: front cover, pages 1 and 2, pages 3 and 4, pages 5 and 6, back cover.

## Export

A downloadable print or reading artifact: imposed sheet at 300 DPI as JPG, PNG, or PDF, upright reading pages as digital PDF or PNG ZIP, ready without a server.

## Project file

A `.zine` archive containing the manifest, all photos in the photo tray (placed or unplaced), and any imported fonts the user explicitly chose to embed.

## Manifest

The serializable description of a zine: paper size, title and author metadata, page backgrounds, elements by scope, and media references. The editor's state is a manifest.

## Local-first

The app works on the user's device. Photos and fonts are read, rendered, and exported in the browser. Nothing is uploaded.

## 300 DPI

Print resolution. Sheet pixels equal paper inches multiplied by 300.
