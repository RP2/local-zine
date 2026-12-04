# 0003 — Canvas 2D with pdf-lib

- Status: Accepted
- Date: 2026-12-03

## Context

The app needs a WYSIWYG preview and a 300 DPI export of the imposed sheet. Candidate approaches: DOM and CSS with an image capture library, a canvas scene graph such as Konva, and plain Canvas 2D with a PDF library.

## Decision

Use plain Canvas 2D for preview and export. Use `pdf-lib` for PDF, imported only when the user exports. The MVP embeds one JPEG of the full sheet into the PDF. Per-photo PDFs are a later improvement.

## Consequences

- Full control over pixels, DPI, rotation, and text placement.
- Hit-testing and text wrapping are written by hand. The surface is small: eight panels and a few text blocks.
- The bundle stays small because `pdf-lib` loads on demand.
- The same renderer runs in the browser and in Node tests through a canvas factory.

## Alternatives considered

- DOM and CSS plus `html-to-image`: fragile around fonts, canvas, and cross-origin images.
- Konva: a scene graph and extra bundle for eight rectangles.
- jsPDF: workable, but `pdf-lib` gives better control and a smaller per-feature surface.
